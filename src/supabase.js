import { validateUpload } from './upload-validation.js';
// =======================================
// SUPABASE.JS - Initialization (v2 syntax)
// =======================================
import { createClient } from '@supabase/supabase-js';
import { validateListingData, getListingFeeForDuration } from './listing-utils.js';
import './auth-navigation.js';

// Get Supabase credentials from environment variables
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

// Validate that credentials are provided
if (!hasSupabaseConfig) {
  const missing = [];
  if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
  if (!supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');
  
  console.warn('Supabase is not configured:', missing.join(', '));
  console.warn('Set these in your deployment platform or .env file to enable backend actions.');
}

// Debug: Log which credentials are being used
console.log('Supabase URL configured:', !!supabaseUrl);
console.log('Supabase Anon Key configured:', !!supabaseAnonKey);

// Configure Supabase client for static hosting (Cloudflare Pages)
// This ensures session cookies are properly persisted and read
// A local placeholder keeps public pages renderable in development without
// pretending that backend actions are available.
export const supabase = createClient(
  supabaseUrl || 'http://127.0.0.1:54321',
  supabaseAnonKey || 'development-missing-supabase-key',
  {
  auth: {
    // Auto-refresh token before expiration (5 minutes before)
    autoRefreshToken: true,
    
    // Persist session in localStorage
    persistSession: true,
    
    // Detect session from URL (for email confirmation callbacks)
    detectSessionInUrl: true,
    
    // Storage option - use localStorage
    storage: typeof window !== 'undefined' ? window.localStorage : undefined
  }
  }
);

export { hasSupabaseConfig };


// ============================
// AUTH HELPERS
// ============================

// Get current user
export async function getCurrentUser() {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    return user;
  } catch (error) {
    // AuthSessionMissingError is expected for unauthenticated users
    if (error.name !== 'AuthSessionMissingError') {
      console.error('Error getting current user:', error);
    }
    return null;
  }
}

// Login user
export async function loginUser(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({ 
      email, 
      password 
    });
    if (error) throw error;
    return { user: data.user, session: data.session };
  } catch (error) {
    console.error('Login error:', error);
    return { error };
  }
}

// Register user
export async function registerUser(email, password, username) {
  try {
    // First, sign up the user
    const { data: authData, error: authError } = await supabase.auth.signUp({ 
      email, 
      password 
    });
    
    if (authError) throw authError;
    if (!authData.user) throw new Error('User creation failed');

    // Then, insert or update user record in "users" table
    const { error: insertError } = await supabase
      .from('users')
      .upsert({
        id: authData.user.id,
        email,
        username: username || email.split('@')[0],
        balance: 0.0,
        role: 'user',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'id'
      });

    if (insertError) {
      console.error('Error inserting user record:', insertError);
    }

    return { user: authData.user, session: authData.session };
  } catch (error) {
    console.error('Registration error:', error);
    return { error };
  }
}

// Logout user
export async function logoutUser() {
  try {
    const { error } = await supabase.auth.signOut();

    // Clear any app-specific fallback/session keys we use
    try {
      localStorage.removeItem('vendly_balance');
      localStorage.removeItem('vendly_fallback_session');
      localStorage.removeItem('supabase.auth');
    } catch (e) {
      // ignore if storage access fails
    }

    // Best-effort clear cookies for this origin
    try {
      if (typeof document !== 'undefined' && document.cookie) {
        document.cookie.split(';').forEach(c => {
          const name = c.split('=')[0].trim();
          // expire cookie for root path
          document.cookie = `${name}=;expires=${new Date(0).toUTCString()};path=/`;
          // also attempt without path
          document.cookie = `${name}=;expires=${new Date(0).toUTCString()}`;
        });
      }
    } catch (e) {
      // ignore cookie clear errors
    }

    return { error: error || null };
  } catch (error) {
    console.error('Logout error:', error);
    return { error };
  }
}

