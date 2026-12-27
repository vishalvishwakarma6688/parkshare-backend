const parseTimeToMinutes = (hhmm) => {
  const [hours, minutes] = String(hhmm).split(':').map(Number);
  return hours * 60 + minutes;
};

/**
 * Checks whether a requested [startTime, endTime] window falls within the spot's
 * configured weekly availability schedule.
 * If a spot has NO availability rows configured, it is treated as always available.
 */
const isWithinWeeklyAvailability = (availabilitySlots = [], startTime, endTime) => {
  const activeSlots = availabilitySlots.filter((slot) => slot.isActive);
  if (activeSlots.length === 0) return true;

  const start = new Date(startTime);
  const end = new Date(endTime);

  // For multi-day bookings (daily/monthly), check each covered calendar day has an active slot
  const msDiff = end.getTime() - start.getTime();
  if (msDiff >= 24 * 60 * 60 * 1000) {
    const activeDays = new Set(activeSlots.map((slot) => slot.dayOfWeek));
    const cursor = new Date(start);
    for (let i = 0; i < 7 && cursor < end; i += 1) {
      if (!activeDays.has(cursor.getDay())) {
        return false;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return true;
  }

  // Same-day booking: ensure start/end minutes fit inside an active slot for that weekday
  const daySlots = activeSlots.filter((slot) => slot.dayOfWeek === start.getDay());
  if (daySlots.length === 0) return false;

  const startMin = start.getHours() * 60 + start.getMinutes();
  const endMin = end.getDay() === start.getDay() ? end.getHours() * 60 + end.getMinutes() : 24 * 60;

  return daySlots.some((slot) => {
    if (slot.validFrom && start < new Date(slot.validFrom)) return false;
    if (slot.validTo && end > new Date(slot.validTo)) return false;
    const slotStart = parseTimeToMinutes(slot.startTime);
    const slotEnd = parseTimeToMinutes(slot.endTime);
    return startMin >= slotStart && endMin <= slotEnd;
  });
};

module.exports = { isWithinWeeklyAvailability };
