# The catalogue tables

Drawn by hand from the migration [`0002_create_catalogue.sql`](../apps/api/migrations/0002_create_catalogue.sql). If they differ, the migration is right. Why these facts: [architecture decision record (ADR) 0015](adr/0015-store-only-facts-a-page-uses.md).

```mermaid
erDiagram
  artist ||--o{ artist_connection : "has"
  artist |o--o{ artist_connection : "is the connected artist of"
  artist ||--o{ artist_link : "has"
  artist ||--o{ artist_tag : "carries"
  tag ||--o{ artist_tag : "is on"
  artist |o--o{ release_group_artist : "is credited by"
  release_group ||--o{ release_group_artist : "credits"
  release_group ||--o{ release_group_tag : "carries"
  tag ||--o{ release_group_tag : "is on"
  release_group ||--o{ release : "has editions"
  release |o--o{ release_group : "is the cover of"
  release ||--o{ release_label : "came out on"
  label ||--o{ release_label : "published"
  label ||--o{ label_link : "has"

  artist {
    uuid mbid PK
    text name
    text type "null: unknown"
    text country "null: unknown"
  }
  artist_connection {
    uuid artist PK, FK
    integer position PK
    text kind "member or project"
    uuid connected_artist FK "null: outside the catalogue"
    text name
  }
  artist_link {
    uuid artist PK, FK
    text site "bandcamp, discogs or spotify"
    text url PK
  }
  tag {
    text name PK
  }
  artist_tag {
    uuid artist PK, FK
    text tag PK, FK
    integer votes
  }
  release_group {
    uuid mbid PK
    text title
    text artist_credit
    integer first_release_year "null: unknown"
    integer first_release_month "null: unknown"
    integer first_release_day "null: unknown"
    text_array types
    uuid cover_release FK "null: no cover"
  }
  release_group_artist {
    uuid release_group PK, FK
    integer position PK
    uuid artist FK "null: outside the catalogue"
    text name
  }
  release_group_tag {
    uuid release_group PK, FK
    text tag PK, FK
    integer votes
  }
  release {
    uuid mbid PK
    uuid release_group FK
    text title
    integer release_year "null: unknown"
    integer release_month "null: unknown"
    integer release_day "null: unknown"
    boolean self_released
    text bandcamp_url "null: none"
  }
  label {
    uuid mbid PK
    text name
  }
  label_link {
    uuid label PK, FK
    text site "bandcamp"
    text url PK
  }
  release_label {
    uuid release PK, FK
    uuid label PK, FK
  }
  redirect {
    text kind PK "artist, release_group or label"
    uuid old_mbid PK
    uuid new_mbid
  }
  loaded_catalogue {
    text identity PK "SHA-256 of the summary"
    text dump_date
  }
```

`mbid` is the MusicBrainz ID. PK is a primary key, FK a foreign key.

## What the lines don't show

- **`redirect` has no foreign key.** `new_mbid` points to an artist, a release group or a label. `kind` says which. A foreign key can name only 1 table.
- **`release_group` and `release` point at each other.** So PostgreSQL checks `cover_release` at the end of the load, not row by row.
- **`loaded_catalogue` is not in the catalogue files.** It records which catalogue the other tables hold, in 1 row.
- **Nothing outside the catalogue points into it.** Each load deletes all rows. A list entry will keep a MusicBrainz ID without a foreign key ([ADR 0018](adr/0018-refresh-by-hand-and-keep-list-entries.md)).
- **Each index belongs to a key.** 7 foreign keys have their own index, because no primary key starts with their column. Search indexes come in Phase 3.
