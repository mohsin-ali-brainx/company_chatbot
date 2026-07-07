/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_SOCKET_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Injected by the NestJS /embed/:key HTML shell before the widget bundle loads.
interface WidgetBootConfig {
  embedKey: string;
  botName: string;
  welcomeMessage: string;
  primaryColor: string;
  theme: 'light' | 'dark';
  avatarUrl: string;
  fontFamily: 'system' | 'inter' | 'roboto' | 'georgia';
  fontSize: 'sm' | 'md' | 'lg';
  borderRadius: 'rounded' | 'square';
  hideHeader: boolean;
  voiceEnabled: boolean;
}

interface Window {
  __WIDGET_CONFIG__?: WidgetBootConfig;
}