// Expose helpers for debugging in the browser console (best-effort)
try {
  if (typeof window !== 'undefined') {
    window.supabase = supabase;
    // define a safe callable wrapper that references the exported function
    window.logoutUser = async () => {
      try {
        return await logoutUser();
      } catch (e) {
        console.error('window.logoutUser error', e);
        return { error: e };
      }
    };
  }
} catch (e) {
  // ignore if window assignment fails in some environments
}

// ============================
// USER DATA HELPERS
// ============================

// Fetch user balance
export async function getBalance(userId) {
  try {
    const { data, error } = await supabase
      .from('my_account')
      .select('balance')
      .eq('id', userId)
      .single();
    
    if (error) throw error;
    return parseFloat(data?.balance || 0);
  } catch (error) {
    console.error('Error fetching balance:', error);
    throw error;
  }
}

// Update user balance
export async function updateBalance(userId, newBalance) {
   if (!Number.isFinite(Number(newBalance)) || Number(newBalance) < 0) throw new Error('Invalid balance');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('admin_balance', { user_id: userId, balance: Number(newBalance) });
 }

// Add balance (topup)
export async function addBalance(userId, amount) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { requestWalletOperation } = await import('./marketplace-api.js'); return requestWalletOperation('topup', amount);
 }

// ============================
// PRODUCT HELPERS
// ============================

// Fetch all products
export async function getProducts(limit = 100) {
  try {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    
    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching products:', error);
    return [];
  }
}

// Fetch single product by ID
export async function getProduct(productId) {
  try {
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .single();
    
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error fetching product:', error);
    return null;
  }
}

// Purchase product with escrow
export async function purchaseProduct(productId, userId) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('checkout', { product_id: productId, delivery_method: 'meetup' });
 }

// Reserve product
export async function reserveProduct(productId, userId) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('reserve', { product_id: productId });
 }

// Remove reservation
export async function removeReserve(productId, userId) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('unreserve', { product_id: productId });
 }

// List/Sell product with mandatory condition
export async function listProduct(productData, userId) {
  try {
    validateListingData(productData);
    // Validate mandatory condition field
    if (!productData.condition || productData.condition.trim() === '') {
      throw new Error('Product condition is mandatory and cannot be empty');
    }

    const validConditions = ['new', 'like_new', 'good', 'fair', 'poor'];
    if (!validConditions.includes(productData.condition.toLowerCase())) {
      throw new Error('Invalid condition. Must be one of: new, like_new, good, fair, poor');
    }

    const price = parseFloat(productData.price);
    // Listing fee: €0.50 per month of publication (1–3 months); enforced by a DB trigger
    const duration = Math.min(3, Math.max(1, parseInt(productData.duration, 10) || 1));
    const listingFee = getListingFeeForDuration(duration);

    // Insert product - match database schema
    const { data, error } = await supabase.from('products').insert([{
      seller_id: userId,
      name: productData.name,
      description: productData.description || '',
      price: price,
      category: productData.category || 'other',
      condition: productData.condition.toLowerCase(),
      location: productData.location || '',
      image_url: productData.image_url || '',
      image_urls: Array.isArray(productData.image_urls) ? productData.image_urls.slice(0, 5) : [],
      stock: productData.stock === undefined ? 1 : Number(productData.stock),
      listing_fee: listingFee,
        valid_until: new Date(Date.now() + (duration * 30 * 24 * 60 * 60 * 1000)).toISOString(),
      reserve_fee: parseFloat(productData.reserve_fee) || 0.20,
      is_reserved: false,
      weight_kg: parseFloat(productData.weight_kg) || null,
      seller_street: productData.seller_street || null,
      seller_city: productData.seller_city || null,
      seller_postal_code: productData.seller_postal_code || null,
      brand: productData.brand || null,
      color: productData.color || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }]).select();

    if (error) throw error;

    return data[0];
  } catch (error) {
    console.error('Error listing product:', error);
    throw error;
  }
}

// ============================
// TRANSACTION HELPERS
// ============================

