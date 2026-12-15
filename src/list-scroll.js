// Wheel events still arrive at the boundary of a short (non-scrolling) list.
// Treat an inertial trackpad burst as a single pull. Leave native scrolling,
// horizontal swipes and browser zoom alone.
export function onPull(target, scroller, load) {
  let last = -Infinity, requested = -Infinity;
  function wheel(event) {
    if (!event.isTrusted || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        event.deltaY >= 0 || Math.abs(event.deltaX) > -event.deltaY || scroller.scrollTop > 1 ||
        event.target.closest?.('textarea,input,select,[contenteditable=true],.pop_wrap,.user_data,[role=dialog]')) return;
    const now = performance.now(), gap = now - last;
    last = now;
    if (gap < 180 || now - requested < 900) return;
    requested = now;
    load();
  }
  target.addEventListener('wheel', wheel, { passive:true });
  return () => target.removeEventListener('wheel', wheel);
}

// Capture immediately before insertion, not when the request starts. If the
// reader kept scrolling, compensate for the entire height added above them.
export function beforeInsert(scroller, anchor, previousPage) {
  const top = scroller.scrollTop;
  const position = anchor?.getBoundingClientRect();
  return rows => {
    if (!rows.length) return;
    if (position && anchor.isConnected && (top > 1 || previousPage)) {
      // Client rectangles use viewport pixels, but a nested scroller has
      // its own unscaled scroll offsets. The document scrolls in viewport units.
      const zoom = scroller === document.scrollingElement ? 1 : scroller.currentCSSZoom || 1;
      const reveal = top > 1 ? 0 : Math.min(position.height * 2 / zoom, scroller.clientHeight / 3);
      scroller.scrollTop += (anchor.getBoundingClientRect().top - position.top) / zoom - reveal;
    } else if (top <= 1) scroller.scrollTop = 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const row of rows) {
      row.animate([{ transform:'translateY(7px)', opacity:.55 }, { transform:'translateY(0)', opacity:1 }],
        { duration:190, easing:'ease-out' });
    }
  };
}
