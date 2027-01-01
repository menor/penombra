# MusicBrainz fixture: stable output and polite requests

**Outdated since 1 January 2027 (#151).** The script and this fixture are gone. `apps/api/import/cut-fixture.ts` now cuts the fixture from the import output.

Measured 14 December 2026 for issue #67. Node 26.11.1, pnpm 11.24.0.

The script `apps/api/scripts/fetch-fixture.ts` writes `apps/api/fixtures/release-groups.json`. Run it by hand with `pnpm --filter @penombra/api fixture:fetch`. No test, CI job or package script calls it.

## Why the script looks up fixed IDs

The first version searched each core tag and took the top results. Two runs 1 minute apart gave different fixtures: 5 of 20 rows changed.

The search order varies between calls for large tags. 3 calls of 100 results each per tag:

| Tag | Results | Same order | Same 100 release groups | In all 3 calls |
|---|---|---|---|---|
| synthwave | 14,399 | No | No | 99 of 100 |
| coldwave | 2,794 | No | No | 87 of 100 |
| darkwave | 491 | Yes | Yes | 100 of 100 |
| retrowave | 280 | Yes | Yes | 100 of 100 |

Sorting the results cannot fix a set that changes. The script now holds 20 pinned MusicBrainz IDs. They came from the top of each tag's search, picked once. The script looks up each ID. It fails when a release group has lost its core tag.

Picks per core tag: synthwave 4, darkwave 4, coldwave 3, retrowave 3, outrun 3, dark synth 3. 2 rows have no first release year.

## Stable output

2 runs in a row, then `diff` of the 2 fixtures:

```text
synthwave: 4
darkwave: 4
coldwave: 3
retrowave: 3
outrun: 3
dark synth: 3
Wrote 20 release groups to .../apps/api/fixtures/release-groups.json
```

`diff` printed nothing. The fixture also passes `oxfmt --check` unchanged.

## Request rate

- The script waits at least 1.1 s between requests. A retry doubles the wait: 1.1, 2.2, 4.4, 8.8, 17.6 and 35.2 s, over at most 6 attempts.
- MusicBrainz answered HTTP 503 ("busy") to 10 of 30 requests in run 1. That run took 54.8 s: 0.55 requests per second. Run 2 also needed 10 retries and took 54.8 s.
- The `x-ratelimit-remaining` header read 224, 5 and 144 on 3 requests 3 s apart. The rate-limit bucket looks shared with other clients. This is an inference, not a measurement.

## User-Agent

`penombra-fixture/0.1 ( https://github.com/menor/penombra )`. MusicBrainz asks for a contact in the User-Agent. The public repo URL gives one without an email.

## Nothing else calls MusicBrainz

Outside `data-check/` and the docs, `musicbrainz.org` appears in 1 tracked file: the fetch script. The `fixture:fetch` command appears only in `apps/api/package.json`. `pnpm check`, which CI runs, does not call it.