// Fetch user transactions
export async function getUserTransactions(userId, limit = 20) {
  try {
    const { data, error } = await supabase
      .from('user_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching transactions:', error);
    return [];
  }
}

// Release escrow funds (buyer confirms receipt)
export async function releaseEscrow(orderId, userId) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('confirm', { order_id: orderId });
 }

// Dispute escrow (initiate dispute resolution)
export async function disputeEscrow(escrowId, userId, reason) {
  try {
    // Update escrow status to disputed
    const { error } = await supabase
      .from('user_transactions')
      .update({
        escrow_status: 'disputed',
        updated_at: new Date().toISOString()
      })
      .eq('escrow_id', escrowId)
      .eq('user_id', userId);

    if (error) throw error;

    // Create support ticket
    await supabase
      .from('support_tickets')
      .insert({
        user_id: userId,
        escrow_id: escrowId,
        issue_type: 'escrow_dispute',
        description: reason,
        status: 'open',
        created_at: new Date().toISOString()
      });

    return true;
  } catch (error) {
    console.error('Error disputing escrow:', error);
    throw error;
  }
}

// ============================
// REVIEWS AND RATINGS HELPERS
// ============================

// Calculate seller trust rating
export async function calculateSellerRating(sellerId) {
  try {
    const { data: reviews, error } = await supabase
      .from('reviews')
      .select('rating')
      .eq('seller_id', sellerId);

    if (error) throw error;

    if (!reviews || reviews.length === 0) return 0;

    const totalRating = reviews.reduce((sum, review) => sum + review.rating, 0);
    return totalRating / reviews.length;
  } catch (error) {
    console.error('Error calculating seller rating:', error);
    return 0;
  }
}

