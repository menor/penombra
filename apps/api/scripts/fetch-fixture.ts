// Hand-run only: `pnpm --filter @penombra/api fixture:fetch`.
// Looks up 20 real release groups across the 6 core tags and writes the committed fixture.
// Tests and CI read the fixture and never call MusicBrainz.
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { z } from 'zod';

// Picked once from the top of a tag search on 14 December 2026.
// Search order varies between calls for large tags. Fixed IDs keep the fixture stable.
// The picks include 2 release groups with no release date, and titles in Cyrillic and Polish.
const PINNED_IDS = {
  synthwave: [
    '0713c531-8d14-4fd2-98ec-39da40c7190c',
    'd1b1a9b6-a78f-4cce-84fd-ce29106993f9',
    '1883e7da-019a-4003-850b-28aee577b87f',
    '5eccdd2b-bc53-4d75-8a06-7c7c10d2872f',
  ],
  darkwave: [
    '46bf49f8-1e5c-4438-902c-411d6de0255b',
    '9231f3e9-0249-4800-a80e-36f7b0ed478e',
    '4e6c0c0b-b89e-477d-b792-aa988822ed3a',
    'c327bf20-1cbe-4fa5-89d4-36698d42c674',
  ],
  coldwave: [
    '6e6d3ce4-b194-47a6-936b-e31840137828',
    'fdbcbcf8-cc62-4664-b707-4f11bc2997ab',
    'b08c5269-ad97-4bb9-88bd-c73a3b77bd5c',
  ],
  retrowave: [
    '754ccb84-ad0f-43f6-813d-257969e2c5f7',
    '25ff51b8-d00f-4e90-91e4-b1d418cfdad8',
    '63f087e0-796a-47e1-9b5f-55f7f81cf319',
  ],
  outrun: [
    'd83ccae7-bb10-4bdf-9413-c058e427ee2b',
    '27dc7eca-d56e-4c45-8eef-75e1f73311bc',
    '55eeafc4-2400-4818-a40e-091917cb788b',
  ],
  'dark synth': [
    '170c96f8-c746-40da-8401-264a177beae9',
    '07fc0d08-7a05-4bf7-abbf-1007e34e54db',
    '2c7bb2ed-acbb-4dc4-aac8-37a557e5d02c',
  ],
};
const FIXTURE_URL = new URL('../fixtures/release-groups.json', import.meta.url);

// MusicBrainz asks for about 1 request per second. Retries count as requests.
// Each retry doubles the gap: 1.1, 2.2, 4.4, 8.8, 17.6 and 35.2 seconds.
const MIN_GAP_MS = 1100;
const MAX_ATTEMPTS = 6;
// MusicBrainz asks for a contact. The public repo URL is one, with no email.
const USER_AGENT = 'penombra-fixture/0.1 ( https://github.com/menor/penombra )';

const ReleaseGroupResponse = z.object({
  id: z.uuid(),
  title: z.string(),
  // Empty when MusicBrainz has no release date.
  'first-release-date': z.string().regex(/^(\d{4}(-\d{2}){0,2})?$/),
  tags: z.array(z.object({ name: z.string() })),
});

type FixtureRow = { mbid: string; title: string; first_release_year: number | null };

let lastRequestAt = 0;

async function lookUp(mbid: string) {
  const url = new URL(`https://musicbrainz.org/ws/2/release-group/${mbid}`);
  url.search = new URLSearchParams({ inc: 'tags', fmt: 'json' }).toString();

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await sleep(Math.max(0, lastRequestAt + MIN_GAP_MS * 2 ** (attempt - 1) - Date.now()));
    lastRequestAt = Date.now();
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (response.ok) return ReleaseGroupResponse.parse(await response.json());
    // 503 means MusicBrainz is busy or rate limiting: wait longer and retry.
    if (response.status !== 503) throw new Error(`${url}: HTTP ${response.status}`);
    console.error(`${mbid}: HTTP 503, attempt ${attempt} of ${MAX_ATTEMPTS}`);
  }
  throw new Error(`${url}: still busy after ${MAX_ATTEMPTS} attempts`);
}

const rows: FixtureRow[] = [];
for (const [tag, mbids] of Object.entries(PINNED_IDS)) {
  for (const mbid of mbids) {
    const releaseGroup = await lookUp(mbid);
    if (!releaseGroup.tags.some(({ name }) => name === tag)) {
      throw new Error(`${mbid} (${releaseGroup.title}) no longer carries the tag "${tag}"`);
    }
    const date = releaseGroup['first-release-date'];
    rows.push({
      mbid: releaseGroup.id,
      title: releaseGroup.title,
      first_release_year: date ? Number(date.slice(0, 4)) : null,
    });
  }
  console.log(`${tag}: ${mbids.length}`);
}

// Sorted by MusicBrainz ID, so an unchanged source rewrites the same file.
const sorted = rows.toSorted((a, b) => (a.mbid < b.mbid ? -1 : 1));
await writeFile(FIXTURE_URL, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`Wrote ${sorted.length} release groups to ${FIXTURE_URL.pathname}`);
