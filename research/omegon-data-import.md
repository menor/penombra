# Research: getting data into a private database on Omegon Cloud

Answers issue [#127](https://github.com/menor/penombra/issues/127). Every web page was read on 28 December 2026.
This file compares 3 routes. It does not pick one: [#132](https://github.com/menor/penombra/issues/132) does.

## Short answer

1. Omegon publishes no technical documentation. None of the 6 questions has a full public answer.
2. The facts rule out no route. Each route has at least 1 unknown that only the host or a test can settle.
3. Loading at container start has the most tested parts. Its cost is a longer outage on each deploy that loads data.
4. A download from inside the space looks possible. The API already sends errors to Sentry from there. A large download is untested.
5. No one-off job is documented. A "run inside the space" means the API container or a second service.
6. An upload endpoint depends on request size and time limits. Neither is published.
7. The database storage limit and price are not published. They affect all 3 routes equally.

## How to read this

- **Documented**: Omegon's own public page or repository says it.
- **Tested**: measured or read earlier in this project. The link shows where.
- **Host**: the host said it, as recorded in an issue or in ADR 0013. No public page confirms it.
- **Inference**: my reading. Not proven.

### What was read

- All 14 URLs in the [sitemap](https://omegon.cloud/sitemap.xml): home, terms, privacy, 2 feeds, the blog and its 1 post, the changelog and its 6 entries.
- The [status page](https://status.omegon.cloud) and its [JSON](https://status.omegon.cloud/index.json).
- The only public repository of the [omegon-cloud GitHub organisation](https://github.com/omegon-cloud): [`deploy`](https://github.com/omegon-cloud/deploy).

"Not documented" was checked in 2 ways. I read the pages, then searched their raw HTML and scripts. The words were volume, persistent, disk, cron, job, egress, outbound, tunnel, quota, GiB, timeout and pricing. No hit gave a limit or a feature. These addresses answer 404: `/docs`, `/pricing`, `/api`, `/faq`, `/openapi.json`. `docs.omegon.cloud` does not answer.

Limit: the console needs a login, so it was not read. It may show facts that no public page does. Console facts below come from [#93](https://github.com/menor/penombra/issues/93).

## The 6 questions

### 1. One-off runs or jobs inside a space

| Fact | Kind | Source |
|---|---|---|
| Jobs, cron and one-off commands | **Not documented** | |
| The deploy API does 1 thing: deploy a tag, or redeploy the running tag | Documented | [Deploy API](https://omegon.cloud/changelog/deploy-api) |
| The GitHub Action only builds an image and calls that API | Documented | [`action.yml`](https://github.com/omegon-cloud/deploy/blob/main/action.yml) |
| Migrations and the fixture run at container start. Start to listening took 15 s | Tested, 21 December | [#103](https://github.com/menor/penombra/issues/103#issuecomment-7903802465) |
| Migrations at start are common practice. No objection | Host, 17 December | [#93](https://github.com/menor/penombra/issues/93) |
| A space holds at most 4 service instances | Host | [#122](https://github.com/menor/penombra/issues/122) |
| A service can run a fixed number of instances, or autoscale. The default is 1 | Documented | [Scaling](https://omegon.cloud/changelog/scaling-for-your-services) |

Inference: a second service could act as a job. Not known: whether a service may exit without being restarted, may have no port, or may run another start command. Not known either: whether the database counts toward the 4 instances.

The scaling entry of 23 December replaces an older finding in #93, "every service runs 1 instance".

### 2. Persistent volumes, disk and memory per service

| Fact | Kind | Source |
|---|---|---|
| Volume size, disk, memory and CPU limits per service | **Not documented** | |
| The console offers persistent volumes that survive restarts and deploys | Tested: read in the console, 14 December | [#93](https://github.com/menor/penombra/issues/93) |
| Our container has a read-only filesystem and no volumes | Tested, 15 and 16 December | [#93](https://github.com/menor/penombra/issues/93) |
| `postgres:18` as our own service crash-loops: `chmod` and `chown` are refused | Tested, 15 December | [ADR 0013](https://github.com/menor/penombra/blob/main/docs/adr/0013-phase-1-on-omegon-cloud.md) |
| Each service has CPU, memory and traffic charts, for up to 7 days | Documented | [Metrics](https://omegon.cloud/changelog/metrics-for-your-services) |
| Managed "S3-compatible object storage" is advertised | Documented. How to get it, its limits and its price are not | [Home page](https://omegon.cloud) |

Inference: the metrics charts can show how much memory an import uses.

Inference: an import may need no disk. PostgreSQL's [`COPY FROM STDIN`](https://www.postgresql.org/docs/18/sql-copy.html) reads rows over the connection, so a program can stream them. `COPY` from a server file needs a superuser or a special role, plus a file on the database server. Our access to either is not known.

### 3. Request size and time limits on a public service

| Fact | Kind | Source |
|---|---|---|
| Maximum request body, request time and idle time | **Not documented** | |
| Public traffic passes through an "App Gateway" | Documented | [Status page JSON](https://status.omegon.cloud/index.json) |
| Responses carry `server: envoy` and `x-envoy-upstream-service-time` | Tested, 28 December, 1 `HEAD` and 1 `GET` to our site | <https://penombra.menor.pro> |
| Envoy's default route timeout is 15 s. It starts once the whole request has arrived, so it limits the answer, not the upload. An operator can change it | Documented by Envoy, not by Omegon | [Envoy timeouts](https://www.envoyproxy.io/docs/envoy/latest/faq/configuration/timeouts) |

Inference: the gateway runs Envoy, and 15 s could apply to our service. An endpoint that loads data for longer before it answers would then fail. Omegon may have changed the value. No long or large request has been tested there.

### 4. Outgoing downloads from inside a space

| Fact | Kind | Source |
|---|---|---|
| Rules, limits or prices for outgoing traffic | **Not documented** | |
| The API on Omegon reached Sentry over HTTPS. Its test error arrived | Tested, 21 December | [Evidence](https://github.com/menor/penombra/blob/main/docs/evidence/2026-12-21-sentry.md) |
| The console charts outgoing traffic per service | Documented | [Metrics](https://omegon.cloud/changelog/metrics-for-your-services) |
| Omegon pulls our public image from GitHub Container Registry | Tested | [#93](https://github.com/menor/penombra/issues/93) |

Inference: outgoing HTTPS is open, at least to Sentry. The image pull does not prove more, because the platform does it, not our container. A download of 100 MB or more is untested.

### 5. Ways to reach a private service from outside

| Fact | Kind | Source |
|---|---|---|
| Tunnel, virtual private network, port forwarding, shell or IP allow list | **Not documented** | |
| Apps in 1 space reach each other and the database "privately" | Documented | [Home page](https://omegon.cloud) |
| The database is not reachable from outside its space | Tested or host: ADR 0013 does not say which | [ADR 0013](https://github.com/menor/penombra/blob/main/docs/adr/0013-phase-1-on-omegon-cloud.md) |

Inference: today, data can only enter through something we run in the space. Otherwise the host would load a file for us. Nobody has asked whether it would.

### 6. Storage limit or price for the database

| Fact | Kind | Source |
|---|---|---|
| Storage limit | **Not documented** | |
| Future price | **Not documented** | |
| Early access is free. A paid service would need a separate sign-up | Documented | [Terms](https://omegon.cloud/terms), section 4 |
| "Data may be lost". Backups are not guaranteed | Documented | [Terms](https://omegon.cloud/terms), sections 2, 5 and 9 |
| Users may not "get around limits, quotas", or place "an unreasonable load" on the service. No numbers are given | Documented | [Terms](https://omegon.cloud/terms), section 6 |
| PostgreSQL 18.7 on persistent storage, with no backups | Tested (version) and host (storage, backups), 17 December | [#93](https://github.com/menor/penombra/issues/93) |

Our size estimate is 0.3 to 0.45 GB for the catalogue. With 5M synthetic rows it is 1.5 to 3 GB. Both are [estimates](https://github.com/menor/penombra/blob/research/hosting/research/hosting.md), not measurements. [#126](https://github.com/menor/penombra/issues/126) will measure the catalogue.

## The 3 routes

| | A. Data in the image | B. File, downloaded in the space | C. Upload endpoint |
|---|---|---|---|
| Ruled out by the facts? | No | No | No |
| Tested parts | Public image pull, load at start, database access | Outgoing HTTPS to Sentry, database access | Public HTTPS, database access |
| Main unknown | How long a start may take | Where the run lives. Large downloads | Request size and time limits |
| Needs a volume? | No | No, if streamed | No, if streamed |
| Site down while loading? | Yes, if the load runs before the API listens | Only if it runs in the start command | No |
| New secret | None | None, if the file is public | 1, to protect the endpoint |
| Refresh needs a deploy? | Yes | Depends on where the run lives | No |

### A. Ship the data in the public image, load it at start

**Allowed.** The fixture loads this way today, with 20 release groups.

- The registry allows [10 GB per layer and 10 minutes per upload](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry). The size estimate fits.
- The image is 51.5 MB compressed today (registry manifest of `3c0be1b`, read 28 December). Its pull took 6 s on 21 December. Data makes each new pull larger, unless the host caches the layer.
- The old container stops first, so load time adds to the outage. The outage was [about 32 s](https://github.com/menor/penombra/issues/73#issuecomment-7904215517) with the fixture.
- The healthcheck grace period is 30 s by default, and the start uses 15 s. The highest value allowed is not known.
- Inference: a start that skips data already loaded pays the load time once per data version.
- The image is public, so tag data inside it is published. Tags are [CC BY-NC-SA 3.0](https://musicbrainz.org/doc/About/Data_License) and need their notice (ADR 0007).
- With 2 instances, 2 loads could start together ([#122](https://github.com/menor/penombra/issues/122)).

### B. Store a file, let a run inside the space load it

**Allowed, if large downloads work.** The facts rule out a documented one-off job, because none exists. That leaves 3 places for the run:

| Place | Effect | Unknown |
|---|---|---|
| The API's start command | Same outage as route A, plus the download | Grace period limit |
| The running API, in the background | No outage. Import and visitors share memory and CPU | Memory limit |
| A second service | No outage. Uses 1 of 4 instances | Whether it may exit, and run its own command |

- The file can live outside Omegon. A [GitHub release asset](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases) must be under 2 GiB, with no bandwidth limit.
- A public file needs the same licence notice as route A.
- Omegon's own object storage is advertised, but how to get it is not documented.

### C. Upload through a protected API endpoint

**Allowed for small requests. Unknown for large ones.**

- The API is public over HTTPS and can write to the database. CI could call it.
- 1 large request depends on 2 unpublished limits: size and time.
- Inference: answering first and loading after avoids a limit on the answer time.
- Inference: many small requests lower that risk. The import then needs a way to resume, and to show the data only once complete.
- It adds a public write path to production, with a secret to keep. The other 2 routes add none, unless a public request starts route B.
- The data itself does not become a public download.

### True for all 3 routes

- The database storage limit can stop any of them.
- One transaction keeps a failed load invisible. PostgreSQL [rolls back all of it](https://www.postgresql.org/docs/18/populate.html). Failed `COPY` rows still [take disk space](https://www.postgresql.org/docs/18/sql-copy.html) until a vacuum.
- Replacing the data in 1 step holds the old and new rows for a while. Inference: that needs up to 2 times the storage.
- There are no backups, so the import must be able to rebuild everything.

## Questions for the host

None of these is documented.

1. What are the storage limit and the expected price of the PostgreSQL database?
2. Can a space run a one-off or scheduled job? If not, may a second service run a task and exit without a restart?
3. Does the database count toward the 4 instances per space?
4. What are the memory, CPU and temporary disk limits per service? What is the largest persistent volume, and its price?
5. What are the maximum request size and request time on a public service?
6. Is outgoing traffic limited or charged? Is a download of about 1 GB fine?
7. Is there a way to reach the database from outside for a short time, such as a tunnel? If not, would you load a dump file for us?
8. What is the longest healthcheck grace period, and is there a limit on image size?
9. Can our space get the S3-compatible object storage now? With what limits?

## Tests that could replace an answer

Not run. Each one changes production or needs the console.

- Download a 100 MB file from the running service, and time it.
- Send test requests of 1, 10 and 100 MB, and 1 that takes 60 s.
- Read the limits shown in the console's "Create a service" form.
