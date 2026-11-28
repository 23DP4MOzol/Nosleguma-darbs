// Product Modal Functionality
import { supabase, addToFavorites, removeFromFavorites, isProductFavorited } from './supabase.js';
import { NO_IMAGE } from './placeholder.js';
import { showInfoModal } from './ui/modal.js';
import { i18n } from './i18n.js';
import { parseProductAttrs, getCategoryDisplayName, renderAttrBadges } from './category-fields.js';
import { formatListingPrice, getListingExpiryInfo } from './listing-utils.js';
import { escapeHtml } from './html.js';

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
  const price = formatListingPrice(product.price);
  const { description: cleanDescription, attrs } = parseProductAttrs(product.description || '');
  const categoryLabel = getCategoryDisplayName(product.category, i18n.lang);
  const expiry = getListingExpiryInfo(product.valid_until);
  const attrBadges = renderAttrBadges(product.category, attrs);
  
  modalBody.innerHTML = `
    <div class="modal-product-grid">
      <div>
        <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(product.name)}" class="modal-product-image">
      </div>
      
      <div class="modal-product-info">
        <h1>${escapeHtml(product.name)}</h1>
        <div class="modal-product-price">€${price}</div>
        
        <div class="modal-product-meta">
          <span class="modal-badge" style="background: #ccfbf1; color: #115e59;">
            ${conditionEmoji[product.condition] || '📦'} ${conditionText}
          </span>
          <span class="modal-badge" style="background: #fef3c7; color: #92400e;">
              📍 ${escapeHtml(product.location || 'Not specified')}
          </span>
          <span class="modal-badge" style="background: #ecfeff; color: #155e75;">
            📦 ${categoryLabel || 'other'}
          </span>
          ${product.stock > 0 
            ? `<span class="modal-badge" style="background: #d1fae5; color: #065f46;">✓ ${product.stock} ${i18n.t('in_stock_label')}</span>`
            : `<span class="modal-badge" style="background: #fee2e2; color: #991b1b;">✗ ${i18n.t('out_of_stock_label')}</span>`
          }
        </div>
        
        <div class="modal-description">
          ${expiry.hasExpiry ? `<p style="margin:0 0 0.75rem 0; font-size:0.875rem; font-weight:700; color:${expiry.isExpired ? '#ef4444' : '#0d9488'};">${expiry.isExpired ? i18n.t('listing_expired') : `${i18n.t('listing_time_remaining')}: ${expiry.shortLabel}`}</p>` : ''}
          ${attrBadges ? `<div style="display:flex; flex-wrap:wrap; gap:0.35rem; margin:0 0 0.75rem 0;">${attrBadges}</div>` : ''}
          <h3 style="margin-bottom: 0.75rem; font-size: 1.125rem;">${i18n.t('modal_description')}</h3>
          <p>${escapeHtml(cleanDescription || i18n.t('no_description'))}</p>
        </div>
        
        <!-- Product Stats -->
        <div class="modal-stats">
          <div class="modal-stat">
            <div class="modal-stat-value">❤️ ${productLikes}</div>
            <div class="modal-stat-label">${i18n.t('modal_likes')}</div>
          </div>
          <div class="modal-stat">
            <div class="modal-stat-value">🔖 ${productSaves}</div>
            <div class="modal-stat-label">Saved</div>
          </div>
          <div class="modal-stat">
            <div class="modal-stat-value">👁 ${productViews}</div>
            <div class="modal-stat-label">Views</div>
          </div>
        </div>
      </div>
    </div>
    
    <!-- Seller Information -->
    <div class="modal-seller-card">
      <div class="modal-seller-header">
        <div class="modal-seller-avatar">
          ${sellerData?.username ? sellerData.username.charAt(0).toUpperCase() : '?'}
        </div>
        <div class="modal-seller-info">
            <h3>${escapeHtml(sellerData?.username || i18n.t('unknown_seller'))}</h3>
          <div class="modal-seller-rating">
            ${'⭐'.repeat(Math.floor(sellerRating))} ${sellerRating}/5 (${sellerReviews} reviews)
          </div>
          <div style="font-size: 0.875rem; color: var(--muted); margin-top: 0.25rem;">
            ${i18n.t('modal_member_since')} ${sellerData?.created_at ? new Date(sellerData.created_at).toLocaleDateString() : 'N/A'}
          </div>
        </div>
      </div>
      
      ${sellerData ? `
        <button class="modal-btn modal-btn-secondary" style="width: 100%;" onclick="openChatWithSeller('${product.seller_id}', '${product.id}')">
          💬 Chat with Seller
        </button>
      ` : ''}
    </div>
    
    <!-- Action Buttons -->
    <div class="modal-actions">
      <button class="modal-btn modal-btn-secondary" data-save-product onclick="toggleSaveProduct('${product.id}')">
        🔖 Save for Later
      </button>
      <button class="modal-btn modal-btn-secondary" data-like-product onclick="toggleLikeProduct('${product.id}')">
        ❤️ ${i18n.t('modal_like_product')}
      </button>
      ${(product.stock > 0 && !product.is_reserved && (!activeUser || product.seller_id !== activeUser.id)) ? `
        <button class="modal-btn modal-btn-secondary" onclick="handleReserve('${product.id}')">
          🛒 Reserve (€0.20)
        </button>
        <button class="modal-btn modal-btn-primary" onclick="handlePurchase('${product.id}')">
          🛒 ${i18n.t('buyNow')} - €${price}
        </button>
        ` : ''}
    </div>
  `;
  
  // Show modal
  modal.style.display = 'flex';
  document.body.style.overflow = 'hidden'; document.documentElement.style.overflow = 'hidden';
  
  // Close modal handlers
  const closeModal = () => {
    modal.style.display = 'none';
    document.body.style.overflow = 'auto'; document.documentElement.style.overflow = '';
  };
  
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
