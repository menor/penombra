import type { CatalogueSummary } from '../src/catalogue-summary.ts';

/** The tag of the GitHub Release that holds a catalogue. */
export const githubReleaseTag = ({ dumpDate }: CatalogueSummary, identity: string) =>
  `catalogue-${dumpDate}-${identity.slice(0, 12)}`;
