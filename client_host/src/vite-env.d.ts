/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_SERVER_URL?: string;
    readonly VITE_PUBLIC_URL?: string;
    readonly VITE_SDK_DEBUG?: string;
    readonly VITE_GAME_LOAD_TIMEOUT_MS?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
