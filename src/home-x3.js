// Home page (X3 design): masthead, hero search, fanned cards, budget strip and the Baltic map.
import { supabase } from './supabase.js';
import { i18n } from './i18n.js';
import { escapeHtml, safeMediaUrl } from './html.js';
import { NO_IMAGE } from './placeholder.js';
import { formatListingPrice } from './listing-utils.js';
import { showProductModal } from './product-modal.js';
import { BALTIC_VIEWBOX, BALTIC_PATHS, BALTIC_LABELS, BALTIC_CITIES, COUNTRY_CITIES, LABEL_LEFT, countryOfLocation } from './baltic-map-data.js';

const T = (key, fallback) => {
  const value = i18n.t ? i18n.t(key) : key;
  return value && value !== key ? value : fallback;
};
const isLv = () => (i18n.lang || document.documentElement.lang || 'lv') !== 'en';
const CC = { ee: 'EE', lv: 'LV', lt: 'LT' };
const COUNTRY_NAMES = { all: ['Visa Baltija', 'All Baltics'], ee: ['Igaunija', 'Estonia'], lv: ['Latvija', 'Latvia'], lt: ['Lietuva', 'Lithuania'] };
const countryName = (key) => COUNTRY_NAMES[key][isLv() ? 0 : 1];
const cityName = (slug) => T('location_' + slug, slug.charAt(0).toUpperCase() + slug.slice(1));
const ICON = {
  pin: 'M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  phone: 'M8 2h8a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2',
  shirt: 'M8 3l-5 3 2 4 3-1v12h8V9l3 1 2-4-5-3a4 4 0 0 1-8 0z',
  home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6'
};
const svg = (d, size, color, sw = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const priceText = (p) => '€ ' + formatListingPrice(p);

// ---------- masthead ----------
function isoWeek(date) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
}
function renderMasthead() {
  const now = new Date();
  const m = now.getMonth();
  const season = m <= 1 || m === 11 ? ['ZIEMAS NUMURS', 'WINTER ISSUE'] : m <= 4 ? ['PAVASARA NUMURS', 'SPRING ISSUE'] : m <= 7 ? ['VASARAS NUMURS', 'SUMMER ISSUE'] : ['RUDENS NUMURS', 'AUTUMN ISSUE'];
  const lv = isLv();
  const date = now.toLocaleDateString(lv ? 'lv-LV' : 'en-GB', { day: 'numeric', month: 'long' }).toUpperCase();
  const s = document.getElementById('x3Season');
  const n = document.getElementById('x3Issue');
  if (s) s.textContent = season[lv ? 0 : 1];
  if (n) n.textContent = `NR. ${isoWeek(now)} · ${date}`;
}

// ---------- shared filter helpers (drive the existing filters in main.js) ----------
function setField(id, value) {
  const el = document.getElementById(id);
  if (el) el.value = value;
}
function applyAndScroll() {
  document.getElementById('applyFilters')?.click();
  document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
// Applies the filters straight away (no toast, no scrolling) so the grid under the map follows the map.
function applyQuiet() {
  window.dispatchEvent(new CustomEvent('vendly:apply-filters'));
}
function locationValue() {
  const { country, city } = mapState;
  return city ? city : (country === 'all' ? '' : `country:${country}`);
}
function updateChip() {
  const chip = document.getElementById('x3LocChip');
  if (!chip) return;
  const { country, city } = mapState;
  if (!city && country === 'all') { chip.hidden = true; chip.innerHTML = ''; return; }
  const lv = isLv();
  const place = city ? cityName(city) : countryName(country);
  const n = itemsForSelection().length;
  chip.hidden = false;
  chip.innerHTML = `<span class="x3-loc-chip">${svg(ICON.pin, 16, 'currentColor', 2)}<span>${lv ? 'Rāda' : 'Showing'}: <strong>${escapeHtml(place)}</strong> · ${n}</span><button type="button" class="x3-loc-clear" aria-label="${lv ? 'Noņemt vietas filtru' : 'Clear location filter'}">×</button></span>`;
  chip.querySelector('.x3-loc-clear')?.addEventListener('click', () => {
    mapState.country = 'all'; mapState.city = null;
    setField('locationFilter', '');
    applyQuiet();
  });
}
// Keep the map in step with the location select (advanced filters / clear button).
function syncMapFromFilter() {
  const v = document.getElementById('locationFilter')?.value || '';
  let country = 'all'; let city = null;
  if (v.startsWith('country:')) country = v.slice(8);
  else if (v) { const c = countryOfLocation(v); if (c) { country = c; city = v; } }
  if (mapState.country === country && mapState.city === city) { updateChip(); return; }
  mapState.country = country; mapState.city = city;
  renderMap();
}

// ---------- hero search ----------
function initHeroSearch() {
  const form = document.getElementById('x3Search');
  const input = document.getElementById('x3SearchInput');
  if (!form || !input) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    setField('searchInput', input.value.trim());
    applyAndScroll();
  });
}

