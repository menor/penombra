---
status: accepted
date: 2026-12-28
---

# Admit whole artists by tag share, with a short list of exceptions

The catalogue covers synthwave and its close relatives: dark synth, retrowave and outrun. It admits artists, not single release groups, and an admitted artist brings all their release groups. We chose this because MusicBrainz tags are sparse. Only 11,618 of the 31,702 release groups by admitted artists carry a core tag, and 15,293 of the other 20,084 have no tag at all. Only 492 carry a rival tag (below). The cost: some off-genre music gets in, and a rule on tags makes mistakes that a list of exceptions has to fix.

This narrows the scope. Darkwave and coldwave were core tags until now. They let in goth and post-punk bands that don't belong next to synthwave. Decided in [#129](https://github.com/menor/penombra/issues/129), with counts from [#126](https://github.com/menor/penombra/issues/126).

## The rule

An artist is in when both are true:

1. At least 10% of their release groups carry a core tag, or the artist carries one.
2. The number of their release groups with a core tag is at least the number with any single rival tag. The rival tags are darkwave, coldwave, chillwave, vaporwave and synth-pop.

A tag counts from 1 vote. Spellings are merged by ignoring case, spaces and hyphens, so "darksynth" counts as "dark synth" and "dark wave" as "darkwave".

Then:

- **Exceptions win over the rule.** A file in the repo lists artists by name, MusicBrainz ID and "in" or "out". It starts with 62 artists: 48 in and 14 out. Nobody has to maintain it: a missing entry means 1 artist too many or too few.
- **Shared release groups** are in when at least 1 credited artist is in. The other credited artists show as text, without a page.
- **Various-artists compilations** are in when they carry a core tag. The rule can't judge them, because they have no single artist.
- **Any other tagged release group is out**, such as a pop star's 1 synthwave single.
- **Artists with no release groups** are out, because there is nothing to show.

## What it gives

Dump of 26 December 2026, exceptions applied: about 4,290 artists and 32,192 release groups. Of those, 490 are various-artists compilations. The rule leaves out 2,941 other tagged release groups.

We tested rules on artists judged by hand as wanted or unwanted. We chose the rule on 253 of them, then checked it once on the other 109.

| Rule | Wanted kept | Unwanted let in |
|---|---|---|
| 1 tagged release group is enough | 89% | 95% |
| 25% of release groups tagged | 69% | 15% |
| **The chosen rule** | **79%** | **10%** |
| The chosen rule, on the other 109 | 85% | 17% |

The unwanted artists were picked because most of them carry the tags. So 10% and 17% are not error rates for the whole catalogue.

## Considered options

- **Tagged release groups only.** Rejected: 11,618 release groups, with gaps on nearly every artist page.
- **A minimum of 2 votes.** Rejected: it kept 36% of the wanted artists.
- **More core tags**, such as chillsynth, dreamwave, horror synth and cyberpunk. Rejected: they kept about 1 point more of the wanted artists and let in 2 points more of the unwanted ones.
- **ListenBrainz similar artists and Discogs styles.** Deferred to [#136](https://github.com/menor/penombra/issues/136). Together with the rule they kept 90% of the wanted artists in the last check, against 85%. They let in 19% of the unwanted ones, against 17%. They also add 2 sources to each import, and we found no licence for the ListenBrainz similarity data.
- **Bandcamp tags.** Rejected: Bandcamp's [Acceptable Use policy](https://get.bandcamp.help/hc/en-us/articles/23005947027991-Bandcamp-s-Acceptable-Use-and-Moderation-policy) bans scraping and data mining. Links to Bandcamp stay, because they come from MusicBrainz.

## Consequences

- This refines ADR 0002, which cut the dumps down to "items with a core tag". The import now needs all release groups of an admitted artist, tagged or not.
- 1 new vote can move a small artist in or out between two dumps. The refresh decision ([#133](https://github.com/menor/penombra/issues/133)) has to say what happens to a listed release group that leaves the catalogue.
- A filter by tag hides the untagged release groups, about 62% of the catalogue. Phase 3 has to show that.
- Revisit when the admin page (#136) exists, when the exceptions pass 200 artists, or if a refresh changes the number of artists by more than 10%.
