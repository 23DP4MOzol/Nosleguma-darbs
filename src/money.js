export function parseMoney(value) {
  if (!['number','string'].includes(typeof value)) throw new RangeError('Invalid amount');
  if (typeof value === 'string' && !/^\d+(?:\.\d{1,2})?$/.test(value.trim())) throw new RangeError('Invalid amount');
  const amount=Number(value);
  if (!Number.isFinite(amount)||amount<=0||amount>10000||Math.abs(amount*100-Math.round(amount*100))>1e-7) throw new RangeError('Invalid amount');
  return Math.round(amount*100)/100;
}
