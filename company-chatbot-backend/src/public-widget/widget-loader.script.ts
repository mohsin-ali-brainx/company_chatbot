// Ported verbatim from src/app/widget.js/route.ts. Builds the vanilla-JS loader
// a customer pastes on their site: it injects a launcher button + an iframe
// pointing back to /embed/<key> on our origin, and fetches live appearance config.
export function buildLoaderScript(origin: string): string {
  return `(function () {
  var ORIGIN = ${JSON.stringify(origin)};
  var current = document.currentScript || (function () {
    var s = document.getElementsByTagName('script');
    return s[s.length - 1];
  })();
  var embedKey = current && current.getAttribute('data-embed-key');
  if (!embedKey) { console.error('[chat-widget] missing data-embed-key attribute'); return; }
  var fallbackColor = (current && current.getAttribute('data-color')) || '#FF6A00';

  var NS = 'cw-launcher-' + embedKey;
  if (document.getElementById(NS)) return;

  function render(cfg) {
    var color = (cfg && cfg.primaryColor) || fallbackColor;
    var side = (cfg && cfg.position) === 'bottom-left' ? 'left' : 'right';
    var square = cfg && cfg.borderRadius === 'square';
    var launcherRadius = square ? '10px' : '9999px';
    var panelRadius = square ? '4px' : '16px';
    var panelWidth = (cfg && cfg.panelWidth) || 380;
    var panelHeight = (cfg && cfg.panelHeight) || 560;
    var useLogo = cfg && cfg.launcherIcon === 'logo' && cfg.avatarUrl;

    var btn = document.createElement('button');
    btn.id = NS;
    btn.type = 'button';
    btn.setAttribute('aria-label', 'Open chat');
    btn.style.cssText = [
      'position:fixed','bottom:20px',side + ':20px','width:56px','height:56px',
      'border-radius:' + launcherRadius,'border:none','cursor:pointer','z-index:2147483000',
      'box-shadow:0 6px 20px rgba(0,0,0,0.18)','background:' + color,
      'display:flex','align-items:center','justify-content:center','transition:transform .15s ease',
      'overflow:hidden','padding:0'
    ].join(';');
    btn.innerHTML = useLogo
      ? '<img src="' + cfg.avatarUrl + '" alt="" style="width:100%;height:100%;object-fit:cover;" referrerpolicy="no-referrer" />'
      : '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.9-.9L3 21l1.9-5.6A8.38 8.38 0 0 1 4 11.5 8.5 8.5 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5Z" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

    var frame = document.createElement('iframe');
    frame.title = 'Chat widget';
    // Permissions-Policy delegation for the voice-call feature: without this,
    // getUserMedia() inside the iframe is silently blocked once embedded on a
    // third-party (cross-origin) page. Harmless to set unconditionally when
    // voice is disabled — this only grants permission, it doesn't trigger the
    // mic prompt (only calling getUserMedia does, on the visitor clicking the
    // call button in a voice-enabled widget).
    frame.setAttribute('allow', 'microphone');
    frame.src = ORIGIN + '/embed/' + encodeURIComponent(embedKey);
    frame.style.cssText = [
      'position:fixed','bottom:88px',side + ':20px',
      'width:' + panelWidth + 'px','height:' + panelHeight + 'px',
      'max-width:calc(100vw - 40px)','max-height:calc(100vh - 120px)',
      'border:none','border-radius:' + panelRadius,'overflow:hidden','z-index:2147483000',
      'box-shadow:0 12px 40px rgba(0,0,0,0.22)','background:#fff','display:none'
    ].join(';');

    var open = false;
    function setOpen(next) {
      open = next;
      frame.style.display = open ? 'block' : 'none';
      btn.style.transform = open ? 'scale(0.92)' : 'scale(1)';
    }
    btn.addEventListener('click', function () { setOpen(!open); });

    window.addEventListener('message', function (e) {
      if (e.origin !== ORIGIN) return;
      if (e.data && e.data.type === 'cw:close') setOpen(false);
    });

    document.body.appendChild(frame);
    document.body.appendChild(btn);
  }

  fetch(ORIGIN + '/api/public/widget-config?embedKey=' + encodeURIComponent(embedKey))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) {
      if (cfg && cfg.enabled === false) return;
      render(cfg);
    })
    .catch(function () { render(null); });
})();
`;
}