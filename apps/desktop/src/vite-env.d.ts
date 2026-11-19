/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API (`/api/v1`). Sem valor: a API local (desenvolvimento). */
  readonly VITE_API_URL?: string;
  /** Site (ligações "abrir no site"). */
  readonly VITE_WEB_URL?: string;
  /** Autenticação: endereço e chave publicável do Supabase (vazios = login indisponível). */
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string;
  /** `production` desliga o aviso DEMO. */
  readonly VITE_APP_ENV?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
