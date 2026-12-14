import { createFileRoute, redirect } from '@tanstack/react-router';

// "Everyday Is Kill", from the fixture. Phase 3 replaces this redirect with the catalogue.
const FIRST_RELEASE_GROUP = '0713c531-8d14-4fd2-98ec-39da40c7190c';

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({
      to: '/release-groups/$mbid',
      params: { mbid: FIRST_RELEASE_GROUP },
      replace: true,
    });
  },
});
