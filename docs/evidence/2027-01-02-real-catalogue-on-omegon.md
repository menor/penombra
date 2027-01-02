# The real catalogue on Omegon

Measured on 2 January 2027 for issue #156, on the public site. 1 run each. All times are UTC.

The service ran 2 instances of `87c0182` ([#122](https://github.com/menor/penombra/issues/122)). The Omegon console changed the settings, and each save started a deploy. A probe asked `/api/health` about once a second, from 08:59:20 to 09:39:38.

## Results

"Start" counts from `Container started` to `API listening on port 3000` in Omegon's log, on the first new instance.

| Save | Change | Load | Start | Failed requests |
|---|---|---|---|---|
| 09:11 | Grace period from 30 to 180 | Skipped | 26 s | 0 |
| 09:20 | `CATALOGUE_FOLDER=catalogue` | 15.4 s | 40 s | 0 |
| 09:31 | Variable deleted, grace period 60 | 5.4 s | 30 s | 0 |

- **Outage:** none seen in either direction. All 1,680 requests answered 200. The slowest took 0.85 s. Requests were up to 2 s apart, so a shorter outage could go unseen.
- **Real catalogue:** `/api/health` named `13ff19ab930c...` from 09:21:19. `/api/release-groups/05f453cf-b4ac-4849-8194-60758ed64fa4` answered "No Message", 1985.
- **Back on the fixture:** `/api/health` named `dc00ceef216b...` from 09:31:46. The same address answered 404. The smoke test passed, 5 of 5.
- **Second instance:** it found the catalogue of the first one and skipped the load.
- **The console variable overrides the image's default.**

## The grace period

The console describes it as "some time to start before the healthcheck is performed". It is a wait, not an upper limit. Omegon replaces the second instance only after the first one passes its check:

| Grace period | First container start to second instance |
|---|---|
| 30 s, at the 08:56 deploy | 32 s |
| 180 s | 189 s, twice |
| 60 s | About 70 s, worked out from the second instance's start |

- At 30 s, a start without a load already took 26 to 29 s. The log shows failed checks from the first seconds, which the description doesn't explain.
- At 180 s, a deploy would pass the 180 s that `deploy/omegon.sh` waits.
- 60 s leaves 20 s above the 40 s start with the real load.

## Not measured

- **Storage.** The console shows none for the database. Locally it grew from 8.6 MB to 47 MB ([evidence](2027-01-02-catalogue-in-the-image.md)).
- How long Omegon keeps checking after the grace period, before it restarts a container.
- A failed load on Omegon.
