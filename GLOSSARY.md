# Penombra

A visual catalogue of synthwave and its close relatives: dark synth, retrowave and outrun. It is built on MusicBrainz data, with lists kept by guests and members.

## Catalogue

**Catalogue**:
Penombra's copy of the MusicBrainz artists whose tags place them in synthwave or a close relative, with all their release groups. Exceptions are added or left out by hand. It also holds the various-artists compilations that carry a core tag.
_Avoid_: dataset, database, library

**Refresh**:
Replacing the catalogue with one built from a newer MusicBrainz dump. Release groups can join, leave or merge.
_Avoid_: update, sync, reimport

**Artist**:
A person or group credited on a release group, as MusicBrainz records it.
_Avoid_: band, act

**Release group**:
One musical work across all its editions, such as an album, EP or single. Each tile in the grid and each row in the table is one release group.
_Avoid_: record, album (an album is one type of release group)

**Release**:
One edition of a release group, with its own label, date and cover.
_Avoid_: pressing, version

**Cover**:
The front image of a release, shown for its release group. Some release groups have none.
_Avoid_: artwork, album art, thumbnail

**Label**:
The company that published a release. A release group can have several labels through its releases.
_Avoid_: publisher, imprint

**Self-released**:
Published without a label, as MusicBrainz records it. A release group is self-released when at least 1 of its releases is. A release with no label information is unknown, not self-released.
_Avoid_: no label, independent, unsigned

**Country**:
Where an artist is based. A release group has the countries of its credited artists who are in the catalogue. A various-artists compilation has none.
_Avoid_: origin, nationality, release country

**Tag**:
A word that MusicBrainz users vote onto an artist or a release group. One item can carry many tags.
_Avoid_: genre, sub-genre, style

**Core tag**:
One of the 4 tags that count towards admitting an artist: synthwave, dark synth, retrowave, outrun. A release group with 2 core tags belongs to both. A release group can be in the catalogue without one.
_Avoid_: genre, sub-genre, category

**Rival tag**:
One of the 5 tags that count against admitting an artist: darkwave, coldwave, chillwave, vaporwave, synth-pop.
_Avoid_: banned tag, excluded genre

**Exception**:
An artist that the owner put in or left out by hand, whatever their tags say.
_Avoid_: allow list, block list, override

**Synthetic rows**:
Generated data for stress tests. Never part of the catalogue, and always labelled as synthetic.
_Avoid_: fake data, test catalogue

## People and lists

**Guest**:
A person using Penombra without credentials. A guest can keep private lists for 30 days.
_Avoid_: user, visitor, anonymous user

**Member**:
A person who has signed up. Signing up turns a guest into a member and keeps the guest's lists.
_Avoid_: user, account, person (MusicBrainz uses Person as an artist type)

**List**:
A named, ordered set of entries with one owner. It is private or public.
_Avoid_: collection, playlist, crate

**Entry**:
One release group in one list, with its position and an optional entry link. A release group appears at most once per list. An entry stays when its release group leaves the catalogue.
_Avoid_: item, list item

## Links

**Buy link**:
A Bandcamp album or track URL attached to a release group or one of its releases, on the artist's or the label's Bandcamp.
_Avoid_: store link, purchase link

**Search link**:
A generated Bandcamp search for an artist and a title. Shown when no buy link exists, and labelled as a search.
_Avoid_: buy link, fallback link

**Artist link**:
The home page of an artist on Bandcamp, Discogs or Spotify. Never a buy link.

**Label link**:
The home page of a label on Bandcamp. Never a buy link.

**Entry link**:
A URL that a guest or member attaches to an entry.
_Avoid_: custom link, user link
