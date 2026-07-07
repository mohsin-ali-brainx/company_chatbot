import { createRoot } from 'react-dom/client';
import { WidgetChat } from '@/components/widget/WidgetChat';
import './index.css';

// Entry for the embeddable widget bundle. The NestJS /embed/:key shell renders
// <div id="widget-root"> and sets window.__WIDGET_CONFIG__, then loads this script.
const cfg = window.__WIDGET_CONFIG__;
const root = document.getElementById('widget-root');

if (root && cfg) {
  createRoot(root).render(
    <WidgetChat
      embedKey={cfg.embedKey}
      botName={cfg.botName}
      welcomeMessage={cfg.welcomeMessage}
      primaryColor={cfg.primaryColor}
      theme={cfg.theme}
      avatarUrl={cfg.avatarUrl}
      fontFamily={cfg.fontFamily}
      fontSize={cfg.fontSize}
      borderRadius={cfg.borderRadius}
      hideHeader={cfg.hideHeader}
      voiceEnabled={cfg.voiceEnabled}
    />,
  );
}