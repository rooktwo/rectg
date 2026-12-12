import { trackCategory } from './metrics.js';
import { directorySchema } from '../utils/directory-schema.js';
import { portrait, telegramLabel } from './identity.js';
import { captureSummary } from './captured-date.js';
import PinyinMatchModule from 'pinyin-match';
import { getSavedIds, readStorage, writeStorage, syncBookmarks } from './shared';

const PinyinMatch = PinyinMatchModule?.default || PinyinMatchModule;
const $ = selector => document.querySelector(selector);
const payload = JSON.parse($('#directory-data').textContent);
const sections = payload.sections;
const allItems = sections.flatMap(section => section.items);
const itemsById = new Map(allItems.map(item => [item.id, item]));
const featured = payload.featuredIds.map(id => itemsById.get(id)).filter(Boolean);
const pageSize = 24;
let visibleCount = pageSize;
let searchTimer;
let composing = false;
let state = readLocation();
const narrow = matchMedia('(max-width: 599px)');
let listView = readStorage('rectg:view') === 'list';
let compact = readStorage('rectg:mobile-view') === 'compact';
let filteredItems = [];
let matchesById = new Map();
const grid = $('#active-grid');
const search = $('#search-input');
const topics = $('#topics');
const sidebar = $('#sidebar');
const categoryNav = $('#category-nav');

function readLocation() {
  const params = new URLSearchParams(location.search);
  let routeCategory = '';
  try { routeCategory = decodeURIComponent(location.pathname.match(/^\/category\/([^/]+)/)?.[1] || ''); } catch { /* Fall back to the directory. */ }
  const requested = routeCategory || params.get('c') || 'featured';
  return {
    section: ['featured', 'all', 'saved'].includes(requested) || sections.some(section => section.id === requested) ? requested : 'featured',
    q: (params.get('q') || '').trim(),
    type: [...$('#type-select').options].some(option => option.value === params.get('type')) ? params.get('type') : 'all',
    sort: ['members', 'name'].includes(params.get('sort')) ? params.get('sort') : 'default',
  };
}

function updateLocation(replace = false) {
  const url = new URL(location.href);
  const isCategory = sections.some(section => section.id === state.section);
  url.pathname = isCategory ? `/category/${encodeURIComponent(state.section)}/` : '/';
  url.hash = '';
  for (const key of ['c', 'q', 'type', 'sort']) url.searchParams.delete(key);
  if (!isCategory && state.section !== 'featured') url.searchParams.set('c', state.section);
  if (state.q) url.searchParams.set('q', state.q);
  if (state.type !== 'all') url.searchParams.set('type', state.type);
  if (state.sort !== 'default') url.searchParams.set('sort', state.sort);
  if (url.href !== location.href) history[replace ? 'replaceState' : 'pushState']({}, '', url);
}

function highlight(element, value, range) {
  element.textContent = '';
  if (!range) { element.textContent = value; return; }
  const start = Math.max(0, range[0]);
  const end = Math.min(value.length, range[1] + 1);
  const mark = document.createElement('mark');
  mark.textContent = value.slice(start, end);
  element.append(value.slice(0, start), mark, value.slice(end));
}

function matchItem(item, rawQuery) {
  const query = rawQuery.toLowerCase().replace(/^@/, '');
  if (!query) return { score: 0 };
  const find = value => {
    const position = value.toLowerCase().indexOf(query);
    return position >= 0 ? [position, position + query.length - 1] : PinyinMatch.match(value, query) || null;
  };
  const title = find(item.title || '');
  const desc = find(item.desc || '');
  const url = item.url.toLowerCase().includes(query);
  const category = `${item.categoryName} ${item.categoryKeywords}`.toLowerCase().includes(query);
  if (!title && !desc && !url && !category) return null;
  return { title, desc, score: title ? (title[0] === 0 ? 0 : 1) : url ? 2 : category ? 3 : 4 };
}