// ---------- budget strip ----------
function initBudget() {
  const items = document.querySelectorAll('.x3-budget-item');
  items.forEach((btn) => {
    btn.addEventListener('click', () => {
      const active = btn.classList.contains('is-active');
      items.forEach((b) => { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
      if (active) {
        setField('minPrice', '');
        setField('maxPrice', '');
      } else {
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        setField('minPrice', btn.dataset.min || '');
        setField('maxPrice', btn.dataset.max || '');
      }
      applyAndScroll();
    });
  });
}

// ---------- fanned hero cards ----------
const FALLBACK_FAN = [
  { tint: '#fce7f3', fg: '#9d174d', icon: ICON.shirt },
  { tint: '#fef3c7', fg: '#92400e', icon: ICON.home },
  { tint: '#ccfbf1', fg: '#0f766e', icon: ICON.phone }
];
function renderFan(products) {
  const fan = document.getElementById('x3Fan');
  if (!fan) return;
  // Newest listing goes on the front card (slot 3).
  const slots = [2, 1, 0].map((i) => products[i] || null);
  fan.innerHTML = slots.map((p, i) => {
    const fb = FALLBACK_FAN[i];
    const media = p && p.image_url
      ? `<img src="${escapeHtml(safeMediaUrl(p.image_url, NO_IMAGE))}" alt="" loading="eager" decoding="async">`
      : svg(fb.icon, 60, fb.fg, 1.4);
    const label = p ? `<span>${escapeHtml(p.name || '')}</span><span class="x3-fan-price">${priceText(p.price)}</span>` : '<span>&nbsp;</span>';
    const tag = p ? 'button' : 'div';
    const attrs = p ? ` type="button" data-id="${escapeHtml(p.id)}" aria-label="${escapeHtml(p.name || '')}"` : '';
    return `<${tag} class="x3-fan-card x3-fan-card--${i + 1}"${attrs}><div class="x3-fan-media" style="background:${fb.tint}">${media}</div><div class="x3-fan-label">${label}</div></${tag}>`;
  }).join('');
  fan.querySelectorAll('button[data-id]').forEach((btn) => {
    const product = products.find((p) => String(p.id) === btn.dataset.id);
    btn.addEventListener('click', () => product && showProductModal(product));
  });
}

// ---------- Baltic map ----------
const mapState = { country: 'all', city: null, products: [] };

function cityCounts() {
  const counts = {};
  mapState.products.forEach((p) => {
    const slug = String(p.location || '').toLowerCase();
    counts[slug] = (counts[slug] || 0) + 1;
  });
  return counts;
}

function itemsForSelection() {
  const { country, city, products } = mapState;
  if (city) return products.filter((p) => String(p.location || '').toLowerCase() === city);
  if (country === 'all') return products;
  const set = new Set(COUNTRY_CITIES[country] || []);
  return products.filter((p) => set.has(String(p.location || '').toLowerCase()));
}

function renderMap() {
  const root = document.getElementById('x3Map');
  if (!root) return;
  const lv = isLv();
  const counts = cityCounts();
  const { country, city } = mapState;
  const inCountry = (c) => country === 'all' || c.country === country;
  const fill = (k) => (country === 'all' || country === k) ? 'var(--x-land-on)' : 'var(--x-land-off)';
  const place = city ? cityName(city) : countryName(country);
  const items = itemsForSelection().slice(0, 3);
  const total = itemsForSelection().length;

  const tabs = ['all', 'ee', 'lv', 'lt'].map((k) => `<button type="button" class="x3-map-tab${k === country ? ' is-active' : ''}" data-country="${k}" aria-pressed="${k === country}">${countryName(k)}</button>`).join('');
  const labels = Object.entries(BALTIC_LABELS).map(([k, [x, y]]) => `<span class="x3-map-country" style="left:${x}%;top:${y}%">${countryName(k).toUpperCase()}</span>`).join('');
  const pins = BALTIC_CITIES.map((c) => {
    const has = counts[c.slug] > 0;
    const cls = ['x3-pin', inCountry(c) ? 'is-in' : 'is-out', has ? 'has-items' : '', c.slug === city ? 'is-selected' : '', LABEL_LEFT.has(c.slug) ? 'is-left' : ''].filter(Boolean).join(' ');
    const n = counts[c.slug] || 0;
    const aria = `${cityName(c.slug)}: ${n} ${lv ? 'sludinājumi' : 'listings'}`;
    return `<button type="button" class="${cls}" style="left:${c.x}%;top:${c.y}%" data-city="${c.slug}" data-country="${c.country}" aria-label="${escapeHtml(aria)}"><span class="x3-pin-dot"></span><span class="x3-pin-label">${escapeHtml(cityName(c.slug))}${n ? ` · ${n}` : ''}</span></button>`;
  }).join('');
  const list = items.length ? items.map((p) => {
    const cc = CC[countryOfLocation(p.location)] || 'LV';
    return `<button type="button" class="x3-map-item" data-id="${escapeHtml(p.id)}">
      <span class="x3-map-thumb"><img src="${escapeHtml(safeMediaUrl(p.image_url, NO_IMAGE))}" alt="" loading="lazy" decoding="async"></span>
      <span class="x3-map-item-text"><strong>${escapeHtml(p.name || '')}</strong><span><span class="x3-cc x3-cc--${cc.toLowerCase()}">${cc}</span>${escapeHtml(cityName(String(p.location || 'other').toLowerCase()))}</span></span>
      <strong class="x3-map-price">${priceText(p.price)}</strong>
    </button>`;
  }).join('') : `<div class="x3-map-empty">${svg(ICON.pin, 28, 'currentColor', 1.8)}<span>${lv ? 'Šeit vēl nav sludinājumu. Esi pirmais!' : 'No listings here yet. Be the first!'}</span><a href="sell.html" class="x3-map-empty-btn">${lv ? 'Ievietot sludinājumu' : 'Post a listing'}</a></div>`;

  root.innerHTML = `
    <div class="x3-map-head">
      <div class="x3-map-title"><span class="x3-map-icon">${svg(ICON.pin, 22, 'var(--x-acc-ink)', 2.2)}</span><span><strong>${lv ? 'Sludinājumi kartē' : 'Listings on the map'}</strong><span>${lv ? 'Spied uz valsts vai pilsētas' : 'Pick a country or a city'}</span></span></div>
      <div class="x3-map-tabs" role="group" aria-label="${lv ? 'Izvēlies valsti' : 'Choose a country'}">${tabs}</div>
    </div>
    <div class="x3-map-body">
      <div class="x3-map-canvas">
        <svg viewBox="${BALTIC_VIEWBOX}" preserveAspectRatio="none" aria-hidden="true">
          <defs><filter id="x3MapShadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="rgba(15,60,55,.22)"/></filter></defs>
          <g filter="url(#x3MapShadow)">
            <path d="${BALTIC_PATHS.ee}" fill="${fill('ee')}"/>
            <path d="${BALTIC_PATHS.lv}" fill="${fill('lv')}"/>
            <path d="${BALTIC_PATHS.lt}" fill="${fill('lt')}"/>
          </g>
        </svg>
        ${labels}
        <span class="x3-map-north" aria-hidden="true">N</span>
        ${pins}
        <div class="x3-map-legend" aria-hidden="true"><span><i class="x3-dot x3-dot--on"></i>${lv ? 'Ir sludinājumi' : 'Has listings'}</span><span><i class="x3-dot"></i>${lv ? 'Citas pilsētas' : 'Other cities'}</span></div>
      </div>
      <div class="x3-map-side">
        <div class="x3-map-side-head"><strong>${escapeHtml(place)}</strong><span>${total} ${lv ? 'sludinājumi' : 'listings'}</span></div>
        <div class="x3-map-list">${list}</div>
        <button type="button" class="x3-map-all">${lv ? 'Skatīt visus' : 'See all'} — ${escapeHtml(place)} ${svg(ICON.arrow, 18, 'currentColor', 2.2)}</button>
      </div>
    </div>`;
  updateChip();

  root.querySelectorAll('.x3-map-tab').forEach((b) => b.addEventListener('click', () => {
    mapState.country = b.dataset.country;
    mapState.city = null;
    setField('locationFilter', locationValue());
    renderMap();
    applyQuiet();
  }));
  root.querySelectorAll('.x3-pin').forEach((b) => b.addEventListener('click', () => {
    if (mapState.city === b.dataset.city) { mapState.city = null; mapState.country = 'all'; } // second click on the same pin clears the filter
    else { mapState.country = b.dataset.country; mapState.city = b.dataset.city; }
    setField('locationFilter', locationValue());
    renderMap();
    applyQuiet();
  }));
  root.querySelectorAll('.x3-map-item').forEach((b) => b.addEventListener('click', () => {
    const product = mapState.products.find((p) => String(p.id) === b.dataset.id);
    if (product) showProductModal(product);
  }));
  root.querySelector('.x3-map-all')?.addEventListener('click', () => {
    setField('locationFilter', locationValue());
    applyAndScroll();
  });
}

async function loadMapProducts() {
  try {
    const { data, error } = await supabase
      .from('products')
      .select('*, users!seller_id(username)')
      .or(`valid_until.is.null,valid_until.gt.${new Date().toISOString()}`)
      .gt('stock', 0)
      .order('created_at', { ascending: false })
      .limit(120);
    if (error) throw error;
    mapState.products = data || [];
  } catch (error) {
    console.warn('Map listings unavailable', error);
    mapState.products = [];
  }
  renderFan(mapState.products);
  renderMap();
}

export function initHomeX3() {
  if (!document.getElementById('x3Map')) return;
  renderMasthead();
  initHeroSearch();
  initBudget();
  renderFan([]);
  renderMap();
  loadMapProducts();
  window.addEventListener('vendly:filters-changed', syncMapFromFilter);
  window.addEventListener('vendly:languagechange', () => {
    renderMasthead();
    renderMap();
  });
}
