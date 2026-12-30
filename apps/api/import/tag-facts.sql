-- The tags of the catalogue, with their spellings merged by `tag_key`: pick-catalogue.sql

-- Every tag with 1 vote or more on an artist or a release group of the catalogue.
create unlogged table counted_tag as
select 'artist' as kind, artist.gid as item, tag.name as spelling, tag_key(tag.name) as key, count as votes
from artist_tag
join admitted_artist on admitted_artist.id = artist_tag.artist
join artist on artist.id = artist_tag.artist
join tag on tag.id = artist_tag.tag
where count >= 1
union all
select 'release_group', release_group.gid, tag.name, tag_key(tag.name), count
from release_group_tag
join admitted_release_group on admitted_release_group.id = release_group_tag.release_group
join release_group on release_group.id = release_group_tag.release_group
join tag on tag.id = release_group_tag.tag
where count >= 1;

-- The core tags have the name in GLOSSARY.md. Any other tag has the spelling on most items.
create unlogged table tag_name as
select distinct on (key) key, coalesce(core.name, spelling) as name
from counted_tag
left join (
  values ('synthwave', 'synthwave'), ('darksynth', 'dark synth'), ('retrowave', 'retrowave'), ('outrun', 'outrun')
) as core (key, name) using (key)
group by key, core.name, spelling
order by key, count(*) desc, spelling;

create unlogged table catalogue.tag as
select name from tag_name;

-- The highest count, because 1 person may have voted for 2 spellings.
create unlogged table catalogue.artist_tag as
select item as artist, name as tag, max(votes) as votes
from counted_tag
join tag_name using (key)
where kind = 'artist'
group by item, name;

create unlogged table catalogue.release_group_tag as
select item as release_group, name as tag, max(votes) as votes
from counted_tag
join tag_name using (key)
where kind = 'release_group'
group by item, name;
