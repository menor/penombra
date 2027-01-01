-- The catalogue: docs/adr/0015-store-only-facts-a-page-uses.md. Diagram: docs/catalogue-tables.md
-- The loader replaces all rows at once. Nothing outside the catalogue may have a foreign key into
-- it: docs/adr/0018-refresh-by-hand-and-keep-list-entries.md
-- Column names and their order match the catalogue files. The loader checks that.
-- Each index serves a foreign key that no primary key covers. Without it, each deleted row scans a table.

-- The Phase 1 table held 20 fixture rows. The loader fills the new one in the same start.
drop table release_group;

create table artist (
  mbid uuid primary key,
  name text not null,
  type text,
  country text
);
comment on column artist.type is 'MusicBrainz''s own type, such as Person or Group. Null when unknown.';
comment on column artist.country is '2-letter ISO 3166-1 code. Null when unknown.';

create table artist_connection (
  artist uuid not null references artist,
  position integer not null,
  kind text not null check (kind in ('member', 'project')),
  connected_artist uuid references artist,
  name text not null,
  primary key (artist, position)
);
create index on artist_connection (connected_artist);
comment on column artist_connection.kind is 'A member of this band, or another project of this solo artist.';
comment on column artist_connection.connected_artist is 'Null when the connected artist is outside the catalogue.';

create table artist_link (
  artist uuid not null references artist,
  site text not null check (site in ('bandcamp', 'discogs', 'spotify')),
  url text not null,
  primary key (artist, url)
);

create table tag (
  name text primary key
);

create table artist_tag (
  artist uuid not null references artist,
  tag text not null references tag,
  votes integer not null,
  primary key (artist, tag)
);
create index on artist_tag (tag);

create table release_group (
  mbid uuid primary key,
  title text not null,
  artist_credit text not null,
  first_release_year integer,
  first_release_month integer,
  first_release_day integer,
  types text[] not null,
  cover_release uuid
);
create index on release_group (cover_release);
comment on column release_group.artist_credit is 'The artists as printed on the release group.';
comment on column release_group.first_release_year is 'Null when MusicBrainz has no release date.';
comment on column release_group.types is 'MusicBrainz''s own types. The primary type comes first, such as Album.';
comment on column release_group.cover_release is 'The release that has the cover. Null when none has one.';

create table release_group_artist (
  release_group uuid not null references release_group,
  position integer not null,
  artist uuid references artist,
  name text not null,
  primary key (release_group, position)
);
create index on release_group_artist (artist);
comment on column release_group_artist.artist is 'Null when the credited artist is outside the catalogue.';

create table release_group_tag (
  release_group uuid not null references release_group,
  tag text not null references tag,
  votes integer not null,
  primary key (release_group, tag)
);
create index on release_group_tag (tag);

create table release (
  mbid uuid primary key,
  release_group uuid not null references release_group,
  title text not null,
  release_year integer,
  release_month integer,
  release_day integer,
  self_released boolean not null,
  bandcamp_url text
);
create index on release (release_group);
comment on column release.release_year is 'Of the earliest known date in any country. Null when unknown.';
comment on column release.self_released is 'False also when MusicBrainz has no label data. Then no release_label row exists either.';
comment on column release.bandcamp_url is 'An album or track page, so a buy link.';

-- A release group and its releases point at each other. So this key is checked at the end of the load.
alter table release_group
  add foreign key (cover_release) references release deferrable initially deferred;

create table label (
  mbid uuid primary key,
  name text not null
);

create table label_link (
  label uuid not null references label,
  site text not null check (site = 'bandcamp'),
  url text not null,
  primary key (label, url)
);

create table release_label (
  release uuid not null references release,
  label uuid not null references label,
  primary key (release, label)
);
create index on release_label (label);

create table redirect (
  kind text not null check (kind in ('artist', 'release_group', 'label')),
  old_mbid uuid not null,
  new_mbid uuid not null,
  primary key (kind, old_mbid)
);
comment on table redirect is 'The old MusicBrainz IDs of merged artists, release groups and labels.';
comment on column redirect.new_mbid is 'An ID in the table that kind names. 3 tables, so no foreign key.';

create table loaded_catalogue (
  identity text primary key,
  dump_date text not null
);
comment on table loaded_catalogue is 'The catalogue that the tables hold: 1 row, or none before the first load.';
comment on column loaded_catalogue.identity is 'The SHA-256 of its summary file.';
comment on column loaded_catalogue.dump_date is 'The name of the MusicBrainz dump, such as 20261226-002605.';
