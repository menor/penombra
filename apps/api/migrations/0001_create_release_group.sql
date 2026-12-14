create table release_group (
  mbid uuid primary key,
  title text not null,
  first_release_year integer
);

comment on column release_group.first_release_year is 'Null when MusicBrainz has no release date.';