function numericCount(item) { return Number.parseInt((item.countStr || '').replaceAll(',', ''), 10) || 0; }

function createCard(item) {
  const card = $('#card-template').content.firstElementChild.cloneNode(true);
  const match = matchesById.get(item.id);
  card.dataset.id = item.id;
  card.dataset.type = item.typeName;
  const title = card.querySelector('.card-title');
  title.href = `/p/${encodeURIComponent(item.id)}/`;
  title.title = item.title;
  highlight(title, item.title, match?.title);
  card.querySelector('.username').textContent = telegramLabel(item.url);
  card.querySelector('.card-category').textContent = item.categoryName;
  highlight(card.querySelector('.card-desc'), item.desc || '暂无简介，前往 Telegram 了解更多。', match?.desc);
  const summary = card.querySelector('.freshness');
  summary.id = `info-${item.id}`;
  summary.textContent = captureSummary(item);
  const count = card.querySelector('.resource-count');
  count.setAttribute('aria-describedby', summary.id);
  count.querySelector('span').textContent = item.countStr || '—';
  const copy = card.querySelector('[data-copy-url]');
  copy.dataset.copyUrl = item.url;
  copy.setAttribute('aria-label', `复制 ${item.title} 的链接`);
  const direct = card.querySelector('.card-open');
  direct.href = item.url;
  direct.setAttribute('aria-label', `在 Telegram 打开 ${item.title}`);
  const bookmark = card.querySelector('[data-bookmark]');
  bookmark.dataset.bookmark = item.id;
  const avatar = card.querySelector('.portrait');
  const { style, letter, src } = portrait(item);
  avatar.setAttribute('style', style);
  avatar.textContent = letter;
  if (src) {
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => image.remove();
    image.src = src;
    avatar.append(image);
  }
  return card;
}

function renderCards(appendFrom = 0) {
  const items = filteredItems.slice(appendFrom, visibleCount);
  // Keep matching server-rendered cards and their in-flight avatar requests.
  const reuse = !appendFrom && !state.q && !grid.querySelector('mark')
    && items.every((item, index) => grid.children[index]?.dataset.id === item.id);
  if (reuse) {
    while (grid.childElementCount > items.length) grid.lastElementChild.remove();
  } else {
    const fragment = document.createDocumentFragment();
    items.forEach(item => fragment.append(createCard(item)));
    if (appendFrom) grid.append(fragment); else grid.replaceChildren(fragment);
  }
  syncBookmarks();
  $('#load-more-wrap').hidden = filteredItems.length <= visibleCount;
  $('#page-count').textContent = `已显示 ${Math.min(visibleCount, filteredItems.length)} / ${filteredItems.length} 个资源`;
  $('#load-more').firstChild.textContent = `再显示 ${Math.min(pageSize, Math.max(0, filteredItems.length - visibleCount))} 个 `;
  $('#results-announcement').textContent = `找到 ${filteredItems.length} 个资源，已显示 ${Math.min(visibleCount, filteredItems.length)} 个`;
}

function revealSelectedTopic() {
  const selected = categoryNav.querySelector('.active');
  if (!selected) return;
  const container = topics.open ? topics : sidebar;
  const item = selected.getBoundingClientRect();
  const box = container.getBoundingClientRect();
  const top = topics.open ? topics.querySelector('.section-heading').getBoundingClientRect().bottom : box.top;
  if (item.top < top || item.bottom > box.bottom) {
    container.scrollTop += (item.top + item.bottom - top - box.bottom) / 2;
  }
}

new ResizeObserver(() => {
  if (!narrow.matches && !topics.open) revealSelectedTopic();
}).observe(sidebar);

