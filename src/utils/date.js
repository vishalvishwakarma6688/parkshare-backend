const MS_PER_MINUTE = 60 * 1000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const addMinutes = (date, minutes) => new Date(new Date(date).getTime() + minutes * MS_PER_MINUTE);

const addHours = (date, hours) => new Date(new Date(date).getTime() + hours * MS_PER_HOUR);

const addDays = (date, days) => new Date(new Date(date).getTime() + days * MS_PER_DAY);

const diffInMinutes = (start, end) => (new Date(end).getTime() - new Date(start).getTime()) / MS_PER_MINUTE;

const diffInHours = (start, end) => (new Date(end).getTime() - new Date(start).getTime()) / MS_PER_HOUR;

const diffInDays = (start, end) => (new Date(end).getTime() - new Date(start).getTime()) / MS_PER_DAY;

const rangesOverlap = (startA, endA, startB, endB) =>
  new Date(startA) < new Date(endB) && new Date(endA) > new Date(startB);

const isExpired = (date) => new Date(date).getTime() <= Date.now();

const parseDurationToMs = (durationStr, fallbackMs = MS_PER_DAY * 30) => {
  const match = /^(\d+)(s|m|h|d)$/i.exec(String(durationStr).trim());
  if (!match) return fallbackMs;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  if (unit === 's') return value * 1000;
  if (unit === 'm') return value * MS_PER_MINUTE;
  if (unit === 'h') return value * MS_PER_HOUR;
  if (unit === 'd') return value * MS_PER_DAY;
  return fallbackMs;
};

module.exports = {
  MS_PER_MINUTE,
  MS_PER_HOUR,
  MS_PER_DAY,
  addMinutes,
  addHours,
  addDays,
  diffInMinutes,
  diffInHours,
  diffInDays,
  rangesOverlap,
  isExpired,
  parseDurationToMs,
};
