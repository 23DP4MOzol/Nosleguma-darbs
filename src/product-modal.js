// Product Modal Functionality
import { supabase, addToFavorites, removeFromFavorites, isProductFavorited } from './supabase.js';
import { NO_IMAGE } from './placeholder.js';
import { showInfoModal } from './ui/modal.js';
import { i18n } from './i18n.js';
import { parseProductAttrs, getCategoryDisplayName, renderAttrList } from './category-fields.js';
import { formatListingPrice, getListingExpiryInfo } from './listing-utils.js';
import { escapeHtml } from './html.js';

// Translated label for a stored value, or the fallback when no translation exists.
function tLabel(key, fallback) {
  const label = i18n.t ? i18n.t(key) : key;
  return label && label !== key ? label : fallback;
}

export async function showProductModal(product) {
  const modal = document.getElementById('productModal');
  if (!modal) {
    console.warn('productModal element not found');
    return;
  }
  const modalBody = modal.querySelector('.modal-body');
  const activeUser =
    window.currentUser ||
    (await supabase.auth.getUser().then(({ data }) => data?.user).catch(() => null));
  
  // Get seller information
  let sellerData = null;
  let sellerRating = 0;
  let sellerReviews = 0;
  
  if (product.seller_id) {
    const { data: seller } = await supabase
      .from('users')
      .select('id, username, created_at')
      .eq('id', product.seller_id)
      .single();
    
    sellerData = seller;
    
    // Get seller rating from reviews
    const { data: reviews } = await supabase
      .from('reviews')
      .select('rating, product_id')
      .in('product_id', await getSellerProducts(product.seller_id));
    
    if (reviews && reviews.length > 0) {
      const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
      sellerRating = (totalRating / reviews.length).toFixed(1);
      sellerReviews = reviews.length;
    }
  }
  
  // Get product stats (likes/saves - we'll use a placeholder for now)
  const productLikes = Number(product.likes_count || 0); // Placeholder
  const productSaves = Number(product.saves_count || 0); // Placeholder
  const productViews = Number(product.views_count || 0); // Placeholder
  
  const conditionEmoji = {
    'new': '✨',
    'like_new': '🔄',
    'good': '👍',
    'fair': '😐',
    'poor': '⚠️'
  };
  
  const conditionText = product.condition ? product.condition.replace('_', ' ') : '';
  const imageUrl = product.image_url || NO_IMAGE;
  const galleryUrls = Array.from(new Set([product.image_url, ...(Array.isArray(product.image_urls) ? product.image_urls : [])].filter(Boolean))).slice(0, 5);
  const price = formatListingPrice(product.price);
  const { description: cleanDescription, attrs } = parseProductAttrs(product.description || '');
  const categoryLabel = getCategoryDisplayName(product.category, i18n.lang);
  const expiry = getListingExpiryInfo(product.valid_until);
  
  const t = (key, fallback) => tLabel(key, fallback);
  const conditionLabel = tLabel('condition_' + product.condition + '_text', conditionText);
  const locationLabel = product.location
    ? tLabel('location_' + String(product.location).toLowerCase(), product.location).replace(/^[^\p{L}\p{N}]+/u, '').trim()
    : t('not_specified', 'Not specified');
  const canBuy = product.stock > 0 && !product.is_reserved && (!activeUser || product.seller_id !== activeUser.id);
  const expiryChip = !expiry.hasExpiry ? ''
    : expiry.isExpired
      ? `<span class="pm-chip pm-chip--bad">⏰ ${t('listing_expired', 'Expired')}</span>`
      : `<span class="pm-chip pm-chip--time">⏳ ${t('listing_time_remaining', 'Time left')}: ${expiry.shortLabel}</span>`;
  const ratingText = sellerReviews
    ? `★ ${sellerRating} (${sellerReviews} ${t('pm_reviews_count', 'reviews')})`
    : t('pm_no_reviews', 'No reviews yet');

  if (!modalBody.dataset.pmThumbs) {
    modalBody.dataset.pmThumbs = '1';
    modalBody.addEventListener('click', (e) => {
      const t = e.target.closest('.pm-thumb');
      if (!t) return;
      const main = modalBody.querySelector('.pm-image');
      if (main) main.src = t.dataset.src;
      modalBody.querySelectorAll('.pm-thumb').forEach((x) => x.classList.toggle('is-active', x === t));
    });
  }
  modalBody.innerHTML = `
    <div class="pm">
      <div class="pm-media">
        <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(product.name)}" class="pm-image">
        ${galleryUrls.length > 1 ? `<div class="pm-thumbs" role="group" aria-label="Photos">${galleryUrls.map((u, i) => `<button type="button" class="pm-thumb${i === 0 ? ' is-active' : ''}" data-src="${escapeHtml(u)}" aria-label="Photo ${i + 1}"><img src="${escapeHtml(u)}" alt="" loading="lazy"></button>`).join('')}</div>` : ''}
      </div>

      <div class="pm-info">
        <p class="pm-eyebrow">${escapeHtml(categoryLabel || '')}<span aria-hidden="true">·</span>${escapeHtml(locationLabel)}</p>
        <h2 class="pm-title">${escapeHtml(product.name)}</h2>
        <div class="pm-price">€${price}</div>

        <div class="pm-chips">
          <span class="pm-chip">${conditionEmoji[product.condition] || '📦'} ${escapeHtml(conditionLabel)}</span>
          ${product.stock > 0
            ? `<span class="pm-chip pm-chip--ok">${product.stock} ${t('in_stock_label', 'in stock')}</span>`
            : `<span class="pm-chip pm-chip--bad">${t('out_of_stock_label', 'Out of stock')}</span>`}
          ${expiryChip}
        </div>

        ${renderAttrList(product.category, attrs)}

        <section class="pm-section">
          <h3 class="pm-section-title">${t('modal_description', 'Description')}</h3>
          <p class="pm-desc">${escapeHtml(cleanDescription || t('no_description', 'No description available.'))}</p>
        </section>

        <div class="pm-seller">
          <div class="pm-avatar">${sellerData?.username ? escapeHtml(sellerData.username.charAt(0).toUpperCase()) : '?'}</div>
          <div class="pm-seller-text">
            <h3 class="pm-seller-name">${escapeHtml(sellerData?.username || t('unknown_seller', 'Unknown seller'))}</h3>
            <div class="pm-seller-meta">
              <span>${escapeHtml(ratingText)}</span>
              <span>${t('modal_member_since', 'Member since')} ${sellerData?.created_at ? new Date(sellerData.created_at).toLocaleDateString() : '—'}</span>
            </div>
          </div>
          ${sellerData && (!activeUser || product.seller_id !== activeUser.id) ? `<button class="pm-btn pm-btn--ghost pm-btn--sm" onclick="openChatWithSeller('${product.seller_id}', '${product.id}')">💬 ${t('modal_chat_seller', 'Chat')}</button>` : ''}
        </div>

        <div class="pm-actions">
          <button class="pm-btn pm-btn--ghost" data-like-product onclick="toggleLikeProduct('${product.id}')">❤️ ${t('modal_like_product', 'Like')}</button>
          ${canBuy ? `<button class="pm-btn pm-btn--primary" onclick="handlePurchase('${product.id}')">${t('buyNow', 'Buy now')} · €${price}</button>` : ''}
        </div>

        <div class="pm-stats">
          ❤️ ${productLikes} ${t('modal_likes', 'Likes')}
          <span aria-hidden="true">·</span>
          👁️ ${productViews} ${t('modal_views', 'Views')}
        </div>
      </div>
    </div>
  `;
  
  // Show modal
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden';
  
  // Close modal handlers
  const onKey = (e) => { if (e.key === 'Escape') closeModal(); };
  const closeModal = () => {
    modal.style.display = 'none';
    document.body.style.overflow = 'auto'; document.documentElement.style.overflow = '';
    document.removeEventListener('keydown', onKey);
  };
  document.addEventListener('keydown', onKey);

  document.getElementById('modalClose').onclick = closeModal;
  document.getElementById('modalOverlay').onclick = closeModal;
}

