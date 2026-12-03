// Import necessary modules
import { supabase } from '../supabase.js';
import { NO_IMAGE } from '../placeholder.js';
import { i18n } from '../i18n.js';
import { themeManager } from '../theme.js';
import { showInfoModal } from '../ui/modal.js';
import { CATEGORY_FIELDS, getCategoryDisplayName, parseProductAttrs } from '../category-fields.js';
import { getPlatformSettings } from '../platform-settings.js';
import { logAuditEvent } from '../audit.js';
import { escapeHtml } from '../html.js';
import { getListingFeeForDuration } from '../listing-utils.js';
import { getFieldLabel, getOptionLabel } from '../category-fields.js';
import { initSellX3, syncSellX3 } from '../sell-x3.js';

let listingDisabledByAdmin = false;
let editingProductId = null;
let editingProduct = null;
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png'];
const MAX_PHOTOS = 5;

const SELL_CATEGORY_OPTIONS = [
  { value: 'Electronics', key: 'electronics', emoji: '📱' },
  { value: 'Clothing', key: 'clothing', emoji: '👕' },
  { value: 'Furniture', key: 'furniture', emoji: '🪑' },
  { value: 'Books', key: 'books', emoji: '📚' },
  { value: 'Sports', key: 'sports', emoji: '⚽' },
  { value: 'Home', key: 'home', emoji: '🏠' },
  { value: 'Vehicles', key: 'vehicles', emoji: '🚗' },
  { value: 'Other', key: 'other', emoji: '📦' }
];

const CLEAN_CATEGORY_EMOJIS = {
  Electronics: '\uD83D\uDCF1',
  Clothing: '\uD83D\uDC55',
  Furniture: '\uD83E\uDE91',
  Books: '\uD83D\uDCDA',
  Sports: '\u26BD',
  Home: '\uD83C\uDFE0',
  Vehicles: '\uD83D\uDE97',
  Other: '\uD83D\uDCE6'
};

SELL_CATEGORY_OPTIONS.forEach((option) => {
  option.emoji = CLEAN_CATEGORY_EMOJIS[option.value] || option.emoji;
});

const EXTRA_FIELD_I18N = {
  brand: 'extra_brand',
  make: 'extra_make',
  model: 'extra_model',
  screen_size: 'extra_screen_size',
  storage: 'extra_storage',
  color: 'extra_color',
  size: 'extra_size',
  gender: 'extra_gender',
  material: 'extra_material',
  dimensions: 'extra_dimensions',
  room: 'extra_room',
  author: 'extra_author',
  isbn: 'extra_isbn',
  pages: 'extra_pages',
  book_language: 'extra_book_language',
  genre: 'extra_genre',
  sport_type: 'extra_sport_type',
  year: 'extra_year',
  mileage: 'extra_mileage',
  fuel_type: 'extra_fuel_type',
  transmission: 'extra_transmission'
};

function tFieldLabel(field) {
  const key = EXTRA_FIELD_I18N[field.key];
  const translated = key ? i18n.t(key) : key;
  return translated && translated !== key ? translated : getFieldLabel(field);
}

function tFieldPlaceholder(field) {
  const baseKey = EXTRA_FIELD_I18N[field.key];
  if (!baseKey) return field.placeholder || '';
  const key = `${baseKey}_ph`;
  const translated = i18n.t(key);
  if (translated !== key) return translated;
  const placeholder = field.placeholder || '';
  return i18n.lang === 'lv' ? placeholder.replace(/^e\.g\.\s*/i, 'piem., ').replace(/^Enter brand$/, 'Ievadiet zīmolu').replace(/^Enter color$/, 'Ievadiet krāsu') : placeholder;
}

function readFilesAsDataUrls(files) {
  return Promise.all(files.map((file) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (event) => resolve(event.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  })));
}

async function getValidImageDataUrls(fileInput) {
  const files = Array.from(fileInput?.files || []);
  if (!files.length) return [];

  if (files.length > MAX_PHOTOS) {
    throw new Error(i18n.t('x3s_max_photos') || `Max ${MAX_PHOTOS} photos`);
  }

  if (files.some((file) => !ALLOWED_IMAGE_TYPES.includes(file.type))) {
    throw new Error(i18n.t('image_type_invalid'));
  }

  if (files.some((file) => file.size > MAX_IMAGE_SIZE_BYTES)) {
    throw new Error(i18n.t('image_too_large'));
  }

  return readFilesAsDataUrls(files);
}

