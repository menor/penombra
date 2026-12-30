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

-- The old ID of each merged artist, release group and label.
create unlogged table artist_gid_redirect (
  gid uuid,
  new_id integer,
  created timestamptz
);

create unlogged table release_group_gid_redirect (
  gid uuid,
  new_id integer,
  created timestamptz
);

create unlogged table label_gid_redirect (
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

create unlogged table release_group_meta (
  id integer,
  release_count integer,
  first_release_date_year smallint,
  first_release_date_month smallint,
  first_release_date_day smallint,
  rating smallint,
  rating_count integer
);

create unlogged table release_group_primary_type (
  id integer,
  name text,
  parent integer,
  child_order integer,
  description text,
  gid uuid
);

create unlogged table release_group_secondary_type (
  id integer,
  name text,
  parent integer,
  child_order integer,
  description text,
  gid uuid
);

create unlogged table release_group_secondary_type_join (
  release_group integer,
  secondary_type integer,
  created timestamptz
);

create unlogged table release (
  id integer,
  gid uuid,
  name text,
  artist_credit integer,
  release_group integer,
  status integer,
  packaging integer,
  language integer,
  script integer,
  barcode text,
  comment text,
  edits_pending integer,
  quality smallint,
  last_updated timestamptz
);

create unlogged table release_country (
  release integer,
  country integer,
  date_year smallint,
  date_month smallint,
  date_day smallint
);

create unlogged table release_unknown_country (
  release integer,
  date_year smallint,
  date_month smallint,
  date_day smallint
);

create unlogged table release_label (
  id integer,
  release integer,
  label integer,
  catalog_number text,
  last_updated timestamptz
);

create unlogged table label (
  id integer,
  gid uuid,
  name text,
  begin_date_year smallint,
  begin_date_month smallint,
  begin_date_day smallint,
  end_date_year smallint,
  end_date_month smallint,
  end_date_day smallint,
  label_code integer,
  type integer,
  area integer,
  comment text,
  edits_pending integer,
  last_updated timestamptz,
  ended boolean
);

-- Connects a release (entity0) to a URL (entity1).
create unlogged table l_release_url (
  id integer,
  link integer,
  entity0 integer,
  entity1 integer,
  edits_pending integer,
  last_updated timestamptz,
  link_order integer,
  entity0_credit text,
  entity1_credit text
);

create unlogged table url (
  id integer,
  gid uuid,
  url text,
  edits_pending integer,
  last_updated timestamptz
);

-- The 2-letter code of each country.
create unlogged table iso_3166_1 (
  area integer,
  code text
);

create unlogged table l_area_area (
  id integer,
  link integer,
  entity0 integer,
  entity1 integer,
  edits_pending integer,
  last_updated timestamptz,
  link_order integer,
  entity0_credit text,
  entity1_credit text
);

create unlogged table l_artist_artist (
  id integer,
  link integer,
  entity0 integer,
  entity1 integer,
  edits_pending integer,
  last_updated timestamptz,
  link_order integer,
  entity0_credit text,
  entity1_credit text
);

-- Connects an artist (entity0) to a URL (entity1).
create unlogged table l_artist_url (
  id integer,
  link integer,
  entity0 integer,
  entity1 integer,
  edits_pending integer,
  last_updated timestamptz,
  link_order integer,
  entity0_credit text,
  entity1_credit text
);

-- Connects a label (entity0) to a URL (entity1).
create unlogged table l_label_url (
  id integer,
  link integer,
  entity0 integer,
  entity1 integer,
  edits_pending integer,
  last_updated timestamptz,
  link_order integer,
  entity0_credit text,
  entity1_credit text
);

-- What the links between 2 rows of the `l_` tables mean, and when they were true.
create unlogged table link (
  id integer,
  link_type integer,
  begin_date_year smallint,
  begin_date_month smallint,
  begin_date_day smallint,
  end_date_year smallint,
  end_date_month smallint,
  end_date_day smallint,
  attribute_count integer,
  created timestamptz,
  ended boolean
);

create unlogged table link_type (
  id integer,
  parent integer,
  child_order integer,
  gid uuid,
  entity_type0 text,
  entity_type1 text,
  name text,
  description text,
  link_phrase text,
  reverse_link_phrase text,
  long_link_phrase text,
  last_updated timestamptz,
  is_deprecated boolean,
  has_dates boolean,
  entity0_cardinality smallint,
  entity1_cardinality smallint
);

-- Source: admin/sql/caa/CreateTables.sql in metabrainz/musicbrainz-server.
create schema cover_art_archive;

create unlogged table cover_art_archive.art_type (
  id integer,
  name text,
  parent integer,
  child_order integer,
  description text,
  gid uuid
);

create unlogged table cover_art_archive.cover_art (
  id bigint,
  release integer,
  comment text,
  edit integer,
  ordering integer,
  date_uploaded timestamptz,
  edits_pending integer,
  mime_type text,
  filesize integer,
  thumb_250_filesize integer,
  thumb_500_filesize integer,
  thumb_1200_filesize integer
);

create unlogged table cover_art_archive.cover_art_type (
  id bigint,
  type_id integer
);

-- The release that MusicBrainz users chose for the cover of a release group.
create unlogged table cover_art_archive.release_group_cover_art (
  release_group integer,
  release integer
);
