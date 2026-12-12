const EVENT_NAME = 'embedded-proof-evidence';

export function signalProof(type, detail = {}) {
  if (window.parent === window) return;
  const detailAtOrigin = { ...detail, childNow: performance.timeOrigin + performance.now(), type, frame: window };
  window.parent.document.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: detailAtOrigin }));
}

export function watchProof(listener) {
  function relay(event) {
    listener(event.detail);
  }
  document.addEventListener(EVENT_NAME, relay);
  return () => document.removeEventListener(EVENT_NAME, relay);
}

function resourceSnapshot(entry) {
  return {
    name: entry.name,
    initiator: entry.initiatorType,
    start: entry.startTime,
    end: entry.responseEnd,
    transfer: entry.transferSize,
    encoded: entry.encodedBodySize,
    decoded: entry.decodedBodySize,
    status: entry.responseStatus
  };
}

export function observeResources() {
  if (!PerformanceObserver.supportedEntryTypes.includes('resource')) return null;
  const observer = new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (!entry.name.startsWith(location.origin + '/')) continue;
      signalProof('resource', { resource: resourceSnapshot(entry) });
    }
  });
  observer.observe({ type: 'resource', buffered: true });
  return observer;
}

export function observeViewport() {
  const label = document.getElementById('paper-body');
  let active = false;
  function positionChanged() {
    if (active) return;
    active = true;
    requestAnimationFrame(() => {
      active = false;
      const sections = [...label.querySelectorAll('[data-section]')];
      const y = window.scrollY;
      const current = sections.find(section => section.getBoundingClientRect().bottom > 140);
      signalProof('position', { y, section: current?.id ?? '', hash: location.hash.slice(1) });
    });
  }
  window.addEventListener('scroll', positionChanged, { passive: true });
  window.addEventListener('resize', positionChanged, { passive: true });
  window.addEventListener('hashchange', positionChanged);
  return positionChanged;
}

export function waitForVisibleParagraph() {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const paragraph = document.querySelector('#opening p');
    if (!paragraph) return;
    const range = document.createRange();
    range.selectNodeContents(paragraph);
    const bounds = range.getBoundingClientRect();
    const firstVisible = bounds.width > 0 && bounds.top < innerHeight && bounds.bottom > 0;
    signalProof('painted', {
      section: 'opening',
      top: Math.round(bounds.top),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      visible: firstVisible
    });
  }));
}
