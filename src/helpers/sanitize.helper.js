const { parseJsonSafe } = require('../utils/json');

const maskPhone = (phone) => {
  if (!phone) return null;
  const str = String(phone);
  if (str.length <= 4) return '****';
  return `${str.slice(0, 3)}${'*'.repeat(Math.max(0, str.length - 6))}${str.slice(-3)}`;
};

const maskAadhaar = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length < 4) return 'XXXX-XXXX-XXXX';
  return `XXXX-XXXX-${digits.slice(-4)}`;
};

const maskUpi = (upi) => {
  if (!upi || !String(upi).includes('@')) return '****';
  const [handle, provider] = String(upi).split('@');
  const visible = handle.slice(0, Math.min(2, handle.length));
  return `${visible}${'*'.repeat(Math.max(2, handle.length - visible.length))}@${provider}`;
};

const sanitizeUser = (user, { includeContact = false } = {}) => {
  if (!user) return null;
  return {
    id: user.id,
    phone: includeContact ? user.phone : maskPhone(user.phone),
    name: user.name,
    email: includeContact ? user.email : null,
    photoUrl: user.photoUrl,
    role: user.role,
    trustLevel: user.trustLevel,
    status: user.status,
    language: user.language,
    ...(includeContact && { pointsBalance: user.pointsBalance ?? 0 }),
    createdAt: user.createdAt,
  };
};

const formatSpot = (spot, { includeSensitive = false } = {}) => {
  if (!spot) return null;
  const { ownershipProofUrl, ...publicFields } = spot;
  return {
    ...publicFields,
    ...(includeSensitive && { ownershipProofUrl }),
    photos: parseJsonSafe(spot.photos, []),
    rules: parseJsonSafe(spot.rules, []),
    ...(spot.host && { host: sanitizeUser(spot.host) }),
  };
};

module.exports = {
  maskPhone,
  maskAadhaar,
  maskUpi,
  sanitizeUser,
  formatSpot,
};
