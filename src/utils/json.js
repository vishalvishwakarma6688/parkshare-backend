const parseJsonSafe = (value, fallback = null) => {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const stringifyJsonSafe = (value, fallback = '[]') => {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return fallback;
  }
};

const roundMoney = (amount) => Math.round((Number(amount) + Number.EPSILON) * 100) / 100;

module.exports = {
  parseJsonSafe,
  stringifyJsonSafe,
  roundMoney,
};
