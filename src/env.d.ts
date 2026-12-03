/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Plausible site domain. Leave unset to disable usage statistics entirely. */
  readonly VITE_PLAUSIBLE_DOMAIN?: string;
  /** Self-hosted Plausible origin, e.g. https://stats.example.org. Defaults to https://plausible.io. */
  readonly VITE_PLAUSIBLE_ENDPOINT?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
