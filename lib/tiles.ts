import L from "leaflet";

export type MapKind = "street" | "sat";
export type CcMap = L.Map & { kind: MapKind; setKind: (k: MapKind) => void };

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
const KEY = "cc_map";

export const savedKind = (): MapKind => {
  try {
    return localStorage.getItem(KEY) === "sat" ? "sat" : "street";
  } catch {
    return "street";
  }
};

// Mapas de Esri (sin clave): calles a todo color o satélite con nombres de calles encima.
// En pantallas retina pide teselas de un nivel más y las muestra más pequeñas, para que se vea nítido.
export function baseMap(el: HTMLElement, opts: L.MapOptions = {}): CcMap {
  const m = L.map(el, { zoomControl: false, attributionControl: false, maxZoom: 20, ...opts }) as CcMap;
  const t = (path: string, o: L.TileLayerOptions = {}) =>
    L.tileLayer(`${ESRI}/${path}/MapServer/tile/{z}/{y}/{x}`, { maxNativeZoom: 19, maxZoom: 20, detectRetina: true, ...o });
  const street = t("World_Street_Map", { attribution: "Esri, HERE, Garmin, © OpenStreetMap" });
  const sat = L.layerGroup([
    t("World_Imagery", { attribution: "Esri, Maxar, Earthstar Geographics" }),
    t("Reference/World_Transportation", { opacity: 0.9 }),
    t("Reference/World_Boundaries_and_Places"),
  ]);
  m.kind = savedKind();
  (m.kind === "sat" ? sat : street).addTo(m);
  m.setKind = (k: MapKind) => {
    if (k === m.kind) return;
    (m.kind === "sat" ? sat : street).remove();
    (k === "sat" ? sat : street).addTo(m);
    m.kind = k;
    try {
      localStorage.setItem(KEY, k);
    } catch {}
  };
  L.control.attribution({ prefix: false, position: "bottomleft" }).addTo(m);
  return m;
}