let lastCategory;
function render() {
  const section = sections.find(section => section.id === state.section);
  const current = state.q ? null : section?.id || (state.section === 'featured' ? 'featured' : null);
  if (current && current !== lastCategory) trackCategory(current);
  lastCategory = current;
  const saved = getSavedIds();
  const source = section?.items || (state.section === 'saved' ? allItems.filter(item => saved.has(item.id)) : state.section === 'all' || state.q ? allItems : featured);
  matchesById = new Map();
  const matching = state.q ? source.filter(item => {
    const match = matchItem(item, state.q);
    if (match) matchesById.set(item.id, match);
    return Boolean(match);
  }) : source;
  filteredItems = matching.filter(item => state.type === 'all' || item.typeName === state.type);
  if (state.sort === 'name') filteredItems.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  else if (state.sort === 'members') filteredItems.sort((a, b) => numericCount(b) - numericCount(a));
  else if (state.q) filteredItems.sort((a, b) => (matchesById.get(a.id)?.score || 0) - (matchesById.get(b.id)?.score || 0) || numericCount(b) - numericCount(a));

  const name = section?.name || ({ featured: '精选资源', all: '全部资源', saved: '我的收藏' })[state.section];
  const searchScope = section?.name || (state.section === 'saved' ? '我的收藏' : '全部收录');
  $('#active-section-title').textContent = state.q ? '搜索结果' : name;
  $('#active-section-meta').textContent = filteredItems.length;
  const seo = section?.seo || payload.home;
  const intro = $('#active-section-desc');
  intro.textContent = state.section === 'saved' ? '收藏仅保存在当前浏览器中' : seo.intro;
  intro.hidden = Boolean(state.q);
  $('.count-hint').hidden = !filteredItems.length;
  $('#browse-all').hidden = state.section !== 'featured' || Boolean(state.q);
  $('#directory-about').hidden = state.section !== 'featured' || Boolean(state.q);
  $('#active-section').dataset.currentId = state.section;
  $('#sort-select').value = state.sort;
  search.placeholder = section ? `在${section.name}中搜索…` : state.section === 'saved' ? '在收藏中搜索…' : '搜索频道、关键词或 @用户名';
  $('#clear-search-btn').hidden = !search.value;
  $('#search-shortcut').hidden = Boolean(search.value);
  document.title = state.q ? '搜索 ' + state.q + ' | RecTG'
    : (section || state.section === 'featured') ? seo.title : name + ' | RecTG';
  const canonical = document.querySelector('link[rel="canonical"]');
  const url = section ? '/category/' + encodeURIComponent(section.id) + '/' : '/';
  if (canonical && new URL(canonical.href).pathname !== url) {
    const site = new URL(canonical.href).origin;
    canonical.href = site + url;
    document.querySelectorAll('meta[name="description"],meta[property="og:description"],meta[property="twitter:description"]')
      .forEach(tag => { tag.content = seo.description; });
    document.querySelectorAll('meta[property="og:title"],meta[property="twitter:title"]')
      .forEach(tag => { tag.content = seo.title; });
    document.querySelectorAll('meta[property="og:url"],meta[property="twitter:url"]')
      .forEach(tag => { tag.content = canonical.href; });
    const structured = $('script[type="application/ld+json"]');
    if (structured) structured.textContent = JSON.stringify(directorySchema(site, section, seo, section?.items || featured));
  }
  document.querySelectorAll('[data-section]').forEach(link => {
    const selected = link.dataset.section === (state.q && state.section === 'featured' ? 'all' : state.section);
    link.classList.toggle('active', selected);
    if (selected) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
  });
  if (!narrow.matches) revealSelectedTopic();
  const typeSelect = $('#type-select');
  typeSelect.value = state.type;
  for (const option of typeSelect.options) {
    if (option.value !== 'all') option.textContent = `${option.value}（${matching.filter(item => item.typeName === option.value).length}）`;
  }
  const filters = [];
  if (state.q) filters.push(`在「${searchScope}」中搜索“${state.q}”`);
  if (state.type !== 'all') filters.push(`仅${state.type}`);
  $('#result-status').hidden = filters.length === 0;
  $('#result-status-text').textContent = filters.join(' · ');
  $('#search-all-btn').hidden = !state.q || (!section && state.section !== 'saved');
  $('#empty-state').hidden = filteredItems.length > 0;
  const noSaved = state.section === 'saved' && !source.length;
  $('#empty-state h2').textContent = noSaved ? '还没有收藏' : '没有找到相关资源';
  $('#empty-state p').textContent = noSaved ? '点击频道旁的书签，即可在这里找到它。' : state.q ? '试试更短的关键词、拼音或 t.me 用户名。' : '这个分类暂无该类型的资源，试试其他筛选。';
  $('#empty-reset').textContent = noSaved ? '去发现频道' : '清除筛选';
  // Preserve all server-rendered detail links on each unfiltered category page.
  if (section && !state.q && state.type === 'all') visibleCount = Math.max(pageSize, filteredItems.length);
  renderCards();
}

