/** Set by the Dockerfile. `pnpm dev` and `pnpm build` leave them out. */
interface ImportMetaEnv {
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_RELEASE?: string;
}