// Get seller reviews
export async function getSellerReviews(sellerId, limit = 10) {
  try {
    const { data, error } = await supabase
      .from('reviews')
      .select(`
        *,
        buyer:users!buyer_id(username),
        product:products(name)
      `)
      .eq('seller_id', sellerId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching seller reviews:', error);
    return [];
  }
}

// Submit review for completed transaction
export async function submitReview(buyerId, sellerId, productId, rating, comment = '') {
  try {
    const actor=await getCurrentUser();
    if(!actor||actor.id!==buyerId||buyerId===sellerId) throw new Error('Review authorization required');
    if(!Number.isInteger(Number(rating))||Number(rating)<1||Number(rating)>5||String(comment).length>2000) throw new Error('Invalid review');
    const {data: completed,error: orderError}=await supabase.from('orders').select('id').eq('buyer_id',buyerId).eq('seller_id',sellerId).eq('product_id',productId).eq('status','completed').eq('escrow_released',true).limit(1);
    if(orderError) throw orderError;
    if(!completed?.length) throw new Error('A completed purchase is required');

    // Insert review
    const { error } = await supabase
      .from('reviews')
      .insert({
        buyer_id: buyerId,
        seller_id: sellerId,
        product_id: productId,
        rating: parseInt(rating),
        comment,
        created_at: new Date().toISOString()
      });

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error submitting review:', error);
    throw error;
  }
}

// ============================
// LOGISTICS AND ORDERS HELPERS
// ============================

// Get available logistics providers (Baltic region)
export function getLogisticsProviders() {
  return [
    { id: 'omniva', name: 'Omniva', description: 'Latvia\'s largest postal service' },
    { id: 'dpd', name: 'DPD', description: 'International courier service' },
    { id: 'lietuvas_pastas', name: 'Lietuvos Paštas', description: 'Lithuanian postal service' },
    { id: 'latvijas_pasts', name: 'Latvijas Pasts', description: 'Latvian state postal service' },
    { id: 'venipak', name: 'Venipak', description: 'Baltic region courier' }
  ];
}

// Get shipping estimate for provider
export async function getShippingEstimate(productLocation, shippingAddress, provider, weight = 1.0) {
  try {
    const baseCost = await calculateShippingCost(productLocation, shippingAddress, provider);

    // Add weight-based surcharge
    const logisticsProviders = {
      omniva: { weightMultiplier: 0.5 },
      dpd: { weightMultiplier: 0.6 },
      lietuvos_pastas: { weightMultiplier: 0.4 },
      latvijas_pasts: { weightMultiplier: 0.45 },
      venipak: { weightMultiplier: 0.7 }
    };

    const providerData = logisticsProviders[provider] || logisticsProviders.omniva;
    const weightSurcharge = providerData.weightMultiplier * (weight - 1.0); // Base 1kg included
    const totalCost = baseCost + Math.max(0, weightSurcharge);

    // Estimate delivery time
    const productCountry = extractCountry(productLocation);
    const shippingCountry = extractCountry(shippingAddress);
    const isLocal = productCountry === shippingCountry && productCountry === 'latvia';

    const deliveryDays = isLocal ? 2 : 5; // 2 days local, 5 days international

    return {
      provider: provider,
      cost: Math.round(totalCost * 100) / 100,
      estimatedDays: deliveryDays,
      currency: 'EUR'
    };
  } catch (error) {
    console.error('Error getting shipping estimate:', error);
    return {
      provider: provider,
      cost: 5.00,
      estimatedDays: 3,
      currency: 'EUR'
    };
  }
}

// Create order with shipping address and logistics provider
export async function createOrder(productId, buyerId, shippingAddress, logisticsProvider = 'omniva') {
  try {
    // Get product details
    const product = await getProduct(productId);
    if (!product) throw new Error('Product not found');

    // Check if buyer has completed purchase (escrow released)
    const { data: transaction, error: txError } = await supabase
      .from('user_transactions')
      .select('*')
      .eq('user_id', buyerId)
      .eq('reference_id', productId)
      .eq('escrow_status', 'released')
      .single();

    if (txError || !transaction) throw new Error('No completed purchase found for this product');

    // Create order
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        product_id: productId,
        buyer_id: buyerId,
        seller_id: product.seller_id,
        shipping_address: shippingAddress,
        order_status: 'pending',
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (orderError) throw orderError;

    // Calculate shipping based on product location, shipping address, and provider
    const shippingCost = await calculateShippingCost(product.location, shippingAddress, logisticsProvider);

    // Update order with shipping cost and provider info
    await supabase
      .from('orders')
      .update({
        shipping_cost: shippingCost,
        updated_at: new Date().toISOString()
      })
      .eq('id', order.id);

    return { ...order, shipping_cost: shippingCost, logistics_provider: logisticsProvider };
  } catch (error) {
    console.error('Error creating order:', error);
    throw error;
  }
}

// Calculate shipping cost based on location and logistics provider
export async function calculateShippingCost(productLocation, shippingAddress, provider = 'omniva') {
  try {
    // Latvian logistics providers with realistic pricing
    const logisticsProviders = {
      omniva: {
        name: 'Omniva',
        baseRate: 3.50,
        localMultiplier: 1.0,
        internationalMultiplier: 2.5,
        weightMultiplier: 0.5
      },
      dpd: {
        name: 'DPD',
        baseRate: 4.20,
        localMultiplier: 1.2,
        internationalMultiplier: 3.0,
        weightMultiplier: 0.6
      },
      lietuvos_pastas: {
        name: 'Lietuvos Paštas',
        baseRate: 3.00,
        localMultiplier: 0.9,
        internationalMultiplier: 2.2,
        weightMultiplier: 0.4
      },
      latvijas_pasts: {
        name: 'Latvijas Pasts',
        baseRate: 3.80,
        localMultiplier: 1.1,
        internationalMultiplier: 2.8,
        weightMultiplier: 0.45
      },
      venipak: {
        name: 'Venipak',
        baseRate: 4.50,
        localMultiplier: 1.3,
        internationalMultiplier: 3.2,
        weightMultiplier: 0.7
      }
    };

    const selectedProvider = logisticsProviders[provider] || logisticsProviders.omniva;

    // Extract countries for distance calculation
    const productCountry = extractCountry(productLocation);
    const shippingCountry = extractCountry(shippingAddress);

    // Determine if local or international
    const isLocal = productCountry === shippingCountry && productCountry === 'latvia';

    // Calculate base cost
    let shippingCost = selectedProvider.baseRate;

    if (isLocal) {
      shippingCost *= selectedProvider.localMultiplier;
    } else {
      shippingCost *= selectedProvider.internationalMultiplier;
    }

    // Add weight consideration (simplified - assume standard package)
    shippingCost += selectedProvider.weightMultiplier * 1.0; // 1kg base

    // Round to 2 decimal places
    return Math.round(shippingCost * 100) / 100;
  } catch (error) {
    console.error('Error calculating shipping cost:', error);
    return 5.00; // Default fallback cost
  }
}

// Helper function to extract country from address
function extractCountry(address) {
  if (!address) return '';
  // Simple extraction - in real app, use proper geocoding
  const parts = address.split(',');
  const lastPart = parts[parts.length - 1].trim().toLowerCase();

  // Map common country names to standardized format
  const countryMap = {
    'latvia': 'latvia',
    'latvija': 'latvia',
    'lithuania': 'lithuania',
    'lietuva': 'lithuania',
    'estonia': 'estonia',
    'eesti': 'estonia',
    'lv': 'latvia',
    'lt': 'lithuania',
    'ee': 'estonia'
  };

  return countryMap[lastPart] || lastPart;
}

// Update order status
export async function updateOrderStatus(orderId, status, userId) {
   const actor = await getCurrentUser(); if (!actor || actor.id !== userId) throw new Error('Authentication required');
   const { marketplaceAction } = await import('./marketplace-api.js'); return marketplaceAction('status', { order_id: orderId, status });
 }

// Get user orders
export async function getUserOrders(userId) {
  try {
    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        product:products(*),
        buyer:users!buyer_id(username),
        seller:users!seller_id(username)
      `)
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching user orders:', error);
    return [];
  }
}

// ============================
// DISPUTE RESOLUTION HELPERS
// ============================

// Create support ticket
export async function createSupportTicket(userId, issueType, description, relatedId = null) {
  try {
    const { data, error } = await supabase
      .from('support_tickets')
      .insert({
        user_id: userId,
        issue_type: issueType,
        description: description,
        related_id: relatedId,
        status: 'open',
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error creating support ticket:', error);
    throw error;
  }
}

// Get user support tickets
export async function getUserSupportTickets(userId) {
  try {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching support tickets:', error);
    return [];
  }
}

// Update support ticket status (admin only)
export async function updateSupportTicketStatus(ticketId, status, adminId) {
  try {
    const { error } = await supabase
      .from('support_tickets')
      .update({
        status: status,
        updated_at: new Date().toISOString()
      })
      .eq('id', ticketId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error updating support ticket:', error);
    throw error;
  }
}

// Create or get chat session for dispute resolution
export async function getOrCreateDisputeChat(ticketId, userId, adminId = null) {
  try {
    // Check if chat session already exists for this ticket
    const { data: existing, error: fetchError } = await supabase
      .from('chat_sessions')
      .select('*')
      .eq('ticket_id', ticketId)
      .single();

    if (existing) return existing;

    // Create new chat session
    const { data: newSession, error: insertError } = await supabase
      .from('chat_sessions')
      .insert({
        ticket_id: ticketId,
        user_id: userId,
        admin_id: adminId,
        status: 'active',
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (insertError) throw insertError;
    return newSession;
  } catch (error) {
    console.error('Error getting/creating dispute chat:', error);
    throw error;
  }
}

// Send message in dispute chat
export async function sendDisputeMessage(sessionId, senderId, content, messageType = 'text') {
  try {
    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        session_id: sessionId,
        sender_id: senderId,
        content: content,
        message_type: messageType,
        is_read: false,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;

    // Update session last activity
    await supabase
      .from('chat_sessions')
      .update({
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', sessionId);

    return data;
  } catch (error) {
    console.error('Error sending dispute message:', error);
    throw error;
  }
}

// Get messages for dispute chat session
export async function getDisputeMessages(sessionId, limit = 50) {
  try {
    const { data, error } = await supabase
      .from('chat_messages')
      .select(`
        *,
        sender:users(username)
      `)
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching dispute messages:', error);
    return [];
  }
}

// Resolve dispute (admin action)
export async function resolveDispute(ticketId, resolution, adminId) {
  try {
    // Update ticket status
    await supabase
      .from('support_tickets')
      .update({
        status: 'resolved',
        resolution: resolution,
        resolved_by: adminId,
        resolved_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', ticketId);

    // Close chat session
    await supabase
      .from('chat_sessions')
      .update({
        status: 'closed',
        updated_at: new Date().toISOString()
      })
      .eq('ticket_id', ticketId);

    return true;
  } catch (error) {
    console.error('Error resolving dispute:', error);
    throw error;
  }
}

// ============================
// MESSAGING HELPERS
// ============================

// Get or create conversation
// Handles: null productId, swapped buyer/seller roles, returns full join data
export async function getOrCreateConversation(productId, currentUserId, otherUserId) {
  try {
    const selectFields = '*, product:products(id,name), buyer:users!buyer_id(id,username), seller:users!seller_id(id,username)';

    // First: try to find ANY existing conversation between these two users (regardless of product).
    // This avoids creating duplicate conversations per-product.
    const { data: existing, error: fetchError } = await supabase
      .from('conversations')
      .select(selectFields)
      .or(`and(buyer_id.eq.${currentUserId},seller_id.eq.${otherUserId}),and(buyer_id.eq.${otherUserId},seller_id.eq.${currentUserId})`)
      .order('last_message_at', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle();

    if (fetchError && fetchError.code !== 'PGRST116') throw fetchError;

    if (existing) {
      // If we have a product context and the existing conversation doesn't, update it
      if (productId && !existing.product_id) {
        await supabase
          .from('conversations')
          .update({ product_id: productId, updated_at: new Date().toISOString() })
          .eq('id', existing.id);
        // Re-fetch with updated product join
        const { data: updated } = await supabase
          .from('conversations')
          .select(selectFields)
          .eq('id', existing.id)
          .single();
        return updated || existing;
      }
      return existing;
    }

    // Create new conversation
    const insertPayload = {
      buyer_id: currentUserId,
      seller_id: otherUserId,
      status: 'active',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    if (productId) insertPayload.product_id = productId;

    const { data: newConv, error: insertError } = await supabase
      .from('conversations')
      .insert(insertPayload)
      .select(selectFields)
      .single();

    if (insertError) throw insertError;
    return newConv;
  } catch (error) {
    console.error('Error getting/creating conversation:', error);
    throw error;
  }
}

// Send message
export async function sendMessage(conversationId, senderId, content, messageType = 'text') {
  try {
    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: senderId,
        content,
        message_type: messageType,
        is_read: false,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;

    // Update conversation last_message_at
    await supabase
      .from('conversations')
      .update({
        last_message_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', conversationId);

    return data;
  } catch (error) {
    console.error('Error sending message:', error);
    throw error;
  }
}

// Get messages for conversation
export async function getMessages(conversationId, limit = 50) {
  try {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching messages:', error);
    return [];
  }
}

// Get user conversations
export async function getUserConversations(userId) {
  try {
    const { data, error } = await supabase
      .from('conversations')
      .select(`
        *,
        product:products(*),
        buyer:users!buyer_id(id,username,avatar_url),
        seller:users!seller_id(id,username,avatar_url)
      `)
      .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
      .order('last_message_at', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error fetching conversations:', error);
    return [];
  }
}

// ============================
// PRODUCT MANAGEMENT (EDIT/DELETE)
// ============================

// Check if user can manage product (is owner or admin)
export async function canManageProduct(productId, userId) {
  try {
    const actor = await getCurrentUser();
    if (!actor || actor.id !== userId) return { canManage: false };
    // Get user role
    const { data: userData } = await supabase
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();
    
    // Admin can manage any product
    if (userData?.role === 'admin') {
      return { canManage: true, isAdmin: true };
    }
    
    // Check if user is the product owner
    const { data: product } = await supabase
      .from('products')
      .select('seller_id')
      .eq('id', productId)
      .single();
    
    if (product?.seller_id === userId) {
      return { canManage: true, isOwner: true };
    }
    
    return { canManage: false };
  } catch (error) {
    console.error('Error checking product management permissions:', error);
    return { canManage: false };
  }
}

// Delete product
export async function deleteProduct(productId, userId) {
  try {
    // Check permissions
    const permissions = await canManageProduct(productId, userId);
    if (!permissions.canManage) {
      throw new Error('You do not have permission to delete this product');
    }
    
    // Delete the product
    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', productId).select('id').single();
    
    if (error) throw error;
    return { success: true };
  } catch (error) {
    console.error('Error deleting product:', error);
    throw error;
  }
}

// Update product
export async function updateProduct(productId, userId, productData) {
  try {
    validateListingData(productData);
    // Check permissions
    const permissions = await canManageProduct(productId, userId);
    if (!permissions.canManage) {
      throw new Error('You do not have permission to edit this product');
    }
    
    // Validate condition if provided
    if (productData.condition) {
      const validConditions = ['new', 'like_new', 'good', 'fair', 'poor'];
      if (!validConditions.includes(productData.condition.toLowerCase())) {
        throw new Error('Invalid condition. Must be one of: new, like_new, good, fair, poor');
      }
    }
    
    // Build update object
    const updateData = {
      updated_at: new Date().toISOString()
    };
    
    // Handle price reduction - set original_price if price is being reduced
    if (productData.price !== undefined) {
      const newPrice = parseFloat(productData.price);
      // Get current product to check if price is being reduced
      const { data: currentProduct } = await supabase
        .from('products')
        .select('price, original_price')
        .eq('id', productId)
        .single();

      if (currentProduct && newPrice < currentProduct.price) {
        // Price is being reduced, set original_price if not already set
        if (!currentProduct.original_price) {
          updateData.original_price = currentProduct.price;
        }
        // Keep existing original_price if already set
      }
      updateData.price = newPrice;
    }

    // Only include other fields that are provided
    if (productData.name !== undefined) updateData.name = productData.name;
    if (productData.description !== undefined) updateData.description = productData.description;
    if (productData.category !== undefined) updateData.category = productData.category.toLowerCase();
    if (productData.condition !== undefined) updateData.condition = productData.condition.toLowerCase();
    if (productData.location !== undefined) updateData.location = productData.location;
    if (productData.image_url !== undefined) updateData.image_url = productData.image_url;
    if (Array.isArray(productData.image_urls) && productData.image_urls.length) updateData.image_urls = productData.image_urls.slice(0, 5);
    if (productData.stock !== undefined) updateData.stock = parseInt(productData.stock);
    if (productData.brand !== undefined) updateData.brand = productData.brand;
    if (productData.color !== undefined) updateData.color = productData.color;
    if (productData.seller_city !== undefined) updateData.seller_city = productData.seller_city;
    
    // Update the product
    const { data, error } = await supabase
      .from('products')
      .update(updateData)
      .eq('id', productId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error updating product:', error);
    throw error;
  }
}

// Get user's role
export async function getUserRole(userId) {
  try {
    const { data, error } = await supabase
      .from('users')
      .select('role')
      .eq('id', userId)
      .single();
    
    if (error) throw error;
    return data?.role || 'user';
  } catch (error) {
    console.error('Error getting user role:', error);
    return 'user';
  }
}

export async function renewProductListing(productId, userId, durationMonths = 1) {
  const duration = Number(durationMonths);
  if (![1, 2, 3].includes(duration)) throw new Error('Listing duration must be 1, 2 or 3 months');
  const actor = await getCurrentUser();
  if (!actor || actor.id !== userId) throw new Error('Authentication required');
  const { marketplaceAction } = await import('./marketplace-api.js');
  const result = await marketplaceAction('renew', { product_id: productId, duration });
  return result.product;
}

// ============================
// USER PROFILE MANAGEMENT
// ============================

// Update user profile
export async function updateUserProfile(userId, profileData) {
  try {
    const updateData = {
      updated_at: new Date().toISOString()
    };
    
    if (profileData.username !== undefined) updateData.username = profileData.username;
    if (profileData.avatar_url !== undefined) updateData.avatar_url = profileData.avatar_url;
    if (profileData.bio !== undefined) updateData.bio = profileData.bio;
    if (profileData.what_i_sell !== undefined) updateData.what_i_sell = profileData.what_i_sell;
    
    const { data, error } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', userId)
      .select('id, username, avatar_url, bio, what_i_sell, created_at')
      .single();
    
    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error updating user profile:', error);
    throw error;
  }
}

// Get user profile
export async function getUserProfile(userId) {
  try {
    const { data, error } = await supabase
      .from('my_account')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error getting user profile:', error);
    return null;
  }
}

// ============================
// FAVORITES HELPERS
// ============================

// Add product to favorites
export async function addToFavorites(userId, productId) {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .insert({
        user_id: userId,
        product_id: productId,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  } catch (error) {
    console.error('Error adding to favorites:', error);
    // If table doesn't exist, throw a more user-friendly error
    if (error.message.includes('relation "public.favorites" does not exist')) {
      throw new Error('Favorites functionality is not available yet. Please contact support.');
    }
    throw error;
  }
}

// Remove product from favorites
export async function removeFromFavorites(userId, productId) {
  try {
    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('product_id', productId);

    if (error) throw error;
    return true;
  } catch (error) {
    console.error('Error removing from favorites:', error);
    // If table doesn't exist, throw a more user-friendly error
    if (error.message.includes('relation "public.favorites" does not exist')) {
      throw new Error('Favorites functionality is not available yet. Please contact support.');
    }
    throw error;
  }
}

// Check if product is favorited by user
export async function isProductFavorited(userId, productId) {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .select('id')
      .eq('user_id', userId)
      .eq('product_id', productId)
      .maybeSingle();

    if (error) throw error; // PGRST116 is "not found"
    return !!data;
  } catch (error) {
    console.error('Error checking favorite status:', error);
    throw error;
  }
}

// Get user's favorite products
export async function getUserFavorites(userId, limit = 100) {
  try {
    const { data, error } = await supabase
      .from('favorites')
      .select(`
        product_id,
        created_at,
        products (
          *,
          seller:users!seller_id(username, avatar_url)
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  } catch (error) {
    console.error('Error getting user favorites:', error);
    // If table doesn't exist, return empty array
    if (error.message.includes('relation "public.favorites" does not exist')) {
      return [];
    }
    return [];
  }
}

// ============================
// IMAGE UPLOAD HELPERS
// ============================

// Upload image to Supabase storage
export async function uploadImage(file, userId, folder = 'products') {
  try {
    // Create unique filename
    const actor = await getCurrentUser();
    if (!actor || actor.id !== userId) throw new Error('Authentication required');
    if (!['products','avatars','chat'].includes(folder)) throw new Error('Invalid upload folder');
    const fileExt = validateUpload(file, folder);
    const filePath = `${folder}/${actor.id}/${crypto.randomUUID()}.${fileExt}`;

    // Upload file
    const { data, error } = await supabase.storage
      .from('images')
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (error) throw error;

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from('images')
      .getPublicUrl(filePath);

    return publicUrl;
  } catch (error) {
    console.error('Error uploading image:', error);
    throw error;
  }
}

// Upload avatar image
export async function uploadAvatar(file, userId) {
  return uploadImage(file, userId, 'avatars');
}
