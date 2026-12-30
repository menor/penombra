-- The old MusicBrainz IDs of merged artists, release groups and labels:
-- docs/adr/0018-refresh-by-hand-and-keep-list-entries.md
-- MusicBrainz points each old ID straight at the last survivor, also after several merges.
create unlogged table catalogue.redirect as
select 'artist' as kind, redirect.gid as old_mbid, artist.gid as new_mbid
from artist_gid_redirect redirect
join artist on artist.id = redirect.new_id
join catalogue.artist in_catalogue on in_catalogue.mbid = artist.gid
union all
select 'release_group', redirect.gid, release_group.gid
from release_group_gid_redirect redirect
join release_group on release_group.id = redirect.new_id
join catalogue.release_group in_catalogue on in_catalogue.mbid = release_group.gid
union all
select 'label', redirect.gid, label.gid
from label_gid_redirect redirect
join label on label.id = redirect.new_id
join catalogue.label in_catalogue on in_catalogue.mbid = label.gid;
