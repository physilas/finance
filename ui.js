// Presentation only: retain the DOM, batch changes, and yield to native scrolling.
export function bindLiveText(root) {
  const nodes = new Map([...root.querySelectorAll('[data-live]')].map(node => [node.dataset.live, node]));
  return {
    text(key, value, color = null) {
      const node = nodes.get(key);
      if (!node?.isConnected) return;
      const text = String(value);
      if (node.textContent !== text) node.textContent = text;
      if (color !== null) {
        const target = node.closest('.metric') || node;
        target.classList.toggle('negative', color === 'negative');
        target.classList.toggle('positive', color === 'positive');
      }
    },
  };
}

export function createLiveRenderer(refresh) {
  let frame = 0, timer = 0, scrollingUntil = 0, dragging = false, urgent = false;
  const busy = () => dragging || performance.now() < scrollingUntil;
  function request({ immediate = false } = {}) {
    urgent ||= immediate;
    if (document.hidden || frame) return;
    clearTimeout(timer);
    if (!urgent && performance.now() < scrollingUntil) {
      timer = setTimeout(request, scrollingUntil - performance.now() + 1);
      return;
    }
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!urgent && performance.now() < scrollingUntil) { request(); return; }
      urgent = false;
      refresh({ interacting: busy() });
    });
  }
  document.addEventListener('scroll', event => {
    if (!event.target.matches?.('main, dialog')) return;
    scrollingUntil = performance.now() + 180;
    request();
  }, { capture: true, passive: true });
  document.addEventListener('pointerdown', event => {
    if (event.target.matches('input[type="range"]')) dragging = true;
  }, { capture: true, passive: true });
  const release = () => { dragging = false; request(); };
  document.addEventListener('pointerup', release, { capture: true, passive: true });
  document.addEventListener('pointercancel', release, { capture: true, passive: true });
  window.addEventListener('blur', release);
  return { request, busy };
}
