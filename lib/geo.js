// ============================================================
// geo.js — إحداثيات المدن وحساب المسافة (فلتر القرب)
// ============================================================

const CITIES = {
  'القاهرة': { lat: 30.0444, lng: 31.2357 },
  'الجيزة': { lat: 30.0131, lng: 31.2089 },
  'الإسكندرية': { lat: 31.2001, lng: 29.9187 },
  'المنصورة': { lat: 31.0409, lng: 31.3785 },
  'طنطا': { lat: 30.7865, lng: 31.0004 },
  'أسيوط': { lat: 27.1809, lng: 31.1837 },
  'الرياض': { lat: 24.7136, lng: 46.6753 },
  'جدة': { lat: 21.4858, lng: 39.1925 },
  'دبي': { lat: 25.2048, lng: 55.2708 },
  'عن بعد': { lat: 30.0444, lng: 31.2357 }
};

function distanceKm(a, b) {
  const R = 6371;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const lat1 = a.lat * Math.PI / 180;
  const lat2 = b.lat * Math.PI / 180;
  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function cityCoords(city) {
  return CITIES[city] || null;
}

function nearestCity(point) {
  let best = null;
  Object.keys(CITIES).forEach(function (name) {
    const d = distanceKm(point, CITIES[name]);
    if (!best || d < best.distance) best = { city: name, distance: d };
  });
  return best;
}

module.exports = { CITIES, distanceKm, cityCoords, nearestCity };
