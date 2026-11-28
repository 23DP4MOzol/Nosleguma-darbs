export function getDeliveryOptions(product = {}) {
  let metadata = {};
  try { metadata = JSON.parse(String(product.description || '').match(/<!--vendly-delivery:([\s\S]*?)-->/)?.[1] || '{}'); } catch {}
  const method = metadata.shipping_method || product.shipping_method || 'both';
  return { method: ['meetup','locker','both'].includes(method) ? method : 'both', packageSize: metadata.package_size || product.package_size || null };
}
