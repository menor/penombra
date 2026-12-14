import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Catalogue } from '../modules/catalogue/index.ts';

const ReleaseGroup = z
  .object({
    mbid: z.uuid(),
    title: z.string(),
    firstReleaseYear: z.int().nullable(),
  })
  .openapi('ReleaseGroup');

const ErrorBody = z.object({ error: z.string() }).openapi('Error');

const getReleaseGroup = createRoute({
  method: 'get',
  path: '/release-groups/{mbid}',
  request: { params: z.object({ mbid: z.uuid() }) },
  responses: {
    200: {
      description: 'The release group',
      content: { 'application/json': { schema: ReleaseGroup } },
    },
    400: {
      description: 'The MusicBrainz ID is malformed',
      content: { 'application/json': { schema: ErrorBody } },
    },
    404: {
      description: 'No release group has this MusicBrainz ID',
      content: { 'application/json': { schema: ErrorBody } },
    },
  },
});

export function releaseGroupRoutes(catalogue: Catalogue) {
  return new OpenAPIHono().openapi(
    getReleaseGroup,
    async (c) => {
      const releaseGroup = await catalogue.getReleaseGroup(c.req.valid('param').mbid);
      return releaseGroup
        ? c.json(releaseGroup, 200)
        : c.json({ error: 'Release group not found' }, 404);
    },
    (result, c) =>
      result.success ? undefined : c.json({ error: z.prettifyError(result.error) }, 400),
  );
}
