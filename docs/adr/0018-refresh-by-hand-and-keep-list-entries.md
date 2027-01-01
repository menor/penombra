---
status: accepted
date: 2026-12-29
---

# Refresh by hand, and never drop a list entry that left the catalogue

A refresh replaces the catalogue with one built from a newer MusicBrainz dump. The owner runs it by hand, about once a month. A list entry survives it, even when its release group leaves the catalogue. We chose this because a list belongs to the guest or member who made it, and a change in MusicBrainz tags should not edit it. The cost: each entry keeps its own copy of title, artist and year.

Decided in [#133](https://github.com/menor/penombra/issues/133). The import is ADR 0016 and the route to production is ADR 0017.

## What happens to a list

| Case | What the owner of the list sees |
|---|---|
| The release group leaves the catalogue | The entry stays, with its title, artist, year, position and entry link. It says "No longer in the catalogue". Charts count it as "Unknown" |
| It comes back in a later refresh | The entry is normal again |
| MusicBrainz merged it into another | The entry follows to the surviving release group, with no message |
| The survivor is outside the catalogue | The first row applies |
| Both merged release groups are in the list | The higher entry stays. It keeps its entry link, or takes the other one if it has none |
| A rollback to an older catalogue | The same rules |

The merge of 2 entries is the only case where a refresh removes one. If both have an entry link, the lower one is lost.

## How the load works

- **1 transaction.** The load deletes all catalogue rows and inserts the new ones in 1 transaction. Readers see the old catalogue until it ends, then the new one. It must not use `TRUNCATE`, which blocks readers. A Phase 2 test proves it.
- **Lists stay outside it.** An entry points to a MusicBrainz ID that may be missing from the catalogue. So the database can't enforce that link with a foreign key.
- **1 more file.** The import also writes the old and new IDs of merged release groups, artists and labels, when the survivor is in the catalogue. The dump has them in its `*_gid_redirect` tables. They hold past merges too, so a refresh can skip dumps.

## What visitors see

- **During a refresh:** errors for about 42 seconds. This is an estimate: 32 seconds for a deploy, measured on 21 December 2026, plus 10 seconds for a load of synthetic rows on a local machine (ADR 0017).
- **At an old address:** a merged release group, artist or label redirects to the survivor's page. A page that left the catalogue says so and links to MusicBrainz.
- **In the footer of every page:** the dump date, the licence of tags, first release dates and cover choices, and the cover source. MCP answers and exports carry the date and the licence (ADR 0007). A skipped refresh is visible this way.

## Who builds what

| Phase | Part |
|---|---|
| 2 | The load, the file of merged IDs and the test with a reader |
| 3 | The footer, the redirects and the page for something that left |
| 4 | The rules for list entries |

## Considered options

- **Drop the entry.** Rejected: least code, but people lose something they chose, with no explanation.
- **Keep the full record of a listed release group, hidden from browsing.** Rejected: charts would stay complete, but every filter, count and search would have to leave it out.
- **Switch to 2 instances now.** Deferred to [#122](https://github.com/menor/penombra/issues/122): the host says 1 instance then stays available during a deploy, but we have not tested it. Old and new code would share a database, so each migration must work with the code before it. That would slow Phase 2, which rewrites most of the schema. The load above already fits 2 instances.
- **A schedule in GitHub Actions.** Deferred: the import doesn't fit a standard machine yet (ADR 0016).
- **Refresh with no rhythm.** Rejected: the catalogue could go stale without anyone noticing.

## Consequences

- Each refresh costs the owner a download of about 8.6 GB, or 50 minutes at the measured 3 MB/s, and 1 pull request to review.
- New music can be missing for a month or more.
- We don't know how many release groups leave or merge between 2 dumps. The first refresh measures it.
- Revisit the schedule after 3 refreshes. Revisit the outage when #122 has its result.
