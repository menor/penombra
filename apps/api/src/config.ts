import { z } from 'zod';

const Environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535),
  WEB_ROOT: z.string().min(1),
  RELEASE: z.string().min(1),
  // Sentry only logs a warning for an address without a key or a project number.
  SENTRY_DSN: z.string().regex(/^https?:\/\/[^@/\s]+@[^/\s]+\/\d+$/),
  TEST_ERROR_SECRET: z.string().min(1),
});

export type Config = {
  databaseUrl: string;
  port: number;
  /** The folder with the built web app. */
  webRoot: string;
  /** The commit hash of the image. */
  release: string;
  /** The address of the Sentry project that receives errors. */
  sentryDsn: string;
  /** Opens the test error route. */
  testErrorSecret: string;
};

/** Throws an error that names each missing or invalid setting. */
export function parseConfig(environment: NodeJS.ProcessEnv): Config {
  const result = Environment.safeParse(environment);
  if (!result.success) throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  const settings = result.data;
  return {
    databaseUrl: settings.DATABASE_URL,
    port: settings.PORT,
    webRoot: settings.WEB_ROOT,
    release: settings.RELEASE,
    sentryDsn: settings.SENTRY_DSN,
    testErrorSecret: settings.TEST_ERROR_SECRET,
  };
}
