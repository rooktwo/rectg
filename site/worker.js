import catalog from './public/data.json';

const categories = new Map(catalog.categories.map(c => [c.fullName, c.id]));
const resources = new Map(catalog.types.flatMap(t => t.categories.flatMap(c =>
  c.items.map(item => [item.id, categories.get(c.fullName)]))));
const sections = new Set(categories.values());
const directory = new Set(['home', 'all', 'saved', 'category', 'search']);
const site = 'https://www.rectg.com';
const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const reply = status => new Response(null, { status, headers });
const reportKey = 'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEK7iWk/VbYfHQuPGVctCCxrbn/r2acaWw6+HI8/mmtSTV4RBIh15y6gmQKzGyRd//A2qZD78ls7LYZZHaJl1fOg==';
const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

function dimensions(data) {
  if (!Array.isArray(data) || data.length !== 3 || !data.every(s => typeof s === 'string')) return;
  const [action, source, id] = data;
  if (action === 'view' && source === 'home' && id === 'featured') return [action, source, '', ''];
  if (action === 'view' && source === 'category' && sections.has(id)) return [action, source, '', id];
  if (action === 'open' && source === 'header' && id === 'tgtuijian') return [action, source, id, ''];
  if (!resources.has(id)) return;
  if ((action === 'view' && source === 'detail') ||
      (action === 'details' && (directory.has(source) || ['related', 'guide'].includes(source))) ||
      (['open', 'copy'].includes(action) && (directory.has(source) || source === 'detail'))) {
    return [action, source, id, resources.get(id)];
  }
}

// Only contact the published price sheet, never send visitor data.
// An expired, missing or changed free-use statement must stop both reads and writes.
let checkedUntil = 0;
let allowed = false;
let state = 'unavailable';
async function freeUsage() {
  if (Date.now() < checkedUntil) return allowed;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  let ok = false;
  let reason = 'unavailable';
  try {
    const response = await fetch('https://raw.githubusercontent.com/cloudflare/cloudflare-docs/production/src/content/docs/analytics/analytics-engine/pricing.mdx', {
      headers: { Accept: 'text/plain', 'User-Agent': 'RecTG-pricing-check/1.0' }, signal: controller.signal, redirect: 'manual',
      cf: { cacheTtl: 300 },
    });
    reason = 'status-' + response.status;
    if (response.ok) {
      reason = 'notice-changed';
      const text = await response.text();
      ok = text.includes('Currently, you will not be billed for your use of Workers Analytics Engine.') &&
        text.includes('Workers Free') && text.includes('100,000 included per day') &&
        text.includes('10,000 included per day');
    }
  } catch (error) { reason = error.name === 'AbortError' ? 'timeout' : 'request-failed'; }
  finally { clearTimeout(timer); }
  state = ok ? 'eligible' : reason;
  allowed = ok;
  checkedUntil = Date.now() + (ok ? 600000 : 60000);
  return allowed;
}

async function readEvent(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(256);
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return dimensions(JSON.parse(new TextDecoder().decode(bytes.subarray(0, length))));
    if (length + value.length > bytes.length) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, length);
    length += value.length;
  }
}

async function ingest(request, env) {
  const h = request.headers;
  if (h.get('Origin') !== site || (h.has('Sec-Fetch-Site') && h.get('Sec-Fetch-Site') !== 'same-origin')) return reply(403);
  if (h.get('DNT') === '1' || h.get('Sec-GPC') === '1') return reply(204);
  if (h.get('Content-Type')?.split(';')[0] !== 'application/json') return reply(415);
  const len = Number(h.get('Content-Length'));
  if ((h.has('Content-Length') && (!Number.isInteger(len) || len < 1 || len > 256)) || h.has('Content-Encoding')) return reply(413);
  let data;
  try { data = await readEvent(request); } catch { return reply(400); }
  if (!data) return reply(400);
  if (!(await env.EVENT_LIMIT.limit({ key: 'rectg-v1' })).success) return reply(429);
  if (!await freeUsage()) return reply(503);
  const [action, source, id, category] = data;
  env.CLICKS.writeDataPoint({ indexes: [id || category], blobs: [action, source, id, category], doubles: [1] });
  return reply(204);
}

// The collector signs the exact request on Oracle. Only a bounded aggregate can be read.
async function report(request, env) {
  const stamp = request.headers.get('X-Report-Time') || '';
  const signature = request.headers.get('X-Report-Signature') || '';
  if (!/^\d{10}$/.test(stamp) || Math.abs(Date.now() / 1000 - Number(stamp)) > 60 ||
      !/^[a-zA-Z0-9+/]{86}==$/.test(signature)) return reply(403);
  const key = await crypto.subtle.importKey('spki', bytes(reportKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const probe = request.headers.get('X-Report-Mode') === 'probe';
  const msg = new TextEncoder().encode((probe ? 'rectg-probe-v1:' : 'rectg-report-v1:') + stamp);
  if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), msg)) return reply(403);
  if (!(await env.REPORT_LIMIT.limit({ key: 'summary' })).success) return reply(429);
  if (!await freeUsage()) return Response.json({ paused: state }, { status: 503, headers });
  if (probe) {
    if (env.EVENTS_ENABLED !== '1') return reply(404);
    env.CLICKS.writeDataPoint({ indexes: ['diagnostic'], blobs: ['probe', 'oracle', '', ''], doubles: [1] });
    return reply(204);
  }
  const { data } = await env.REPORTS.query({
    query: `SELECT blob1 AS action, blob2 AS source, blob3 AS resource, blob4 AS category,
                   toDate(timestamp + INTERVAL '7' HOUR) AS day, COUNT(*) AS total
            FROM events.analyticsEngine.rectg_clicks_v1
            WHERE timestamp >= NOW() - INTERVAL '31' DAY
            GROUP BY day, blob1, blob2, blob3, blob4
            ORDER BY day DESC, total DESC LIMIT 10000`,
  });
  return Response.json({ data, truncated: data.length >= 10000 }, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/_rec/')) return env.ASSETS.fetch(request);
    if (url.origin !== site || url.search) return reply(404);
    if (request.method !== 'POST') return reply(405);
    try {
      if (url.pathname === '/_rec/event' && env.EVENTS_ENABLED === '1') return await ingest(request, env);
      if (url.pathname === '/_rec/report') return await report(request, env);
      return reply(404);
    } catch {
      return reply(503);
    }
  },
};