// ============================
// Authentication Check - Redirect guests to login
// ============================
async function checkAuth() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    // User is not logged in, redirect to login page with reason
    const redirectUrl = window.location.href;
    window.location.href = `login.html?redirect=${encodeURIComponent(redirectUrl)}&reason=sell`;
    return false;
  }
  return user;
}

// Form handling and preview functionality
document.addEventListener('DOMContentLoaded', async () => {
  // Check auth first
  const user = await checkAuth();
  if (!user) return;

  try {
    const platform = await getPlatformSettings({ useCache: true });
    listingDisabledByAdmin = !!platform?.disable_listing;
    if (listingDisabledByAdmin) {
      await logAuditEvent('listing_blocked_admin_disabled', { page: 'sell' });
      await showInfoModal('Listing is currently disabled by admin. Please try again later.', 'Unavailable');

      const submitBtn = document.querySelector('#sellForm button[type="submit"]');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Listing Disabled';
      }
    }
  } catch (e) {
    listingDisabledByAdmin = false;
  }

  const form = document.getElementById('sellForm');
  const productPreview = document.getElementById('productPreview');

  // ============================
  // Dynamic Category-Specific Fields
  // ============================
  const categorySelect = document.getElementById('productCategoryInput');
  const extraContainer = document.getElementById('categoryExtraFields');
  const extraGrid = document.getElementById('categoryExtraFieldsGrid');
  const extraTitle = document.getElementById('categoryExtraTitle');

  function renderCategoryFields(categoryValue) {
    const cat = (categoryValue || '').toLowerCase();
    const fields = CATEGORY_FIELDS[cat];
    if (!fields || fields.length === 0) {
      if (extraContainer) extraContainer.style.display = 'none';
      if (extraGrid) extraGrid.innerHTML = '';
      return;
    }
    if (extraContainer) extraContainer.style.display = 'block';
    const catEmojis = { electronics:'📱', clothing:'👕', furniture:'🪑', books:'📚', sports:'⚽', home:'🏠', vehicles:'🚗', other:'📦' };
    if (extraTitle) {
      const emoji = catEmojis[cat] || '📋';
      extraTitle.innerHTML = `${emoji} <span data-i18n="sell_extra_details">${escapeHtml(i18n.t('sell_extra_details'))}</span> · ${escapeHtml((categorySelect?.selectedOptions?.[0]?.textContent || '').replace(/^[^\p{L}\p{N}]+/u, '').trim())}`;
      const cnt = document.getElementById('categoryExtraCount');
      if (cnt) cnt.textContent = `${fields.length} ${i18n.t('x3s_fields') || 'lauki'}`;
    }
    if (extraGrid) {
      extraGrid.innerHTML = fields.map(f => {
        if (f.type === 'select') {
          const label = tFieldLabel(f);
          const opts = f.options.map(o => `<option value="${o.value}">${getOptionLabel(f, o.value)}</option>`).join('');
          const chips = f.options.length <= 8
            ? `<div class="x3s-chips" data-for="extra_${f.key}">${f.options.map(o => `<button type="button" class="x3s-chip" data-v="${o.value}" aria-pressed="false">${getOptionLabel(f, o.value)}</button>`).join('')}</div>`
            : '';
          return `<div class="form-field x3s-field${chips ? ' x3s-field-chips' : ''}">
            <span class="form-label">${f.emoji || ''} ${label}${f.required ? ' *' : ''}</span>
            ${chips}
            <select id="extra_${f.key}" class="form-select${chips ? ' x3s-vh' : ''}" ${f.required ? 'required' : ''}>
              <option value="">— ${i18n.t ? i18n.t('select') || 'Select' : 'Select'} —</option>
              ${opts}
            </select>
          </div>`;
        }
        const label = tFieldLabel(f);
        return `<label class="form-field">
          <span class="form-label">${f.emoji || ''} ${label}${f.required ? ' *' : ''}</span>
          <input type="${f.type || 'text'}" id="extra_${f.key}" class="form-input"
            placeholder="${tFieldPlaceholder(f)}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.step ? `step="${f.step}"` : ''}
            ${f.required ? 'required' : ''}>
        </label>`;
      }).join('');
    }
    syncSellX3();
  }

  initSellX3();
  if (categorySelect) {
    categorySelect.addEventListener('change', () => renderCategoryFields(categorySelect.value));
    // Render on load if category is pre-selected
    if (categorySelect.value) renderCategoryFields(categorySelect.value);
  }

  // Image type radio buttons
  const imageTypeRadios = document.querySelectorAll('input[name="imageType"]');
  const productImageInput = document.getElementById('productImageInput');
  const productImageFileInput = document.getElementById('productImageFileInput');

  imageTypeRadios.forEach(radio => {
    radio.addEventListener('change', (e) => {
      if (e.target.value === 'url') {
        productImageInput.style.display = 'block';
        productImageFileInput.style.display = 'none';
        productImageFileInput.required = false;
        productImageInput.required = true;
        productImageFileInput.value = '';
      } else {
        productImageInput.style.display = 'none';
        productImageFileInput.style.display = 'block';
        productImageInput.required = false;
        productImageFileInput.required = true;
        productImageInput.value = '';
      }
    });
  });

  // File upload preview
  let cropper = null;
  const cropperModal = document.getElementById('cropperModal');
  const cropperImage = document.getElementById('cropperImage');
  const cancelCropBtn = document.getElementById('cancelCropBtn');
  const saveCropBtn = document.getElementById('saveCropBtn');

  if (productImageFileInput) {
    productImageFileInput.addEventListener('change', async (e) => {
      let imageDataUrls = [];
      try {
        imageDataUrls = await getValidImageDataUrls(productImageFileInput);
        if (imageDataUrls.length) {
          productImageFileInput.dataset.previewUrl = imageDataUrls[0];
          productImageFileInput.dataset.imageUrls = JSON.stringify(imageDataUrls);
        }
        productImageFileInput.dispatchEvent(new CustomEvent('vendly:photos-changed', { bubbles: true }));
      } catch (error) {
        await showInfoModal(error.message || i18n.t('image_upload_failed'), i18n.t('admin_error') || 'Error');
        productImageFileInput.value = '';
        delete productImageFileInput.dataset.previewUrl;
        delete productImageFileInput.dataset.imageUrls;
        productImageFileInput.dispatchEvent(new CustomEvent('vendly:photos-changed', { bubbles: true }));
        updatePreview();
        return;
      }

      const file = e.target.files[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = (event) => {
          cropperImage.src = event.target.result;
          cropperModal.style.display = 'flex';
          if (cropper) cropper.destroy();
          if (typeof window.Cropper !== 'function') { cropperModal.style.display = 'none'; updatePreview(); return; }
          cropper = new Cropper(cropperImage, {
            viewMode: 1
          });
        };
        reader.readAsDataURL(file);
      } else {
        delete productImageFileInput.dataset.previewUrl;
        delete productImageFileInput.dataset.imageUrls;
        updatePreview();
      }
    });
  }

  if (cancelCropBtn) {
    cancelCropBtn.addEventListener('click', (e) => {
      e.preventDefault();
      cropperModal.style.display = 'none';
      if (cropper) {
        cropper.destroy();
        cropper = null;
      }
      // Skip cropping: keep the selected photos as they are
      updatePreview();
    });
  }

  if (saveCropBtn) {
    saveCropBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (cropper) {
        const canvas = cropper.getCroppedCanvas({
          width: 800,
          height: 800
        });
        productImageFileInput.dataset.previewUrl = canvas.toDataURL(productImageFileInput.files[0].type || 'image/jpeg');
        let all = [];
        try { all = JSON.parse(productImageFileInput.dataset.imageUrls || '[]'); } catch {}
        all[0] = productImageFileInput.dataset.previewUrl;
        productImageFileInput.dataset.imageUrls = JSON.stringify(all);
        productImageFileInput.dispatchEvent(new CustomEvent('vendly:photos-changed', { bubbles: true }));
        cropperModal.style.display = 'none';
        cropper.destroy();
        cropper = null;
        updatePreview();
      }
    });
  }

  // ============================
  // Shipping Method & Locker Map
  // ============================
  const shippingMethodSelect = document.getElementById('shippingMethod');
  const sellerAddressSection = document.getElementById('sellerAddressSection');
  const meetupCityInput = document.getElementById('meetupCityInput');
  const packageSizeSection = document.getElementById('packageSizeSection');
  const packageSizeInput = document.getElementById('packageSizeInput');

  function renderCategorySelectOptions() {
    if (!categorySelect) return;
    const currentValue = categorySelect.value;
    const placeholder = i18n.t('sell_select_category');
    categorySelect.innerHTML = [
      `<option value="">${placeholder}</option>`,
      ...SELL_CATEGORY_OPTIONS.map(option => (
        `<option value="${option.value}">${option.emoji} ${i18n.t(option.key)}</option>`
      ))
    ].join('');
    categorySelect.value = currentValue;
  }

  function updatePublicationPeriodOptions() {
    const durationSelect = document.getElementById('productDurationInput');
    if (!durationSelect) return;
    const labels = ['publication_period_1', 'publication_period_2', 'publication_period_3'].map((key) => i18n.t(key));
    Array.from(durationSelect.options).forEach((option, index) => {
      if (labels[index]) option.textContent = labels[index];
    });
  }

  function updatePackageSizeOptions() {
    if (!packageSizeInput) return;
    Array.from(packageSizeInput.options).forEach((option) => {
      if (option.dataset.i18n) option.textContent = i18n.t(option.dataset.i18n);
    });
  }

  function updateShippingMethodUI() {
    if (!shippingMethodSelect) return;
    const isMeetup = shippingMethodSelect.value === 'meetup';
    const includesMeetup = shippingMethodSelect.value === 'meetup' || shippingMethodSelect.value === 'both';
    const includesLocker = shippingMethodSelect.value === 'locker' || shippingMethodSelect.value === 'both';
    if (sellerAddressSection) sellerAddressSection.style.display = includesMeetup ? 'block' : 'none';
    if (packageSizeSection) packageSizeSection.style.display = includesLocker ? 'block' : 'none';
    if (meetupCityInput) {
      meetupCityInput.required = includesMeetup;
      if (!includesMeetup) meetupCityInput.value = '';
    }
    if (packageSizeInput) {
      packageSizeInput.required = includesLocker;
      if (!includesLocker) packageSizeInput.value = '';
    }
  }

  renderCategorySelectOptions();
  updatePublicationPeriodOptions();
  updatePackageSizeOptions();

  if (shippingMethodSelect) {
    shippingMethodSelect.value = 'locker';
    shippingMethodSelect.addEventListener('change', updateShippingMethodUI);
  }
  updateShippingMethodUI();


  // Real-time preview update
  function updatePreview() {
    const tr = (key, fallback) => { const v = i18n.t(key); return v && v !== key ? v : fallback; };
    const name = document.getElementById('productNameInput').value || tr('sell_preview_name', 'Product name');
    const category = document.getElementById('productCategoryInput').value || '';
    const categoryLabel = category ? getCategoryDisplayName(category, i18n.lang) : tr('sell_preview_category', 'Category');
    const price = parseFloat(document.getElementById('productPriceInput').value) || 0;
    const condition = document.getElementById('productConditionInput').value || '';
    const stock = parseInt(document.getElementById('productStockInput').value) || 1;
    const location = document.getElementById('productLocationInput').value || '';
    const description = document.getElementById('productDescriptionInput').value || tr('sell_preview_description', 'Product description…');

    let imageUrl = NO_IMAGE;

    // Check if file is selected
    const fileRadio = document.querySelector('input[name="imageType"][value="file"]');
    if (fileRadio && fileRadio.checked && productImageFileInput.files[0]) {
      // Use a stored data URL if available, otherwise placeholder
      if (productImageFileInput.dataset.previewUrl) {
        imageUrl = productImageFileInput.dataset.previewUrl;
      }
    } else {
      imageUrl = document.getElementById('productImageInput').value || NO_IMAGE;
    }

    const conditionEmoji = {
      'new': '✨',
      'like_new': '🔄',
      'good': '👍',
      'fair': '😐',
      'poor': '⚠️'
    };

    const priceText = Number.isFinite(price) ? price.toFixed(2) : '0.00';
    const locationText = location ? tr('location_' + String(location).toLowerCase(), location).replace(/^[^\p{L}\p{N}]+/u, '').trim() : '';
    productPreview.innerHTML = `
      <div class="product-card-modern sell-preview-card">
        <div class="product-image-container">
          <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(name)}" class="product-image" onerror="this.onerror=null;this.src='${NO_IMAGE}'">
          ${stock > 0 ? '' : `<span class="product-badge-new" style="background:#ef4444;">${escapeHtml(tr('out_of_stock_label', 'Out of stock'))}</span>`}
        </div>
        <div class="product-info">
          <div class="pc-top">
            <span class="product-category">${escapeHtml(categoryLabel)}</span>
            ${condition ? `<span class="pc-condition">${conditionEmoji[condition] || ''} ${escapeHtml(tr(`condition_${condition}_text`, condition))}</span>` : ''}
          </div>
          <h3 class="product-name">${escapeHtml(name)}</h3>
          <div class="product-meta pc-meta">
            ${locationText ? `<span>📍 ${escapeHtml(locationText)}</span>` : ''}
            <span>📦 ${stock} ${escapeHtml(tr('in_stock_label', 'in stock'))}</span>
          </div>
          <p class="product-description">${escapeHtml(description.length > 150 ? description.substring(0, 150) + '…' : description)}</p>
          <div class="product-footer">
            <div class="product-price"><span class="price-currency">€</span><span class="price-amount">${priceText}</span></div>
            <div class="product-actions"><button class="btn-buy-now" type="button" disabled>${escapeHtml(tr('buyNow', 'Buy now'))}</button></div>
          </div>
        </div>
      </div>
    `;
  }

  // Trigger initial preview
  updatePreview();

  window.addEventListener('vendly:languagechange', () => {
    renderCategorySelectOptions();
    updatePublicationPeriodOptions();
    updatePackageSizeOptions();
    renderCategoryFields(categorySelect?.value || '');
    updatePreview();
  });

  async function loadEditProductIfNeeded() {
    const editId = new URLSearchParams(window.location.search).get('edit');
    if (!editId) return;

    editingProductId = editId;
    const { data: product, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', editId)
      .maybeSingle();

    if (error || !product) {
      await showInfoModal(i18n.t('co_product_not_found'), i18n.t('admin_error') || 'Error');
      return;
    }

    if (product.seller_id !== user.id) {
      await showInfoModal(i18n.t('product_delete_failed'), i18n.t('admin_error') || 'Error');
      return;
    }

    editingProduct = product;
    const parsed = parseProductAttrs(product.description || '');
    const categoryValue = product.category
      ? product.category.charAt(0).toUpperCase() + product.category.slice(1)
      : '';

    document.getElementById('productNameInput').value = product.name || '';
    document.getElementById('productCategoryInput').value = categoryValue;
    document.getElementById('productPriceInput').value = product.price || '';
    document.getElementById('productConditionInput').value = product.condition || '';
    document.getElementById('productStockInput').value = product.stock || 1;
    document.getElementById('productLocationInput').value = product.location || '';
    document.getElementById('productDescriptionInput').value = parsed.description || '';
    document.getElementById('productImageInput').value = product.image_url || '';
    const deliveryMarker = (product.description || '').match(/<!--vendly-delivery:([\s\S]*?)-->/);
    let delivery = {};
    try { delivery = JSON.parse(deliveryMarker?.[1] || '{}'); } catch {}
    shippingMethodSelect.value = delivery.shipping_method || product.shipping_method || 'locker';
    updateShippingMethodUI();
    meetupCityInput.value = product.seller_city || '';
    packageSizeInput.value = delivery.package_size || product.package_size || '';
    // Keep internal delivery metadata out of the editable description.
    document.getElementById('productDescriptionInput').value = (parsed.description || '').replace(/\s*<!--vendly-delivery:[\s\S]*?-->/g, '');

    renderCategoryFields(categoryValue);
    Object.entries(parsed.attrs || {}).forEach(([key, value]) => {
      const el = document.getElementById(`extra_${key}`);
      if (el) el.value = value;
    });

    const submitText = form.querySelector('button[type="submit"] span');
    if (submitText) submitText.textContent = i18n.t('save_listing_changes');
    updatePreview();
  }

  await loadEditProductIfNeeded();
  syncSellX3();

  // Update preview on input changes
  ['productNameInput', 'productCategoryInput', 'productPriceInput', 'productConditionInput', 'productDescriptionInput', 'productImageInput', 'productDurationInput', 'packageSizeInput'].forEach(id => {
    const element = document.getElementById(id);
    if (element) {
      element.addEventListener('input', updatePreview);
      // Also trigger on keyup for immediate feedback
      if (id === 'productPriceInput') {
        element.addEventListener('keyup', updatePreview);
      }
    }
  });

  // Live preview updates automatically on input; no preview button needed

  // Form submission
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    if (listingDisabledByAdmin) {
      await showInfoModal('Listing is currently disabled by admin. Please try again later.', 'Unavailable');
      return;
    }

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn.disabled) return;
    if (submitBtn.disabled) return;
    const originalText = submitBtn.textContent;
    submitBtn.textContent = '⏳ Listing...';
    submitBtn.disabled = true;

    try {
      const { data } = await supabase.auth.getUser();
      const user = data ? data.user : null;
      if (!user) {
        await showInfoModal('Please log in first', 'Authentication Required');
        return;
      }

      // Re-check server-side setting (best-effort) in case it changed while the page was open
      try {
        const platform = await getPlatformSettings({ useCache: false });
        if (platform?.disable_listing) {
          listingDisabledByAdmin = true;
          await showInfoModal('Listing is currently disabled by admin. Please try again later.', 'Unavailable');
          return;
        }
      } catch (e) {}

      let imageUrl = null;
      let imageUrls = [];

      // Check if file upload is selected
      const fileRadio = document.querySelector('input[name="imageType"][value="file"]');
      if (fileRadio && fileRadio.checked) {
        const fileInput = document.getElementById('productImageFileInput');
        if (fileInput && fileInput.files[0]) {
          const images = await getValidImageDataUrls(fileInput);
          let ready = images;
          try { const saved = JSON.parse(fileInput.dataset.imageUrls || '[]'); if (saved.length === images.length) ready = saved; } catch {}
          const {uploadImage}=await import('../supabase.js');
          imageUrls = [];
          for (let i = 0; i < ready.length; i++) {
            const original = fileInput.files[i];
            const blob = await (await fetch(ready[i])).blob();
            imageUrls.push(await uploadImage(new File([blob], original.name, {type: original.type}), user.id, 'products'));
          }
          imageUrl = imageUrls[0];
        }
      } else {
        // URL input
        imageUrl = document.getElementById('productImageInput').value;
      }

      const productData = {
        name: document.getElementById('productNameInput').value,
        category: document.getElementById('productCategoryInput').value.toLowerCase(),
        price: parseFloat(document.getElementById('productPriceInput').value),
        duration: parseInt(document.getElementById('productDurationInput').value, 10),
        description: document.getElementById('productDescriptionInput').value,
        image_url: imageUrl,
        image_urls: imageUrls,
        stock: parseInt(document.getElementById('productStockInput').value),
        condition: document.getElementById('productConditionInput').value,
        location: document.getElementById('productLocationInput').value,
        brand: '',
        color: '',
        weight_kg: null,
        seller_street: '',
        seller_city: ['meetup', 'both'].includes(shippingMethodSelect?.value) ? (meetupCityInput?.value || '').trim() : '',
        seller_postal_code: '',
        shipping_method: shippingMethodSelect?.value || 'locker',
        package_size: packageSizeInput?.value || ''
      };

      if (['meetup', 'both'].includes(shippingMethodSelect?.value) && !productData.seller_city) {
        await showInfoModal(i18n.t('sell_meetup_city_required'), i18n.t('sell_meetup_city'));
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
        return;
      }

      if (['locker', 'both'].includes(shippingMethodSelect?.value) && !productData.package_size) {
        await showInfoModal(i18n.t('sell_package_size_required'), i18n.t('sell_package_size'));
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
        return;
      }

      // Collect category-specific extra attributes
      const cat = productData.category;
      const catFields = CATEGORY_FIELDS[cat] || [];
      if (catFields.length > 0) {
        const extraAttrs = {};
        catFields.forEach(f => {
          const el = document.getElementById(`extra_${f.key}`);
          if (el && el.value) {
            extraAttrs[f.key] = el.value;
            // Also populate top-level brand/color if the extra field overrides them
            if (f.key === 'brand' || f.key === 'make') productData.brand = productData.brand || el.value;
            if (f.key === 'color') productData.color = productData.color || el.value;
          }
        });
        if (Object.keys(extraAttrs).length > 0) {
          // Append structured attrs to description (hidden marker)
          productData.description = productData.description + '\n<!--vendly-attrs:' + JSON.stringify(extraAttrs) + '-->';
        }
      }

      productData.description += '\n<!--vendly-delivery:' + JSON.stringify({
        shipping_method: productData.shipping_method,
        package_size: productData.package_size || null
      }) + '-->';

      const { listProduct, updateProduct } = await import('../supabase.js');
      const result = editingProduct
        ? await updateProduct(editingProductId, user.id, productData)
        : await listProduct(productData, user.id);

      if (result) {
        await showInfoModal(editingProduct ? i18n.t('save_listing_changes') : i18n.t('listing_published_paid').replace('{fee}', getListingFeeForDuration(productData.duration).toFixed(2)), i18n.t('admin_success'));
        form.reset();
        updatePreview();
        window.location.href = editingProduct ? './product.html' : './index.html';
      }
    } catch (error) {
      console.error('Error listing product:', error);
      const feeMatch = /INSUFFICIENT_BALANCE_LISTING_FEE/.test(error.message || '');
      await showInfoModal(feeMatch
        ? i18n.t('listing_fee_insufficient').replace('{fee}', getListingFeeForDuration(parseInt(document.getElementById('productDurationInput')?.value, 10)).toFixed(2))
        : i18n.t('listing_publish_error') + ' ' + (error.message || ''), i18n.t('admin_error') || 'Error');
    } finally {
      if (listingDisabledByAdmin) {
        submitBtn.textContent = 'Listing Disabled';
        submitBtn.disabled = true;
      } else {
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
      }
    }
  });
});

