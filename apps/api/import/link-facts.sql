-- The home pages of the artists and labels in the catalogue.

create unlogged table catalogue_link as
select 'artist' as kind, artist.gid as item, entity1 as url_id, link
from l_artist_url
join admitted_artist on admitted_artist.id = entity0
join artist on artist.id = entity0
union all
select 'label', label.gid, entity1, link
from l_label_url
join label on label.id = entity0
join catalogue.label in_catalogue on in_catalogue.mbid = label.gid;

-- An ended link points to a page that is gone, or no longer theirs.
-- Its own table, so the patterns below don't run on every URL in MusicBrainz.
create unlogged table current_link as
select kind, item, url
from catalogue_link
join link on link.id = catalogue_link.link
join url on url.id = url_id
where not link.ended;

-- The address says which site it is, and whether it is a home page.
-- So a fan's profile or a single album is left out.
create unlogged table home_page as
select distinct kind, item, site, url
from current_link
join (
  values
    ('bandcamp', '^https?://[^/]+\.bandcamp\.com/(music)?$'),
    ('discogs', '^https?://(www\.)?discogs\.com/artist/'),
    ('spotify', '^https?://open\.spotify\.com/artist/')
) as pattern (site, address) on url ~ address;

create unlogged table catalogue.artist_link as
select item as artist, site, url from home_page where kind = 'artist';

create unlogged table catalogue.label_link as
select item as label, site, url from home_page where kind = 'label' and site = 'bandcamp';
