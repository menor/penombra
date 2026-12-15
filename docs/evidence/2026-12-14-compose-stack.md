# The image and the Compose stack

Measured on 14 December 2026 for issue #70, with Docker 29.10.1 on an Intel Mac. Reproduce with `pnpm stack:up`.

| Check | Result |
|---|---|
| Smoke test before the stack existed | 2 of 2 failed: connection refused |
| Smoke test against the stack, from empty volumes | 2 of 2 passed |
| `pnpm stack:up` from empty volumes, build layers cached | 16.6 s |
| Image size, `docker save` and gzip | 36.1 MB on `alpine:3.25` with its Node package. 91.4 MB on `node:26-slim` |
| Grype findings, package matches | 11, of which 10 high and 0 with a fix. 225 on `node:26-slim`, of which 85 high. 0 in the app's npm packages |
| Node version and user in the image | 26.15.0, `node` |
| `.env` files in the image | 0. The image sets only `NODE_ENV`, `PORT` and `WEB_ROOT` |
| Published ports | Caddy on 80 and 443. Ports 3000 and 5432 refuse connections |
| Networks | Caddy cannot resolve `postgres`. PostgreSQL cannot resolve outside names |
| Container rights | The API runs as user 1000 with 0 capabilities and a read-only filesystem. Caddy keeps 1 capability, to listen on ports 80 and 443. Both refuse new privileges |
| Password `ab/c+d=@x%y` | Before: the API refused to start, `Invalid URL`. After: smoke tests pass. A wrong password turns the health check to 503 |
| JavaScript through Caddy | Compressed with zstd |
| `SITE_ADDRESS=localhost` | HTTPS answers 200 over HTTP/2 with a local certificate. HTTP redirects to it |
| Missing `POSTGRES_PASSWORD`, `PENOMBRA_IMAGE` or `SITE_ADDRESS` | Compose refuses to start |
| Stopping the Penombra container | 0.4 s with an init process. Without one, Docker kills it (exit 137): 10.3 s at `--time 10`, the default on Linux |
