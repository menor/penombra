import { createFileRoute, redirect } from '@tanstack/react-router';

// "Everyday Is Kill", in both the fixture and the real catalogue. Phase 3 replaces this redirect with the catalogue.
const HOME_MBID = '0713c531-8d14-4fd2-98ec-39da40c7190c';

export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({
      to: '/release-groups/$mbid',
      params: { mbid: HOME_MBID },
      replace: true,
    });
  },
});