// Theme is handled by centralized theme.js

// ============================
// Initialize Language from localStorage
// ============================
function initializeLanguage() {
  const savedLang = localStorage.getItem('lang') || 'lv';
  const langSelect = document.getElementById('langSelect');
  if (langSelect) {
    langSelect.value = savedLang;
  }
  i18n.setLang(savedLang);
}

// ============================
// Initialize on page load
// ============================
initializeLanguage();

// ============================
// Language Change Handler
// ============================
document.getElementById('langSelect').addEventListener('change', e => {
  const lang = e.target.value;
  localStorage.setItem('lang', lang);
  i18n.setLang(lang);
});

// Theme toggle is handled by theme.js

// Auth handling
async function updateAuth() {
  const { data } = await supabase.auth.getUser();
  const user = data ? data.user : null;

  const loginBtn = document.getElementById('loginBtn');
  const logoutBtn = document.getElementById('logoutBtn');
  const balanceBadge = document.getElementById('balanceBadge');

  if (user) {
    loginBtn.style.display = 'none';
    logoutBtn.style.display = 'inline-block';

    // Update balance
    const { data: userData } = await supabase.from('my_account').select('balance').eq('id', user.id).single();
    if (userData && balanceBadge) {
      balanceBadge.querySelector('span').textContent = `€${parseFloat(userData.balance).toFixed(2)}`;
    }
  } else {
    loginBtn.style.display = 'inline-block';
    logoutBtn.style.display = 'none';
  }
}





updateAuth();
