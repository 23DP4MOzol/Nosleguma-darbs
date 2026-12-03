// X3 "sell" page layer: turns the existing form controls into pills, cards, a Baltic map picker and a fee box.
// The original <select>/<input> elements stay in the DOM (visually hidden) so every id, validation rule
// and the publish logic in pages/sell.js keep working unchanged.
import { i18n } from './i18n.js';
import { getListingFeeForDuration } from './listing-utils.js';
import { BALTIC_PATHS, BALTIC_VIEWBOX, BALTIC_LABELS, BALTIC_CITIES, LABEL_LEFT, COUNTRY_CITIES, countryOfLocation } from './baltic-map-data.js';
import { escapeHtml } from './html.js';

const $ = (id) => document.getElementById(id);
const stripLead = (s) => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
const tr = (key, fb) => { const v = i18n.t(key); return v && v !== key ? v : fb; };
const isLv = () => (i18n.lang || localStorage.getItem('lang') || 'lv') === 'lv';
const svg = (d, size = 22, sw = 1.9) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a2.5 2.5 0 1 0 0-5M21 19a5 5 0 0 0-4-4.9',
  check: 'M5 12l5 5 9-10',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8v.01'
};

function fire(el) {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
function setSelect(select, value) {
  if (!select || select.value === value) return;
  select.value = value;
  fire(select);
}
const optionsOf = (select) => Array.from(select?.options || []).filter((o) => o.value !== '');

// ---- generic button groups bound to a hidden <select> ----
function renderPills(containerId, selectId) {
  const box = $(containerId); const select = $(selectId);
  if (!box || !select) return;
  box.innerHTML = optionsOf(select).map((o) => `<button type="button" class="x3s-pill" data-v="${escapeHtml(o.value)}" aria-pressed="${select.value === o.value}">${escapeHtml(stripLead(o.textContent))}</button>`).join('');
}
function renderShipCards() {
  const box = $('x3sShipCards'); const select = $('shippingMethod');
  if (!box || !select) return;
  const meta = {
    locker: ['box', tr('x3s_ship_locker_d', 'Pircējs izvēlas Omniva vai DPD pakomātu')],
    meetup: ['people', tr('x3s_ship_meetup_d', 'Satiecies ar pircēju savā pilsētā')],
    both: ['check', tr('x3s_ship_both_d', 'Pircējs izvēlas pats')]
  };
  box.innerHTML = optionsOf(select).map((o) => {
    const [ic, d] = meta[o.value] || ['box', ''];
    return `<button type="button" class="x3s-ship" data-v="${o.value}" aria-pressed="${select.value === o.value}"><span class="x3s-ship-ico">${svg(ICON[ic], 22)}</span><strong>${escapeHtml(stripLead(o.textContent))}</strong><span>${escapeHtml(d)}</span></button>`;
  }).join('');
}
function renderSizeCards() {
  const box = $('x3sSizeCards'); const select = $('packageSizeInput');
  if (!box || !select) return;
  const dims = { S: [30, 12], M: [40, 22], L: [50, 34] };
  box.innerHTML = optionsOf(select).map((o) => {
    const txt = stripLead(o.textContent);
    const m = txt.match(/^([SML])\s*[-–]\s*(.*?)(?:\s*\(|$)/);
    const [w, h] = dims[o.value] || [36, 20];
    return `<button type="button" class="x3s-size" data-v="${o.value}" aria-pressed="${select.value === o.value}"><span class="x3s-size-box"><i style="width:${w + 6}px;height:${h + 8}px"></i></span><span><strong>${o.value}</strong><small>${escapeHtml(m ? m[2] : txt)}</small></span></button>`;
  }).join('');
}
function renderPeriods() {
  const box = $('x3sPeriods'); const select = $('productDurationInput');
  if (!box || !select) return;
  box.innerHTML = optionsOf(select).map((o) => {
    const n = parseInt(o.value, 10);
    const label = tr('publication_period_' + n, stripLead(o.textContent).split('·')[0].trim());
    return `<button type="button" class="x3s-period" data-v="${o.value}" aria-pressed="${select.value === o.value}"><span>${escapeHtml(label)}</span><strong>€${getListingFeeForDuration(n).toFixed(2)}</strong></button>`;
  }).join('');
}
function renderFee() {
  const box = $('x3sFee'); const select = $('productDurationInput');
  if (!box || !select) return;
  const months = parseInt(select.value, 10) || 1;
  const label = tr('publication_period_' + months, months + ' m');
  box.innerHTML = `
    <div><span>${escapeHtml(tr('x3s_fee_rate', 'Sludinājuma maksa'))}</span><b>${escapeHtml(tr('x3s_fee_rate_v', '€0.50 / mēn.'))}</b></div>
    <div><span>${escapeHtml(tr('x3s_fee_period', 'Publicēšanas laiks'))}</span><b>${escapeHtml(label)}</b></div>
    <hr>
    <div class="x3s-fee-total"><strong>${escapeHtml(tr('x3s_fee_today', 'Maksājams šodien'))}</strong><em>€${getListingFeeForDuration(months).toFixed(2)}</em></div>
    <p>${svg(ICON.info, 16)}<span>${escapeHtml(tr('x3s_fee_wallet', 'Nauda tiek ieturēta no tava Vendly maciņa.'))}</span></p>`;
}

// ---- Baltic map picker ----
const mapState = { country: 'lv' };
const countryName = (k) => tr('country_' + k, { lv: 'Latvija', ee: 'Igaunija', lt: 'Lietuva' }[k]);
const cityName = (slug) => stripLead(tr('location_' + slug, slug));
function renderMap() {
  const select = $('productLocationInput');
  const tabsBox = $('x3sTabs'); const mapBox = $('x3sMap'); const selBox = $('x3sLocSel');
  if (!select || !tabsBox || !mapBox) return;
  const city = select.value;
  const known = BALTIC_CITIES.some((c) => c.slug === city);
  if (known) mapState.country = countryOfLocation(city) || mapState.country;
  const fill = (k) => (k === mapState.country ? 'var(--x-land-on)' : 'var(--x-land-off)');
  tabsBox.innerHTML = ['ee', 'lv', 'lt'].map((k) => `<button type="button" class="x3-map-tab${k === mapState.country ? ' is-active' : ''}" data-country="${k}" aria-pressed="${k === mapState.country}">${escapeHtml(countryName(k))}</button>`).join('');
  const labels = Object.entries(BALTIC_LABELS).map(([k, [x, y]]) => `<span class="x3-map-country" style="left:${x}%;top:${y}%">${escapeHtml(countryName(k).toUpperCase())}</span>`).join('');
  const pins = BALTIC_CITIES.map((c) => {
    const cls = ['x3-pin', c.country === mapState.country ? 'is-in' : 'is-out', c.slug === city ? 'is-selected' : '', LABEL_LEFT.has(c.slug) ? 'is-left' : ''].filter(Boolean).join(' ');
    return `<button type="button" class="${cls}" style="left:${c.x}%;top:${c.y}%" data-city="${c.slug}" aria-label="${escapeHtml(cityName(c.slug))}" aria-pressed="${c.slug === city}"><span class="x3-pin-dot"></span><span class="x3-pin-label">${escapeHtml(cityName(c.slug))}</span></button>`;
  }).join('');
  mapBox.innerHTML = `<div class="x3-map-canvas x3s-canvas"><svg viewBox="${BALTIC_VIEWBOX}" preserveAspectRatio="none" aria-hidden="true"><g><path d="${BALTIC_PATHS.ee}" fill="${fill('ee')}"/><path d="${BALTIC_PATHS.lv}" fill="${fill('lv')}"/><path d="${BALTIC_PATHS.lt}" fill="${fill('lt')}"/></g></svg>${labels}${pins}</div>`;
  if (selBox) {
    const place = city === 'other' ? tr('location_other', 'Other') : (city ? cityName(city) : '');
    const cc = known ? countryName(countryOfLocation(city)) : '';
    selBox.innerHTML = city
      ? `<span><small>${escapeHtml(tr('x3s_selected', 'IZVĒLĒTS'))}</small><strong>${escapeHtml(place)}${cc ? ', ' + escapeHtml(cc) : ''}</strong></span><span class="x3s-loc-note">${escapeHtml(tr('x3s_buyers_see', 'Pircēji šajā pilsētā redzēs tavu sludinājumu'))}</span>`
      : `<span><small>${escapeHtml(tr('x3s_selected', 'IZVĒLĒTS'))}</small><strong>${escapeHtml(tr('x3s_pick_city', 'Izvēlies pilsētu kartē'))}</strong></span>`;
  }
}

function syncAll() {
  const sync = (boxId, selectId) => {
    const box = $(boxId); const select = $(selectId);
    if (!box || !select) return;
    box.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === select.value)));
  };
  sync('x3sCategoryPills', 'productCategoryInput');
  sync('x3sConditionPills', 'productConditionInput');
  sync('x3sShipCards', 'shippingMethod');
  sync('x3sSizeCards', 'packageSizeInput');
  sync('x3sPeriods', 'productDurationInput');
  // extra-field chip groups mirror their hidden selects
  document.querySelectorAll('#categoryExtraFieldsGrid .x3s-chips[data-for]').forEach((g) => {
    const sel = $(g.dataset.for);
    g.querySelectorAll('[data-v]').forEach((b) => b.setAttribute('aria-pressed', String(!!sel && b.dataset.v === sel.value)));
  });
  renderFee();
  renderMap();
}

