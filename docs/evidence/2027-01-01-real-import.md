# First full import of a real MusicBrainz dump

Measured on 1 January 2027 for issue #150, at commit `7c0a916`. Dump `20261226-002605`. Command: `pnpm catalogue:import 20261226-002605`. Node 26.11.1, PostgreSQL 18, a MacBook Pro with a 4-core Intel i5-1038NG7 (8 threads).

## Result

2 runs, one after the other, gave identical files. `diff -r` on the 2 output folders printed nothing. `summary.json` has the SHA-256 `13ff19ab930cf337f52e134cdbdc4bde00d0e3beb91e58fd6b3ee2660ba399b4` in both.

The 13 files and the summary take 7.9 MB. Uncompressed, the files take 18.9 MB. ADR 0016 says about 50 MB, which was the size inside PostgreSQL under an earlier rule. The checksums below cover the uncompressed content, and are the same for both runs.

| Table | Rows | File size | SHA-256, runs 1 and 2 |
|---|---|---|---|
| `artist` | 4,289 | 137 kB | `22bc7eda03d7c20923cdc6a246b6121155b0c9707b466291a22e29bcfae61a7d` |
| `artist_connection` | 2,532 | 53 kB | `fa0780e7b6a8fa5db06e5e100fc3429cfd1b70f28fff798aaff452eb2f1b3b25` |
| `artist_link` | 6,912 | 171 kB | `ead6715a8b09aa4eaed2b5edcddb993e78baee09bd7590f52a594779a01cc10d` |
| `tag` | 2,749 | 13 kB | `18bc48cb444fa8e783db1214614504a4fb219732ea40d7e960d49c5dc041439e` |
| `artist_tag` | 7,937 | 72 kB | `3c1916dec30e5ffa87933b2fc8a0420a8d1d7c8d7bf22d4d39519692c591bf03` |
| `release_group` | 32,184 | 2,049 kB | `8fd1c30fa2cf86b14afc89304a092887723123ef37649e83149af8e0b6743504` |
| `release_group_artist` | 36,124 | 1,514 kB | `4486205627631537d138d5a0ea792c4990339899cb76b4551092c64bb7d7d2d4` |
| `release_group_tag` | 80,114 | 675 kB | `0184dc79cff0c440056c87a5fc79029f9809e79ab797731b21a7e078a40916e3` |
| `release` | 36,250 | 2,520 kB | `2b674e42b050afdb1981c8e7b870e1579c280c2518546851c19eb86848ba3625` |
| `label` | 3,307 | 99 kB | `053191e2f76a6ec44f3cb16e9d57b93873c41e4c7d1451ffc4446a04f46cf0db` |
| `label_link` | 1,333 | 40 kB | `1a43815b01c8a02ab751cbc120c2037d546ababeb45ea5e80f02088147e261bc` |
| `release_label` | 16,287 | 518 kB | `f018b23c6e11f07f2df91a95247e9dc91f7d9e4647218322485628635caaeaf8` |
| `redirect` | 1,535 | 54 kB | `43ab438389fcb3afb37e0182f6d9bace3d4c947feb87f290c79670c1949de5f4` |

"Everyday Is Kill" and "BRUTALWAVE" are in the catalogue. The home page and the smoke test can keep them.

## Duration

| Step | Run 1 | Run 2 |
|---|---|---|
| Download the dump | 0.0 s, already on disk | 0.0 s |
| Check the archives | 27.3 s | 19.1 s |
| Unpack the tables | 1,401.6 s | 1,613.8 s |
| Start a temporary database | 2.0 s | 1.7 s |
| Load the tables | 232.4 s | 235.5 s |
| Pick the catalogue | 135.2 s | 141.3 s |
| Write the files | 0.9 s | 1.4 s |
| **Total** | **30 min 6 s** | **33 min 39 s** |

The total includes about 6 seconds outside the steps, such as the cleanup. Both runs had low priority (`nice -n 10`), and the database was limited to 3 CPUs. Analysis scripts and small tests ran next to run 2. So these times are higher than on an idle machine.

## Disk use

Sampled about every 5 seconds. The highest value of each:

| What | Run 1 | Run 2 |
|---|---|---|
| Unpacked tables, in the dump folder | 8.9 GB | 8.9 GB |
| Temporary database, on Docker's disk | 12.4 GB | 12.1 GB |
| Both at once | 21.2 GB | 21.0 GB |