function syncView() {
  const useList = narrow.matches ? compact : listView;
  const label = useList ? '切换到卡片' : narrow.matches ? '切换到紧凑列表' : '切换到列表';
  grid.classList.toggle('list-view', useList);
  const toggle = $('#change-view');
  toggle.title = label;
  toggle.setAttribute('aria-label', label);
  toggle.classList.toggle('show-grid', useList);
}

narrow.addEventListener('change', () => {
  if (topics.open) topics.close();
  syncView();
});
$('#change-view').addEventListener('click', () => {
  if (narrow.matches) {
    compact = !compact;
    writeStorage('rectg:mobile-view', compact ? 'compact' : 'standard');
  } else {
    listView = !listView;
    writeStorage('rectg:view', listView ? 'list' : 'grid');
  }
  syncView();
});

function changeState(next, { replace = false, scroll = false, syncInput = true } = {}) {
  clearTimeout(searchTimer);
  state = { ...state, ...next };
  if (syncInput && search.value !== state.q) search.value = state.q;
  visibleCount = pageSize;
  updateLocation(replace);
  render();
  if (scroll) window.scrollTo({ top: 0, behavior: 'instant' });
}

// Move the same links into the mobile drawer, keeping selection and counts in sync.
$('#menu-btn').addEventListener('click', () => {
  topics.append(categoryNav);
  topics.showModal();
  $('#menu-btn').setAttribute('aria-expanded', 'true');
  revealSelectedTopic();
});
$('#close-topics').addEventListener('click', () => topics.close());
topics.addEventListener('close', () => {
  sidebar.append(categoryNav);
  $('#menu-btn').setAttribute('aria-expanded', 'false');
  if (!narrow.matches) revealSelectedTopic();
});
topics.addEventListener('click', event => {
  if (event.target !== topics) return;
  const box = topics.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) topics.close();
});

function closeCounts() {
  grid.querySelectorAll('.resource-count[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
}

function commitSearch() {
  if (composing) return;
  const hadQuery = Boolean(state.q);
  changeState({ q: search.value.trim() }, { replace: hadQuery, syncInput: false });
}
search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  $('#clear-search-btn').hidden = !search.value;
  $('#search-shortcut').hidden = Boolean(search.value);
  if (!composing) searchTimer = setTimeout(commitSearch, 150);
});
search.addEventListener('compositionstart', () => { composing = true; clearTimeout(searchTimer); });
search.addEventListener('compositionend', () => { composing = false; clearTimeout(searchTimer); searchTimer = setTimeout(commitSearch, 150); });
$('.search-box').addEventListener('submit', event => { event.preventDefault(); clearTimeout(searchTimer); commitSearch(); });
$('#clear-search-btn').addEventListener('click', () => { changeState({ q: '' }); search.focus(); });
$('#result-clear-btn').addEventListener('click', () => { changeState({ q: '', type: 'all', sort: 'default' }); search.focus(); });
$('#search-all-btn').addEventListener('click', () => changeState({ section: 'all' }));
$('#empty-reset').addEventListener('click', () => {
  const goDiscover = state.section === 'saved' && !getSavedIds().size;
  changeState({ section: goDiscover ? 'featured' : state.section, q: '', type: 'all', sort: 'default' }, { scroll: goDiscover });
  search.focus({ preventScroll: goDiscover });
});
$('#sort-select').addEventListener('change', event => changeState({ sort: event.target.value }, { scroll: true }));
$('#type-select').addEventListener('change', event => changeState({ type: event.target.value }, { scroll: true }));
$('#load-more').addEventListener('click', event => {
  const previousCount = visibleCount;
  visibleCount += pageSize;
  renderCards(previousCount);
  if (event.detail === 0) grid.children[previousCount]?.querySelector('.card-title')?.focus();
});

