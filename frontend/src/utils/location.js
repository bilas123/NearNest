// Gets current GPS coordinates and optionally syncs with backend when token is provided
export function getCurrentCoordinates(token) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error("Location is not supported by your browser."));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        if (token) {
          fetch("/api/users/location", {
            method: "PUT",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ latitude, longitude }),
          }).catch(() => {});
        }
        resolve({ latitude, longitude });
      },
      (err) => {
        if (err?.code === 1) {
          reject(new Error("Location permission was denied. Showing default listings instead."));
        } else if (err?.code === 3) {
          reject(new Error("Location request timed out. Please try again or browse default listings."));
        } else {
          reject(new Error("Unable to detect your location right now. Showing default listings."));
        }
      },
      { timeout: 8000, maximumAge: 60000 }
    );
  });
}

// Reverse geocode coordinates to a place name using OpenStreetMap
export async function getAddressFromCoords(lat, lon) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`, {
      headers: { "Accept-Language": "en" },
    });
    const data = await res.json();
    const a = data.address || {};
    const area = a.suburb || a.neighbourhood || a.road || a.residential || "";
    const city = a.city || a.town || a.county || a.state || "";
    return area && city ? `${area}, ${city}` : area || city || "Selected Pickup Area";
  } catch {
    return "Selected Pickup Area";
  }
}

// Calculate distance in km between two GPS coordinates using Haversine formula
export function getDistanceInKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const nLat1 = Number(lat1);
  const nLon1 = Number(lon1);
  const nLat2 = Number(lat2);
  const nLon2 = Number(lon2);
  if (![nLat1, nLon1, nLat2, nLon2].every(Number.isFinite)) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(nLat2 - nLat1);
  const dLon = toRad(nLon2 - nLon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(nLat1)) * Math.cos(toRad(nLat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Format distance for UI badges
export function formatDistance(km) {
  if (km == null || !Number.isFinite(Number(km))) return null;
  const numKm = Number(km);
  return numKm < 1 ? `${Math.round(numKm * 1000)} m away` : `${numKm.toFixed(1)} km away`;
}
