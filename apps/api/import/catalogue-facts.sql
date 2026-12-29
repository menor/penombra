-- Collects the facts of the picked catalogue: docs/adr/0015-store-only-the-catalogue-facts-a-page-uses.md
-- The tables in the schema `catalogue` become the catalogue files.
analyze;

create schema catalogue;

create unlogged table catalogue.artist as
select artist.gid as mbid, artist.name, artist_type.name as type
from artist
join admitted_artist using (id)
left join artist_type on artist_type.id = artist.type;

-- A credited artist outside the catalogue keeps their name, without a link.
create unlogged table catalogue.release_group_artist as
select
  release_group.gid as release_group,
  credited.position,
  case when admitted_artist.id is not null then artist.gid end as artist,
  credited.name
from release_group
join admitted_release_group using (id)
join artist_credit_name credited using (artist_credit)
join artist on artist.id = credited.artist
left join admitted_artist on admitted_artist.id = credited.artist;

-- 1 row per country, or 1 row without a country.
create unlogged table release_date as
select release, date_year as year, date_month as month, date_day as day from release_country
union all
select release, date_year, date_month, date_day from release_unknown_country;

-- An unknown part sorts last, so "May 2017" wins over "2017".
create unlogged table earliest_release_date as
select distinct on (release) release, year, month, day
from release_date
where release in (
  select release.id from release join admitted_release_group on admitted_release_group.id = release_group
)
order by release, year, month, day;

create unlogged table admitted_release as
select release.id, release.gid, release.name, release.release_group, year, month, day
from release
join admitted_release_group on admitted_release_group.id = release.release_group
left join earliest_release_date on earliest_release_date.release = release.id;

-- MusicBrainz's "[no label]". It states that a release has no label, so it is a fact, not a label.
create unlogged table no_label as
select id from label where gid = '157afde4-4bf5-4039-8ad2-5a15acc85176';

create unlogged table self_released as
select distinct release
from release_label
where label in (select id from no_label);

-- An album link wins over a track link.
create unlogged table bandcamp_link as
select distinct on (admitted_release.id) admitted_release.id as release, url
from admitted_release
join l_release_url on l_release_url.entity0 = admitted_release.id
join url on url.id = l_release_url.entity1
where url ~ '^https?://([^/]+\.)?bandcamp\.com/(album|track)/'
order by admitted_release.id, url ~ '\.com/album/' desc, url;

create unlogged table catalogue.release as
select
  admitted_release.gid as mbid,
  release_group.gid as release_group,
  admitted_release.name as title,
  year as release_year,
  month as release_month,
  day as release_day,
  self_released.release is not null as self_released,
  bandcamp_link.url as bandcamp_url
from admitted_release
join release_group on release_group.id = admitted_release.release_group
left join self_released on self_released.release = admitted_release.id
left join bandcamp_link on bandcamp_link.release = admitted_release.id;

-- Distinct, because a label can give 1 release several catalogue numbers.
create unlogged table catalogue.release_label as
select distinct admitted_release.gid as release, label.gid as label
from release_label
join admitted_release on admitted_release.id = release_label.release
join label on label.id = release_label.label
where label.id not in (select id from no_label);

create unlogged table catalogue.label as
select gid as mbid, name
from label
where gid in (select label from catalogue.release_label);

create unlogged table front_cover as
select distinct cover_art.release
from cover_art_archive.cover_art
join cover_art_archive.cover_art_type using (id)
join cover_art_archive.art_type on art_type.id = cover_art_type.type_id
where art_type.name = 'Front';

-- The release that MusicBrainz users chose, or else the earliest one.
create unlogged table release_group_cover as
select distinct on (admitted_release.release_group)
  admitted_release.release_group,
  admitted_release.gid as release
from admitted_release
join front_cover on front_cover.release = admitted_release.id
left join cover_art_archive.release_group_cover_art chosen on chosen.release = admitted_release.id
order by admitted_release.release_group, chosen.release is null, year, month, day, admitted_release.gid;

create unlogged table type_of_release_group as
select release_group.id as release_group, 1 as level, 0 as child_order, type.name
from release_group
join release_group_primary_type type on type.id = release_group.type
union all
select release_group, 2, child_order, name
from release_group_secondary_type_join
join release_group_secondary_type type on type.id = secondary_type;

-- The primary type comes first, such as "Album". Then the secondary ones, such as "Live".
create unlogged table release_group_types as
select release_group, array_agg(name order by level, child_order, name) as types
from type_of_release_group
where release_group in (select id from admitted_release_group)
group by release_group;

create unlogged table catalogue.release_group as
select
  release_group.gid as mbid,
  release_group.name as title,
  artist_credit.name as artist_credit,
  first_release_date_year as first_release_year,
  first_release_date_month as first_release_month,
  first_release_date_day as first_release_day,
  coalesce(types, '{}') as types,
  release_group_cover.release as cover_release
from release_group
join admitted_release_group using (id)
join artist_credit on artist_credit.id = release_group.artist_credit
left join release_group_meta on release_group_meta.id = release_group.id
left join release_group_types on release_group_types.release_group = release_group.id
left join release_group_cover on release_group_cover.release_group = release_group.id;
