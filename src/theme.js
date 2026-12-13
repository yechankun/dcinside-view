// Hold the first render only on supported top-level pages. DC can stream
// its header long before we can safely move it or build the post index.
export function holdFirstPaint() {
  let root, blocker;
  const waiting = new MutationObserver(prepare);
  function prepare() {
    if (!document.documentElement) return;
    if (!root) {
      root = document.documentElement;
      root.setAttribute('data-dcr-boot', '');
      waiting.disconnect();
      waiting.observe(root, { childList: true });
    }
    if (!document.head) return;
    waiting.disconnect();
    // Keep the previous frame during a reload when the parser is still
    // in <head>. For a complete first chunk, site.css covers the gap.
    if (document.body) return;
    blocker = document.createElement('link');
    blocker.rel = 'expect';
    blocker.href = '#dcr-rail';
    blocker.setAttribute('blocking', 'render');
    document.head.append(blocker);
  }
  function release() {
    clearTimeout(timeout);
    waiting.disconnect();
    blocker?.remove();
    root?.removeAttribute('data-dcr-boot');
    window.removeEventListener('pagehide', release);
  }
  // A stalled worker, interrupted navigation or failed page script must
  // never leave the site hidden. Normal loads release synchronously.
  const timeout = setTimeout(release, 2500);
  window.addEventListener('pagehide', release);
  waiting.observe(document, { childList: true });
  prepare();
  return release;
}

// DC adds dark.css with or without an id, sometimes after DOMContentLoaded.
// Suspend its media query without touching the user's cookie or removing the
// link that DC's own theme switch relies on.
function isNightSheet(link) {
  if (!link.matches('link[rel~="stylesheet"]')) return false;
  if (link.id === 'css-darkmode') return true;
  try {
    const url = new URL(link.href);
    return /(^|\.)dcinside\.com$/.test(url.hostname) && url.pathname.endsWith('/dark.css');
  } catch { return false; }
}

export function suspendNightMode() {
  const media = new Map();
  const root = document.documentElement;
  const disabled = 'not all';
  let restoreBest = false;
  const release = link => {
    if (link.media === disabled && media.has(link)) {
      const value = media.get(link);
      if (value === null) link.removeAttribute('media');
      else link.setAttribute('media', value);
    }
    media.delete(link);
  };
  const update = link => {
    if (!link.isConnected || !isNightSheet(link)) return release(link);
    if (link.media === disabled) return;
    media.set(link, link.getAttribute('media'));
    link.media = disabled;
  };
  const best = () => {
    if (!root.classList.contains('rtb-dark')) return;
    restoreBest = true;
    root.classList.remove('rtb-dark');
  };
  const trackLinks = node => {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.localName === 'link') update(node);
    else if (node.localName === 'head') node.querySelectorAll('link').forEach(update);
  };
  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === 'attributes') {
        if (change.target === root) best();
        else if (change.target.localName === 'link') update(change.target);
      } else {
        change.addedNodes.forEach(trackLinks);
        change.removedNodes.forEach(trackLinks);
      }
    }
  });
  // The site only inserts its theme into <head>. Avoid watching class and
  // style churn in comments, videos or ads.
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  const watchHead = () => {
    if (!document.head) return;
    waiting.disconnect();
    observer.observe(document.head, { childList: true, attributes: true, subtree: true,
      attributeFilter: ['href', 'rel', 'id', 'media'] });
    trackLinks(document.head);
  };
  const waiting = new MutationObserver(watchHead);
  waiting.observe(root, { childList: true });
  watchHead();
  best();
  return () => {
    waiting.disconnect();
    observer.disconnect();
    for (const link of media.keys()) release(link);
    if (restoreBest) root.classList.add('rtb-dark');
  };
}
