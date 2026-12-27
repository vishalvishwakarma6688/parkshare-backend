const EARTH_RADIUS_KM = 6371;

const toRadians = (degrees) => (degrees * Math.PI) / 180;

/**
 * Calculates great-circle distance in kilometers between two lat/lng points.
 */
const haversineDistanceKm = (lat1, lng1, lat2, lng2) => {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
};

/**
 * Computes an indexed lat/lng bounding box for fast SQLite pre-filtering
 * before applying exact Haversine distance sorting.
 */
const getBoundingBox = (lat, lng, radiusKm) => {
  const latDelta = radiusKm / 111.32;
  const cosLat = Math.max(Math.cos(toRadians(lat)), 0.0001);
  const lngDelta = radiusKm / (111.32 * cosLat);

  return {
    minLat: lat - latDelta,
    maxLat: lat + latDelta,
    minLng: lng - lngDelta,
    maxLng: lng + lngDelta,
  };
};

module.exports = {
  haversineDistanceKm,
  getBoundingBox,
};
