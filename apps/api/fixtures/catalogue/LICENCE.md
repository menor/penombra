This folder is a small cut of the catalogue, for tests and local development. It keeps 20 release groups, picked by hand.

These files are a catalogue for [Penombra](https://github.com/menor/penombra). They are built from the [MusicBrainz](https://musicbrainz.org) data dump named in `summary.json`.

## Tags, cover choices and first release dates: CC BY-NC-SA 3.0

This data is under the [Creative Commons Attribution-NonCommercial-ShareAlike 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/) licence:

- `tag.tsv.gz`, `artist_tag.tsv.gz` and `release_group_tag.tsv.gz`
- in `release_group.tsv.gz`, the columns `cover_release`, `first_release_year`, `first_release_month` and `first_release_day`

The files hold no cover images. `cover_release` only names the release that has the cover.

You must credit MusicBrainz. You may not use it commercially. If you share a changed version, use the same licence.

Changes made to it: only artists and release groups of synthwave and its close relatives are kept. Spellings of the same tag are merged, with the highest vote count. Tags with 0 votes are left out. 1 cover is picked per release group.

## Everything else: CC0

The other data is MusicBrainz core data, in the public domain under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

Source of these terms: [MusicBrainz data licence](https://musicbrainz.org/doc/About/Data_License).
