# The real catalogue on Omegon

Measured on 2 January 2027 for issue #156, on the public site. 1 run per setting. All times are UTC.

The service ran 2 instances of `87c0182` ([#122](https://github.com/menor/penombra/issues/122)). The Omegon console changed the settings, and each save started a deploy. A probe asked `/api/health` every 1 to 2 seconds, from 08:59:20 to 09:39:38.

## Results

"Start" counts from `Container started` to `API listening on port 3000` in Omegon's log, on the first new instance.

| Save | Change | Load | Start | Failed requests |
|---|---|---|---|---|
| 09:11 | Grace period from 30 s to 180 s | Skipped | 26 s | 0 |
| 09:20 | `CATALOGUE_FOLDER=catalogue` | 15.4 s | 40 s | 0 |
| 09:31 | Variable deleted, grace period 60 s | 5.4 s | 30 s | 0 |

- **Outage:** none seen in either direction. All 1,680 requests answered 200. The slowest took 0.85 s. Requests were up to 2 s apart, so a shorter outage could go unseen.
- **Real catalogue:** `/api/health` named `13ff19ab930c...` from 09:21:19. `/api/release-groups/05f453cf-b4ac-4849-8194-60758ed64fa4` answered "No Message", 1985.
- **Back on the fixture:** `/api/health` named `dc00ceef216b...` from 09:31:46. The same address answered 404. The smoke test passed, 5 of 5.
- **These 2 times show when the load committed.** An old container answered them, because the new one was still starting.
- **Second instance:** in the 09:20 save, it found the catalogue of the first one and skipped the load.
- **The console variable overrides the image's default.**

## The grace period

The console describes it as "some time to start before the healthcheck is performed". In practice, Omegon replaced the second instance only after this time had passed:

| Grace period | First container start to second instance |
|---|---|
| 30 s, at the 08:56 deploy | 32 s |
| 180 s | 189 s, twice |
| 60 s | About 70 s, worked out from the second instance's start |

- At 30 s, a start without a load already took 26 to 29 s. The log shows failed checks from the first seconds, which the description doesn't explain.
- At 180 s, a deploy would pass the 180 s that `deploy/omegon.sh` waits.
- 60 s leaves 20 s above the 40 s start with the real load. That start ran with 180 s, so the 2 together are not tested.

## Not measured

- **Storage.** The console shows none for the database. Locally it grew from 8.6 MB to 47 MB ([evidence](2027-01-02-catalogue-in-the-image.md)).
- What Omegon does when a start takes longer than the grace period. No start did.
- A failed load on Omegon.
- A deploy of a new image or a new migration. All 3 deploys ran the same image.