document.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const count = event.target.closest('.resource-count');
  const showInfo = count?.getAttribute('aria-expanded') === 'false';
  closeCounts();
  if (showInfo) count.setAttribute('aria-expanded', 'true');
  const nav = event.target.closest('[data-section]');
  if (nav && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault();
    if (topics.open) topics.close();
    changeState({ section: nav.dataset.section, q: '', type: 'all', sort: 'default' }, { scroll: true });
  }
  if (event.target.closest('.card-title')) rememberPosition();
});

document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (topics.open) return;
  if (event.key === 'Escape') closeCounts();
  const editable = document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
  if ((event.key === '/' && !editable) || (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey))) {
    event.preventDefault(); search.focus(); search.select(); search.scrollIntoView({ block: 'center' });
  }
  if (event.key === 'Escape' && document.activeElement === search) { changeState({ q: '' }); search.focus(); }
});

document.addEventListener('rectg:saved', event => {
  if (state.section !== 'saved') return;
  const index = [...grid.children].findIndex(card => card.dataset.id === event.detail?.id);
  const focusInGrid = grid.contains(document.activeElement);
  render();
  if (focusInGrid) (grid.children[Math.max(0, Math.min(index, grid.children.length - 1))]?.querySelector('[data-bookmark]') || $('#empty-reset')).focus();
});

function rememberPosition() {
  try {
    sessionStorage.setItem('rectg:directory-return', location.pathname + location.search);
    sessionStorage.setItem('rectg:directory-position', JSON.stringify({ url: location.pathname + location.search, count: visibleCount, y: scrollY }));
  } catch { /* Browsing still works when storage is unavailable. */ }
}
window.addEventListener('pagehide', rememberPosition);
window.addEventListener('pageshow', event => {
  // A detail page can change a bookmark while this page is in the back/forward cache.
  if (event.persisted && state.section === 'saved') render();
});
window.addEventListener('popstate', () => { clearTimeout(searchTimer); state = readLocation(); search.value = state.q; visibleCount = pageSize; render(); });
window.addEventListener('scroll', () => { $('#back-to-top').hidden = scrollY < 700; }, { passive: true });
$('#back-to-top').addEventListener('click', () => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' }));

let restoreY = 0;
try {
  const savedPosition = JSON.parse(sessionStorage.getItem('rectg:directory-position') || 'null');
  const navigationType = performance.getEntriesByType('navigation')[0]?.type;
  const fromDetail = document.referrer && new URL(document.referrer).origin === location.origin && new URL(document.referrer).pathname.startsWith('/p/');
  if (savedPosition?.url === location.pathname + location.search && (fromDetail || navigationType === 'back_forward' || navigationType === 'reload')) {
    visibleCount = Math.max(pageSize, Math.min(allItems.length, Number(savedPosition.count) || pageSize));
    restoreY = Number(savedPosition.y) || 0;
  }
} catch { /* Start at the top if there is no saved position. */ }
search.value = state.q;
syncView();
render();
if (restoreY) requestAnimationFrame(() => window.scrollTo({ top: restoreY, behavior: 'instant' }));
