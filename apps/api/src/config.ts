import { z } from 'zod';

const Environment = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  PORT: z.coerce.number().int().min(1).max(65535),
});

export type Config = { databaseUrl: string; port: number };

/** Throws an error that names each missing or invalid setting. */
export function parseConfig(environment: NodeJS.ProcessEnv): Config {
  const result = Environment.safeParse(environment);
  if (!result.success) throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  return { databaseUrl: result.data.DATABASE_URL, port: result.data.PORT };
}
