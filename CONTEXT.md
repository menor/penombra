# Penombra: context for a new session

Read this file first. Then read `plan.md`. Written 12 November 2026. Shrunk 25 November 2026: scope, data facts and phases live in `plan.md`, terms in `GLOSSARY.md`, decisions in `docs/adr/`.

## What this is

Penombra is a visual catalogue of synthwave and its close relatives: dark synth, retrowave and outrun. It is built on MusicBrainz data. Fans browse by tag, year, country and label. They keep public or private lists. Claude can query the catalogue and a member's lists through an MCP server.

Penombra is Catalan for half-light. The word fits both genres: sunset and night.

**The app must be demoable in one click, with no sign-up, no hardware and no external service.**

Scope in and out, with reasons: `plan.md`.

### A user flow (the story the demo must support)
Anna, a synthwave fan, opens the link and clicks "Try as guest". She filters the table by year and country, opens an artist, and sees releases, tags and a Bandcamp link. She adds release groups to a list called "Night drive 2". She signs up to keep it and makes it public. She shares the page. Later she connects Claude and asks: "Which labels appear most in my Favourites list?" Claude calls the MCP tools and answers from her data.

### Considered and rejected
- **Listening-history analytics** (ListenBrainz, Last.fm, Spotify exports). Needs accounts or files. A visitor cannot try it in one click.
- **Collaborative mixtape builder.** Drifts toward real-time and conflict-free replicated data type (CRDT) work.
- **A clone of record.club.** Reads as unoriginal, and the social features are mostly create, read, update, delete (CRUD).
- **Recommender.** Out of scope.

## Data consequences

The measured facts are in `plan.md` and `data-check/README.md`. They lead to these rules:
- The catalogue is small. Run a **labelled synthetic stress test** (5M or more generated rows) to get a performance claim. Never present synthetic numbers as real data.
- Show a "Buy" link only when a Bandcamp URL exists. Otherwise offer a Bandcamp search link, labelled as a search. Let guests and members attach an entry link to an entry.
- Plan a fallback tile for the 7 to 10% of releases without cover art.
- The true tail is unmeasured. The search API rejects offsets of 500 and above. Exact counts need the data dumps.

## Decisions without an ADR

Every hard-to-reverse decision gets an ADR in `docs/adr/`. Each states the trade-off and a revisit trigger. These decisions are easy to reverse, so they stay here:

