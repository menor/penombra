-- Picks the catalogue from the raw tables: docs/adr/0014-admit-whole-artists-by-tag-share.md
-- The table `artist_exception` holds the exceptions: exceptions.ts
-- The tables in the schema `catalogue` become the catalogue files.
analyze;

-- The tags that the rule reads. Spellings that differ in case, spaces or hyphens are 1 tag.
create unlogged table rule_tag as
select tag.id, rule.spelling, rule.kind
from tag
join (
  values
    ('synthwave', 'core'),
    ('darksynth', 'core'),
    ('retrowave', 'core'),
    ('outrun', 'core'),
    ('darkwave', 'rival'),
    ('coldwave', 'rival'),
    ('chillwave', 'rival'),
    ('vaporwave', 'rival'),
    ('synthpop', 'rival')
) as rule (spelling, kind) on rule.spelling = regexp_replace(lower(tag.name), '[\s-]', '', 'g');

-- A tag counts from 1 vote. Distinct, because an item can carry 2 spellings.
create unlogged table core_tagged_release_group as
select distinct release_group as id
from release_group_tag
join rule_tag on rule_tag.id = tag
where kind = 'core' and count >= 1;

create unlogged table rival_tagged_release_group as
select distinct release_group as id, spelling
from release_group_tag
join rule_tag on rule_tag.id = tag
where kind = 'rival' and count >= 1;

create unlogged table core_tagged_artist as
select distinct artist as id
from artist_tag
join rule_tag on rule_tag.id = tag
where kind = 'core' and count >= 1;

-- MusicBrainz credits compilations to this 1 artist. The rule can't judge them as a whole.
create unlogged table various_artists as
select id from artist where gid = '89ad4ac3-39f7-470e-963a-56509c546377';

-- Distinct, because a credit can name an artist twice.
create unlogged table artist_release_group as
select distinct credited.artist, release_group.id as release_group
from release_group
join artist_credit_name credited using (artist_credit)
where credited.artist not in (select id from various_artists);

analyze;

-- How many release groups of an artist carry their most frequent rival tag.
create unlogged table artist_rival as
select artist, max(release_groups) as release_groups
from (
  select artist, count(*) as release_groups
  from artist_release_group
  join rival_tagged_release_group rival on rival.id = release_group
  group by artist, spelling
) as per_tag
group by artist;

-- An exception wins. Otherwise both must be true:
-- 1. At least 10% of their release groups carry a core tag, or the artist carries one.
-- 2. No single rival tag is on more of their release groups than the core tags are.
-- An artist without release groups has no row to start from, so they stay out.
create unlogged table admitted_artist as
select artist as id
from artist_release_group
left join core_tagged_release_group core on core.id = release_group
left join artist_rival rival using (artist)
left join artist_exception exception using (artist)
group by artist, rival.release_groups, exception.decision
having case exception.decision
  when 'in' then true
  when 'out' then false
  else
    (count(core.id) * 10 >= count(*) or artist in (select id from core_tagged_artist))
    and count(core.id) >= coalesce(rival.release_groups, 0)
end;

-- All release groups of an admitted artist, and the compilations with a core tag.
create unlogged table admitted_release_group as
select release_group as id
from artist_release_group
where artist in (select id from admitted_artist)
union
select release_group.id
from release_group
join artist_credit_name credited using (artist_credit)
where
  credited.artist in (select id from various_artists)
  and release_group.id in (select id from core_tagged_release_group);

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
