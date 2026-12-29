-- Picks the catalogue from the raw tables: docs/adr/0014-admit-whole-artists-by-tag-share.md
-- Not the full rule yet: rival tags, merged spellings, exceptions and compilations are #146.
-- The tables in the schema `catalogue` become the catalogue files.
analyze;

create unlogged table core_tag as
select id from tag where name in ('synthwave', 'dark synth', 'retrowave', 'outrun');

-- A tag counts from 1 vote.
create unlogged table core_tagged_release_group as
select distinct release_group as id
from release_group_tag
where tag in (select id from core_tag) and count >= 1;

create unlogged table core_tagged_artist as
select distinct artist as id
from artist_tag
where tag in (select id from core_tag) and count >= 1;

-- Distinct, because a credit can name an artist twice.
create unlogged table artist_release_group as
select distinct credited.artist, release_group.id as release_group
from release_group
join artist_credit_name credited using (artist_credit);

analyze;

-- At least 10% of their release groups carry a core tag, or the artist carries one.
-- An artist without release groups has no row to start from, so they stay out.
create unlogged table admitted_artist as
select artist as id
from artist_release_group
left join core_tagged_release_group tagged on tagged.id = release_group
group by artist
having count(tagged.id) * 10 >= count(*) or artist in (select id from core_tagged_artist);

create unlogged table admitted_release_group as
select distinct release_group as id
from artist_release_group
where artist in (select id from admitted_artist);

create schema catalogue;

create unlogged table catalogue.artist as
select artist.gid as mbid, artist.name, artist_type.name as type
from artist
join admitted_artist using (id)
left join artist_type on artist_type.id = artist.type;

create unlogged table catalogue.release_group as
select release_group.gid as mbid, release_group.name as title, artist_credit.name as artist_credit
from release_group
join admitted_release_group using (id)
join artist_credit on artist_credit.id = release_group.artist_credit;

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
