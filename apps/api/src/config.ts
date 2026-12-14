import { z } from 'zod';

const Environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535),
  WEB_ROOT: z.string().min(1),
});

/** `webRoot` is the folder with the built web app. */
export type Config = { databaseUrl: string; port: number; webRoot: string };

/** Throws an error that names each missing or invalid setting. */
export function parseConfig(environment: NodeJS.ProcessEnv): Config {
  const result = Environment.safeParse(environment);
  if (!result.success) throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  const { DATABASE_URL, PORT, WEB_ROOT } = result.data;
  return { databaseUrl: DATABASE_URL, port: PORT, webRoot: WEB_ROOT };
}