function renderAll() {
  renderPills('x3sCategoryPills', 'productCategoryInput');
  renderPills('x3sConditionPills', 'productConditionInput');
  renderShipCards();
  renderSizeCards();
  renderPeriods();
  syncAll();
}

export function initSellX3() {
  const form = $('sellForm');
  if (!form || form.dataset.x3sReady) return;
  form.dataset.x3sReady = '1';
  renderAll();

  // clicks on any pill / card / period bound to a hidden select
  const bind = (boxId, selectId) => {
    const box = $(boxId);
    box?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (!b) return;
      setSelect($(selectId), b.dataset.v);
      b.closest('.x3s-group')?.classList.remove('x3s-invalid');
    });
  };
  bind('x3sCategoryPills', 'productCategoryInput');
  bind('x3sConditionPills', 'productConditionInput');
  bind('x3sShipCards', 'shippingMethod');
  bind('x3sSizeCards', 'packageSizeInput');
  bind('x3sPeriods', 'productDurationInput');

  // extra-field chips (generated by sell.js)
  $('categoryExtraFieldsGrid')?.addEventListener('click', (e) => {
    const b = e.target.closest('.x3s-chips [data-v]');
    if (!b) return;
    const g = b.closest('.x3s-chips');
    const sel = $(g.dataset.for);
    if (sel) setSelect(sel, sel.value === b.dataset.v && !sel.required ? '' : b.dataset.v);
    syncAll();
  });

  // map picker
  $('x3sTabs')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-country]');
    if (!b) return;
    mapState.country = b.dataset.country;
    renderMap();
  });
  $('x3sMap')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-city]');
    if (!b) return;
    setSelect($('productLocationInput'), b.dataset.city);
    b.closest('.x3s-group')?.classList.remove('x3s-invalid');
    $('x3sLocation')?.classList.remove('x3s-invalid');
  });

  // keep everything in step when a select changes (user, map, edit mode, shipping reset ...)
  form.addEventListener('change', (e) => {
    if (e.target.matches('select, input[name="imageType"]')) syncAll();
    if (e.target.name === 'imageType') form.dataset.img = e.target.value;
  });

  // validation: show which card is missing something
  form.addEventListener('invalid', (e) => {
    const g = e.target.closest('.x3s-group') || e.target.closest('#x3sLocation');
    g?.classList.add('x3s-invalid');
    if (!form.dataset.x3sScrolled) {
      form.dataset.x3sScrolled = '1';
      (g || e.target).scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => { delete form.dataset.x3sScrolled; }, 600);
    }
  }, true);

  // photo drop zone text
  const file = $('productImageFileInput'); const sub = $('x3sDropSub');
  const strip = document.createElement('div');
  strip.className = 'x3s-thumbs';
  $('x3sDrop')?.after(strip);
  const renderThumbs = () => {
    let urls = [];
    try { urls = JSON.parse(file?.dataset.imageUrls || '[]'); } catch {}
    strip.innerHTML = urls.map((u, i) => `<span class="x3s-thumb"><img src="${u}" alt="">${i === 0 ? `<em>${escapeHtml(tr('x3s_cover', 'Cover'))}</em>` : ''}</span>`).join('');
    if (sub) {
      const n = urls.length;
      sub.textContent = n ? `${n} / 5 ${tr('x3s_files_chosen', 'attēli izvēlēti')}` : tr('x3s_drop_sub', 'Līdz 5 attēliem · JPG vai PNG · pirmais būs galvenais');
    }
  };
  file?.addEventListener('vendly:photos-changed', renderThumbs);

  // language / category option rebuilds done by sell.js
  const rebuild = () => setTimeout(renderAll, 0);
  window.addEventListener('vendly:languagechange', rebuild);
  $('langSelect')?.addEventListener('change', rebuild);

  // edit mode may have set values before we existed
  const radio = form.querySelector('input[name="imageType"]:checked');
  if (radio) form.dataset.img = radio.value;
}

export { syncAll as syncSellX3 };
