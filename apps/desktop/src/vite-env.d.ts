/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API (`/api/v1`). Sem valor: a API local (desenvolvimento). */
  readonly VITE_API_URL?: string;
  /** Site (ligações "abrir no site"). */
  readonly VITE_WEB_URL?: string;
  /** `production` desliga o aviso DEMO. */
  readonly VITE_APP_ENV?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
