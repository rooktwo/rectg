// No visitor ID, search terms, query string, referrer, URL or invitation token.
let remaining = 24;
let stoppedUntil = 0;
const last = new Map();

function emit(action, source, id) {
  if (!import.meta.env.PROD || location.hostname !== 'www.rectg.com' || !id ||
      navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
  const now = Date.now();
  if (now < stoppedUntil || remaining <= 0) return;
  const key = [action, source, id].join(':');
  if (now - (last.get(key) || 0) < 2000) return;
  last.set(key, now);
  remaining--;
  // All links keep their regular href even when the telemetry endpoint is unavailable.
  try {
    fetch('/_rec/event', {
      method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer',
      redirect: 'error', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify([action, source, id]),
    }).then(response => {
      if (!response.ok) stoppedUntil = Date.now() + 60000;
    }).catch(() => { stoppedUntil = Date.now() + 60000; });
  } catch { stoppedUntil = now + 60000; }
}

function directorySource() {
  const url = new URL(location.href);
  if (url.searchParams.get('q')) return 'search';
  if (url.pathname.startsWith('/category/')) return 'category';
  const section = document.querySelector('#active-section')?.dataset.currentId;
  return ['saved', 'all'].includes(section) ? section : 'home';
}

export function trackCopy(button) {
  const card = button.closest('.card[data-id]');
  if (card) emit('copy', directorySource(), card.dataset.id);
  else emit('copy', 'detail', button.closest('.profile')?.dataset.resource);
}

export function trackCategory(id) {
  if (id === 'featured') emit('view', 'home', id);
  else emit('view', 'category', id);
}

export function initMetrics() {
  const detail = document.querySelector('.profile[data-resource]');
  if (detail) emit('view', 'detail', detail.dataset.resource);
  document.addEventListener('click', event => {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    if (link.matches('.official-channel')) {
      emit('open', 'header', 'tgtuijian');
    } else if (link.matches('.card-title, .card-open')) {
      emit(link.matches('.card-open') ? 'open' : 'details', directorySource(), link.closest('.card')?.dataset.id);
    } else if (detail?.contains(link) && link.hostname === 't.me') {
      emit('open', 'detail', detail.dataset.resource);
    } else if (link.matches('.guide-section h3 a, .related-list a, .resource-pagination a') && link.pathname.startsWith('/p/')) {
      emit('details', link.closest('.guide-section') ? 'guide' : 'related', link.pathname.split('/')[2]);
    }
  }, { capture: true, passive: true });
}
