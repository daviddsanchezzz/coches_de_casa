// Direccion aproximada a partir de coordenadas (OpenStreetMap Nominatim, gratis).
export async function reverseGeocode(lat: number, lng: number): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&accept-language=es&lat=${lat}&lon=${lng}`,
      { signal: ctrl.signal },
    );
    clearTimeout(t);
    const j = await r.json();
    const a = j.address ?? {};
    const road = a.road || a.pedestrian || a.footway || a.path;
    if (!road) return null;
    return a.house_number ? `${road} ${a.house_number}` : road;
  } catch {
    return null;
  }
}

export type Pt = { lat: number; lng: number };

export function meters(a: Pt, b: Pt) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export const far = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
export const walk = (m: number) => {
  const min = Math.max(1, Math.round(m / 80));
  return min <= 45 ? `${min} min a pie` : "";
};