The dump itself takes another 8.6 GB. The settings file said 10 GB for the database. It now says 13 GB.

## Counts against the ADRs

| Fact | ADRs 0014 and 0015 | This import | Gap |
|---|---|---|---|
| Artists | about 4,290 | 4,289 | 1 |
| Release groups | 32,192 | 32,184 | 8 |
| Releases | 36,261 | 36,250 | 11 |
| Release groups with 1 release | 29,317 | 29,312 | 5 |
| Release groups without a tag | 15,293 | 15,290 | 3 |
| Release groups with a core tag, compilations aside | 11,618 | 11,616 | 2 |
| Various-artists compilations | 490 | 490 | 0 |
| Release groups without a country, compilations aside | 5,258 | 5,258 | 0 |
| Release groups with several countries | 441 | 441 | 0 |
| Release groups without a year | 227 | 227 | 0 |
| Artists with listed members | at most 303 | 307 | 4 more |
| Tags | 1,730 | 2,749 | 1,019 |

**2 odd spellings explain the gaps in release groups, releases and artists.** The count behind the ADRs compared only the letters of a tag. ADR 0014 ignores only case, spaces and hyphens, and so does the import.

- Iren Aira has 8 release groups with 11 releases. 1 carries "synthwave" with an invisible character in front (U+2060). The import doesn't match it, so the artist stays out. Their own tags are ambient, new age and meditation.
- "Echoes" (`476a4d60-c747-4c3b-aae3-bc388ded505d`) carries "#synthwave". It is in the catalogue, without a core tag.

A recount on the raw tables with letters only gives the ADR figures: 4,290 artists, 32,192 release groups and 36,261 releases. It also gives 29,317 with 1 release and 15,293 without a tag. The import follows the ADR, so the SQL stays as it is.

**The 4 extra artists with members are probably the ones marked as a person.** MusicBrainz lists members for 4 such artists. Without them, the count is 303. The query behind the ADR figure is gone, so this is an inference.

**The tag gap is a different way to count.** The ADR counted each spelling on release groups. The same recount gives 1,730 that way. The import merges spellings, which leaves 1,645 on release groups, and adds the tags that only artists carry. Together that is 2,749.

ADR 0015 counted labels on 21,772 release groups only. On all 32,184, the import finds:

| Release groups with | Count |
|---|---|
| A real label | 13,584 (42%) |
| Only "[no label]" | 6,097 (19%) |
| No label data | 12,503 (39%). 9,972 of these have a Bandcamp link |
| A buy link (a Bandcamp album or track) | 21,961 (68%) |
| A cover | 27,209 (85%) |

## Comparison with musicbrainz.org

A script compared 10 artists with the MusicBrainz API on 1 January 2027, at most 1 request per 1.1 seconds. All 10 match.

| Artist | Why this one |
|---|---|
| Arpitect | "In" exception |
| nuphory | Asked for by a merged ID, `8982e211-5399-46e7-aecb-4c6a7cc1de23`. The redirect leads to the same artist |
| Futurecop! | Shared release group: "Hold Me Forever", with Friday Night Firefight, who is outside the catalogue |
| Deadly Avenger | Made "Everyday Is Kill" |
| HUBRID | Made "BRUTALWAVE" |
| Le Cassette | Band with a listed member |
| Video 2000, Siamese Youth, GIRLS TAPE STORE, Magic Machines | Picked at random |

For each artist: name, type, country, the full set of release groups, tags with votes, links and members. For 1 release group of each: title, credit, first release date, the set of releases, and tags with votes. For 1 release of that: date, labels, self-released and Bandcamp link.

The same release group check passed for the shared release group above and for the compilation "GODWAVE". The "out" exception Hapax is not in the catalogue.

Not compared: an artist's other projects, and the release that holds the cover.

## Bug found: a lost database left the unpacked tables behind

An earlier attempt failed during "Load the tables", because Docker Desktop stopped. The import ended on an unhandled error and left 8.9 GB of unpacked tables in the dump folder.

The run now stops with the same exit code and removes them. `lost-database.test.ts` kills the database of a synthetic run. It failed before the fix and passes after it.

## Open

The "in" exceptions Demin and MPM Soundtracks match artists without release groups, so they stay out. Their MusicBrainz IDs may be wrong.
