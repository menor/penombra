import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { api } from '../api/client.ts';

export const Route = createFileRoute('/release-groups/$mbid')({
  component: ReleaseGroupPage,
});

/** Returns null when no release group has this MusicBrainz ID, or when the ID is malformed. */
async function fetchReleaseGroup(mbid: string) {
  const { data, response } = await api.GET('/api/release-groups/{mbid}', {
    params: { path: { mbid } },
  });
  if (data) return data;
  if (response.status === 404 || response.status === 400) return null;
  throw new Error(`The API answered ${response.status}`);
}

function ReleaseGroupPage() {
  const { mbid } = Route.useParams();
  const { data: releaseGroup, status } = useQuery({
    queryKey: ['release-group', mbid],
    queryFn: () => fetchReleaseGroup(mbid),
  });

  if (status === 'pending') return <p role="status">Loading…</p>;
  if (status === 'error') return <p role="alert">Could not load this release group.</p>;
  if (!releaseGroup) return <p>No release group has this MusicBrainz ID.</p>;

  return (
    <article>
      <h1 className="text-4xl font-bold break-words">{releaseGroup.title}</h1>
      <dl className="mt-6 grid gap-4">
        <div>
          <dt className="text-sm text-zinc-400">Year</dt>
          <dd>{releaseGroup.firstReleaseYear ?? 'Unknown'}</dd>
        </div>
        <div>
          <dt className="text-sm text-zinc-400">MusicBrainz ID</dt>
          <dd className="font-mono text-sm break-all">{releaseGroup.mbid}</dd>
        </div>
      </dl>
    </article>
  );
}