| Decision | Chosen | Rejected | Reason and cost |
|---|---|---|---|
| Scope | Synthwave, dark synth, retrowave and outrun. Who gets in: ADR 0014 | Wider electronic scope | Stronger identity. Smaller data, so a labelled stress test |
| Privacy | Private lists by default, no comments | Social features | No moderation burden |
| Charts | Always ship a table alternative | Charts only | Accessibility. More code |
| Testing | Vitest for logic, Playwright for flows | Cypress, Jest | Fast unit runs, real-browser flow tests |
| CI/CD | GitHub Actions | Other CI | Lives next to the repo |
| Errors | Sentry free plan: 2 projects (web, API), errors at 100%, traces at 10% from the API only (web traces would add JavaScript to every page, revisit in Phase 7), release per git SHA, source maps from CI. No personal data: no emails, IPs, cookies, request bodies or list text. Replay off | OpenTelemetry with Grafana Cloud; self-hosted SigNoz or GlitchTip; Bugsink hosted free plan (checked 1 December 2026: 15K events a month, EU hosting, 1 user, trace support and plan duration not stated) | Shortest path to S11 at $0. Self-hosting shares the VPS's failure modes. Cost: Sentry SDK lock-in, email-only alerts. Bugsink accepts the Sentry SDK, so a switch changes the address errors go to, not the code. Revisit if errors pass 5,000 a month, alerts need another channel, or EU data location becomes a goal. Options: [research note](https://github.com/menor/penombra/blob/research/error-tracking/research/error-tracking.md) |
| Uptime check | Sentry uptime monitor: `/api/health` every 5 minutes, email after 2 failures in a row. Settings: `docs/deploy.md` | Scheduled GitHub Actions workflow; alerts from Omegon | It runs outside the host, so it still works when the host is down. The workflow had 0 scheduled runs in its first 4 hours (21 December 2026). No alerts found in Omegon's public pages. Cost: the settings live outside the repo. The free plan includes 1 monitor. Revisit when a second URL needs a check |
| Domain | A subdomain of `menor.pro` | Custom domain | A custom domain is optional. Hosting: ADR 0013 |
| MCP SDK | Official v2 `@modelcontextprotocol/server` 2.4.0 or later, on the API framework's official adapter (October 2026 release or later). Serves 2026-07-28 and 2025-era clients, stateless (`legacy: 'stateless'`). Tools keep no state in process memory: shared state travels in tool arguments or PostgreSQL | v1 `@modelcontextprotocol/sdk`; third-party libraries such as `fastmcp` or `@hono/mcp` | Current spec, mounts on `/mcp` inside the API process. v1 gets fixes only until about January 2027. Most third-party libraries target the old spec or bring their own server. Cost: v2 is 4 months old, with few examples; legacy `GET` and `DELETE` answer 405. Revisit: switch to `legacy: 'reject'` once Claude sends 2026-07-28. OAuth: Phase 6, ADR 0006. Options: [research note](https://github.com/menor/penombra/blob/research/mcp-sdk/research/mcp-sdk.md) |
| Deploy tool | Omegon's deploy API. CI builds one public image per git SHA, pushes it to GitHub Container Registry, then calls the API with the SHA as the image tag. The container runs migrations at start. Docker Compose with Caddy stays for `pnpm stack:up`, the smoke test and the way back to the VPS | Migrations from CI; Kamal, Dokku or Coolify on the VPS | CI can't reach the database on Omegon. Cost: about 12 s of errors per deploy (measured 17 December 2026), because Omegon removes the old container first. Revisit when Omegon keeps the old version serving: then each migration must work with the code before it. Hosting: ADR 0013 |
| Lint and format | oxlint and oxfmt | Biome; oxlint with tidy | One project, both on npm, so the lockfile and the 3-day release-age rule cover them. tidy's command is not on npm, and its repo was 1 month old on 2 December 2026. Cost: oxfmt is pre-1.0. Revisit tidy at 6 months old or once it ships an npm command. Swap in Prettier if oxfmt output proves unstable |

## Working rules

- Short sentences. Under 15 words where possible. Numbers instead of adjectives. No adverbs.
- Define success criteria before implementing. Verify against them.
- Present trade-offs before choosing when options exist.
- Write tests first where it makes sense.
- Watch for abstraction bloat, dead code and silent assumptions.
- Label estimates, samples and synthetic data everywhere, including the README.
- Capture evidence when it happens: query plans before and after, Lighthouse and bundle reports, axe reports, error traces, MCP eval output, dated decision notes.
- Copy file paths in evidence from the raw data, such as Sentry's event JSON. Never shorten them: settings get built on them.
- Respect MusicBrainz: about 1 request per second, a real User-Agent, and licence terms.
- Do not send personal details, such as an email address, in request headers.

## Things not verified

Domain availability and Cover Art Archive display rights are open items in `plan.md`.
- How often MusicBrainz publishes the data dumps.
- The data size estimate and the tail coverage.
- Claims about TanStack Start in ADR 0003 beyond the sources listed below.
- The 5 to 6 week estimate in `plan.md`. It is a guess from phase counts.
- Whether the Catalan meaning and phrasing are natural.

## Sources

- TanStack Start 1.0: https://tanstack.com/blog/tanstack-start-1-0
- TanStack Start overview: https://tanstack.com/start/latest/docs/framework/react/overview
- Record Club (reviewed, not cloned): https://record.club/
- MusicBrainz API: https://musicbrainz.org/doc/MusicBrainz_API
- MusicBrainz data licence: https://musicbrainz.org/doc/About/Data_License
- MusicBrainz core and supplementary data: https://musicbrainz.org/doc/MusicBrainz_Database
- Cover Art Archive: https://coverartarchive.org
