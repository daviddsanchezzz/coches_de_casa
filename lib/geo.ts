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
