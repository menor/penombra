-- Where the artists of the catalogue are based, and who they are connected to.

-- MusicBrainz's "part of" between areas: entity0 is the larger one.
create unlogged table area_parent as
select entity1 as area, entity0 as parent
from l_area_area
join link on link.id = l_area_area.link
join link_type on link_type.id = link.link_type
where link_type.gid = 'de7cc874-8b1b-3a05-8272-f3834c968fb7' and not link.ended;

-- Walks up from the area of an artist and stops at the first one with a country code.
create unlogged table area_country as
with recursive larger_area (area, reached, steps) as (
  select distinct area, area, 0 from artist join admitted_artist using (id) where area is not null
  union
  select larger_area.area, parent, steps + 1
  from larger_area
  join area_parent on area_parent.area = reached
  -- The limit ends a circle of areas.
  where steps < 10 and reached not in (select area from iso_3166_1)
)
select distinct on (larger_area.area) larger_area.area, code
from larger_area
join iso_3166_1 on iso_3166_1.area = reached
order by larger_area.area, steps, code;

create unlogged table catalogue.artist as
select artist.gid as mbid, artist.name, artist_type.name as type, code as country
from artist
join admitted_artist using (id)
left join artist_type on artist_type.id = artist.type
left join area_country using (area);

create unlogged table band_member as
select distinct entity1 as band, entity0 as member
from l_artist_artist
join link on link.id = l_artist_artist.link
join link_type on link_type.id = link.link_type
where link_type.gid = '5be4c609-9afa-4ea0-910b-12ffb71e3821';

-- MusicBrainz's "is person": the person behind a stage name.
create unlogged table person_alias as
select distinct entity0 as person, entity1 as alias
from l_artist_artist
join link on link.id = l_artist_artist.link
join link_type on link_type.id = link.link_type
where link_type.gid = 'dd9886f2-1dfe-4270-97db-283f6839a666';

-- MusicBrainz calls some solo artists a group. The person behind the name shows it.
create unlogged table solo_artist as
select artist.id
from artist
join admitted_artist using (id)
left join artist_type on artist_type.id = artist.type
where
  artist_type.name is null
  or artist_type.name not in ('Group', 'Orchestra', 'Choir')
  or artist.id in (select alias from person_alias);

-- Every artist that is the same person as a solo artist: the artist, the person and their aliases.
create unlogged table same_person as
with artist_or_person as (
  select id as artist, id as same_artist from solo_artist
  union
  select alias, person from person_alias where alias in (select id from solo_artist)
)
select artist, same_artist from artist_or_person
union
select artist, alias from artist_or_person join person_alias on person = same_artist;

-- The person behind a stage name is left out, because that is their legal name.
create unlogged table other_project as
select artist, project
from (
  select artist, same_artist as project from same_person
  union
  select artist, band from same_person join band_member on member = same_artist
) as project_or_person
where project <> artist and (project, artist) not in (select person, alias from person_alias);

-- An artist outside the catalogue keeps their name, without a link.
create unlogged table catalogue.artist_connection as
select
  artist.gid as artist,
  row_number() over (partition by artist.id order by kind, connected.name, connected.gid) - 1 as position,
  kind,
  case when admitted_artist.id is not null then connected.gid end as connected_artist,
  connected.name
from (
  select band as artist, 'member' as kind, member as connected from band_member
  union all
  select artist, 'project', project from other_project
) as connection
join artist on artist.id = connection.artist
join artist connected on connected.id = connection.connected
left join admitted_artist on admitted_artist.id = connected.id
where artist.id in (select id from admitted_artist);
