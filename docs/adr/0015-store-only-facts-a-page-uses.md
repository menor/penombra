---
status: accepted
date: 2026-12-28
---

# Store only the catalogue facts a page uses

The schema stores the facts that a planned page, filter, chart or MCP tool uses. Everything else stays in the dump. We chose this because the catalogue can be rebuilt: adding a fact later takes a migration and an import rerun, and no data is lost by waiting. The cost: fans can't filter by things we left out, such as vinyl or Japanese pressings.

Decided in [#131](https://github.com/menor/penombra/issues/131).

## The tables in outline

Column names and types come with the migration. Artists, release groups, releases and labels keep their MusicBrainz ID as the key.

| Table | What it stores |
|---|---|
| Artist | Name, person or group, country (may be empty) |
| Artist connection | Band members, and the other projects of a solo artist. A name outside the catalogue is text only |
| Release group | Title, artist credit as printed, first release date, types, which release holds the cover |
| Release group artist | The credited artists, in order. Only admitted artists have a page (ADR 0014) |
| Release | Title, date, Bandcamp album or track link, self-released or not |
| Label | Name |
| Release label | Which labels published which release |
| Tag | Name, with spellings merged as in ADR 0014 |
| Artist tag, release group tag | Every tag with 1 vote or more, and its votes |
| Artist link, label link | Bandcamp, Discogs and Spotify for artists. Bandcamp for labels |

Dates keep the year, month and day, as far as MusicBrainz knows them. Types are MusicBrainz's own, such as album, EP, single, remix, live and soundtrack.

**Left in the dump:** release country, format, barcode, catalogue number, recordings, tracks, production credits and lyrics.

## The choices behind it

- **Country is the artist's country.** A city or region resolves to its country. A release group by admitted artists from 2 countries appears under both. An artist without a country is "Unknown" in the filter. A various-artists compilation has no country and is not "Unknown". We don't store a release's country, because it would give the word a second meaning.
- **Self-released is a fact, not a label.** MusicBrainz marks such releases with a special label, "[no label]". Stored as a label, it would top every label ranking. Merged with missing data, a recorded fact would be lost. A release group is self-released when at least 1 of its releases is, so it can also have a label. A release without label data is unknown, and we never guess.
- **All tags, not only the core tags.** The tag mix in list analytics needs them. Which tags guests and members see is a Phase 3 decision. An artist's tags are not copied to their untagged release groups.
- **Other projects without the legal name.** An artist page can say "Also: L'Enfant de la Forêt". It does not name the person behind the alias.
- **Track links count as buy links.** Bandcamp sells most singles on a track page, not an album page.

## The counts

Dump of 26 December 2026, with the rule of ADR 0014: 32,192 release groups.

| Fact | Result | Counted on |
|---|---|---|
| Artist has a country | 2,935 of 4,375 (67%) | Admitted artists, with the 85 that have no release groups |
| Release group without a country | 5,258 (16%), and 490 compilations | All |
| Release group with several countries | 441 (1%) | All |
| Release group with 1 release | 29,317 (91%), of 36,261 releases | All |
| Release group without a tag | 15,293 (48%) | All |
| Tags | 1,730, of which 830 appear once | All |
| Release group without a year | 227 (1%) | All |
| Real label | 8,653 (40%) | 21,772 release groups |
| Only "[no label]" | 4,508 (21%) | 21,772 release groups |
| No label data | 8,611 (40%). 7,118 of these have a Bandcamp link | 21,772 release groups |
| Bandcamp album or track link | At least 15,540 (48%) | All, but links were not loaded for every one |
| Artists with listed members | At most 303 | Admitted artists |

The 21,772 are the ones whose labels were loaded for [#126](https://github.com/menor/penombra/issues/126). They are not a random sample. The import will count all of them.

## Considered options

- **Mirror the MusicBrainz tables.** Rejected: many more tables and rows, for facts no page shows.
- **Release groups only, without releases.** Rejected: labels, covers and nearly all Bandcamp links belong to releases.
- **The country of each release.** Rejected: it says where an edition was sold, not where the music comes from. Many digital releases are marked "worldwide".
- **Core tags only.** Rejected: the tag mix would have 4 words.

## Consequences

- Self-released counts are too low, because many of the releases without label data may be self-released. Charts must show "Unknown" next to it.
- Filters and charts must handle a missing country, label, tag and year.
- Tags are CC BY-NC-SA 3.0 (ADR 0007), so storing all of them widens what that licence covers.
- The stored tags could support "related artists" later. `plan.md` keeps recommendations out of scope.
- Revisit when a page needs a fact that is missing here.
