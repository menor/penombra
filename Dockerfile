# One image with the API and the built web app. The API serves both.
# It holds no secrets: settings come from the environment at start.
FROM node:26-alpine AS workspace
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The pnpm version comes from package.json, so it is pinned in 1 place.
RUN npm install --global "$(node --print "require('./package.json').packageManager")"

# `--ignore-scripts` skips the git hooks, which need a repository.
FROM workspace AS web
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @penombra/web
COPY tsconfig.base.json ./
COPY apps/web apps/web
# The DSN is public: the browser needs it. The token uploads the source maps.
# A secret mount keeps the token out of the image and its history.
# Without a token, nothing is uploaded.
ARG RELEASE=local
ARG SENTRY_DSN_WEB
RUN --mount=type=secret,id=SENTRY_AUTH_TOKEN,env=SENTRY_AUTH_TOKEN \
  --mount=type=secret,id=SENTRY_ORG,env=SENTRY_ORG \
  VITE_RELEASE="$RELEASE" VITE_SENTRY_DSN="$SENTRY_DSN_WEB" pnpm --filter @penombra/web build

FROM workspace AS api
RUN pnpm install --frozen-lockfile --ignore-scripts --prod --filter @penombra/api

# The published catalogue that catalogue-summary.json names. A wrong checksum fails the build.
FROM api AS catalogue
WORKDIR /app/apps/api
COPY apps/api/catalogue-summary.json ./
COPY apps/api/src/catalogue-folder.ts apps/api/src/catalogue-summary.ts src/
COPY apps/api/import/download-published.ts apps/api/import/download.ts apps/api/import/github-release-tag.ts import/
RUN node import/download-published.ts
COPY apps/api/import/LICENCE.md catalogue/

# Alpine's own Node package: 36 MB gzipped against 91 MB on node:26-slim, with fewer
# known vulnerabilities. It ships English locale data only, and no npm.
FROM alpine:3.25
RUN apk add --no-cache 'nodejs~26' && adduser -D -H -u 1000 node
ENV NODE_ENV=production PORT=3000 WEB_ROOT=../web/dist CATALOGUE_FOLDER=fixtures/catalogue
WORKDIR /app/apps/api
# apps/api/node_modules links into /app/node_modules, so both keep their paths.
COPY --from=api /app/node_modules /app/node_modules
COPY --from=api /app/apps/api/node_modules node_modules
COPY apps/api/package.json ./
COPY apps/api/src src
# start.sh runs the migrations and loads the catalogue before the API listens.
COPY apps/api/start.sh ./
COPY apps/api/migrations migrations
COPY apps/api/fixtures fixtures
# The real catalogue, switched off: CATALOGUE_FOLDER=catalogue loads it instead of the fixture.
COPY --from=catalogue /app/apps/api/catalogue catalogue
COPY --from=web /app/apps/web/dist /app/apps/web/dist
# GitHub links the published package to this repository through this label.
LABEL org.opencontainers.image.source=https://github.com/menor/penombra
# The commit hash, passed by CI. Last, because each commit changes it and ends the layer cache here.
ARG RELEASE=local
ENV RELEASE=$RELEASE
USER node
CMD ["sh", "start.sh"]
