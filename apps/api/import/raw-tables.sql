-- The needed MusicBrainz tables, with every column in the order of the dump.
-- `COPY` fails when the dump has another number of columns.
-- Source: admin/sql/CreateTables.sql in metabrainz/musicbrainz-server.
-- Unlogged: the data is thrown away after the run.

create unlogged table artist (
  id integer,
  gid uuid,
  name text,
  sort_name text,
  begin_date_year smallint,
  begin_date_month smallint,
  begin_date_day smallint,
  end_date_year smallint,
  end_date_month smallint,
  end_date_day smallint,
  type integer,
  area integer,
  gender integer,
  comment text,
  edits_pending integer,
  last_updated timestamptz,
  ended boolean,
  begin_area integer,
  end_area integer
);

-- The old ID of each merged artist.
create unlogged table artist_gid_redirect (
  gid uuid,
  new_id integer,
  created timestamptz
);

create unlogged table artist_type (
  id integer,
  name text,
  parent integer,
  child_order integer,
  description text,
  gid uuid
);

create unlogged table artist_credit (
  id integer,
  name text,
  artist_count smallint,
  ref_count integer,
  created timestamptz,
  edits_pending integer,
  gid uuid
);

create unlogged table artist_credit_name (
  artist_credit integer,
  position smallint,
  artist integer,
  name text,
  join_phrase text
);

create unlogged table release_group (
  id integer,
  gid uuid,
  name text,
  artist_credit integer,
  type integer,
  comment text,
  edits_pending integer,
  last_updated timestamptz
);

create unlogged table tag (
  id integer,
  name text,
  ref_count integer
);

create unlogged table artist_tag (
  artist integer,
  tag integer,
  count integer,
  last_updated timestamptz
);

create unlogged table release_group_tag (
  release_group integer,
  tag integer,
  count integer,
  last_updated timestamptz
);