// Helper function to get seller's products
async function getSellerProducts(sellerId) {
  const { data } = await supabase
    .from('products')
    .select('id')
    .eq('seller_id', sellerId);
  
  return data ? data.map(p => p.id) : [];
}

// Global functions for modal actions
window.openChatWithSeller = function(sellerId, productId) {
  // Redirect to chat page with seller info
  window.location.href = `chat.html?seller=${sellerId}&product=${productId}`;
};

const favoritePending = new Set();
async function toggleModalFavorite(productId) {
  if (favoritePending.has(productId)) return;
  favoritePending.add(productId);
  const buttons = [...document.querySelectorAll('[data-save-product], [data-like-product]')];
  buttons.forEach(button => button.disabled = true);
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) { window.location.href = 'login.html?redirect=' + encodeURIComponent(window.location.href); return; }
    const saved = await isProductFavorited(user.id, productId);
    if (saved) await removeFromFavorites(user.id, productId);
    else await addToFavorites(user.id, productId);
    buttons.forEach(button => {
      button.classList.toggle('liked', !saved);
      button.setAttribute('aria-pressed', String(!saved));
      button.textContent = i18n.t(saved ? 'modal_like_product' : 'modal_unlike_product');
    });
  } catch (error) { await showInfoModal(error.message || i18n.t('favorite_update_failed'), i18n.t('admin_error')); }
  finally { buttons.forEach(button => button.disabled = false); favoritePending.delete(productId); }
}
window.toggleSaveProduct = toggleModalFavorite;
window.toggleLikeProduct = toggleModalFavorite;

// Import checkout modal
import { showCheckoutModal } from './checkout-modal.js';

// Use checkout modal for purchases
window.handlePurchase = async function(productId) {
  window.location.href = `orders.html?product=${encodeURIComponent(productId)}`;
};

window.handleReserve = async function(productId) {
  const event = new CustomEvent('reserveProduct', { detail: { productId } });
  document.dispatchEvent(event);
};
