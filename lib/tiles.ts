import L from "leaflet";

// Mapa base nítido (CARTO Voyager, con teselas @2x para pantallas retina) sobre datos de OpenStreetMap.
export function baseMap(el: HTMLElement, opts: L.MapOptions = {}) {
  const m = L.map(el, { zoomControl: false, attributionControl: false, ...opts });
  L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png", {
    subdomains: "abcd",
    maxZoom: 19,
    attribution: "© OpenStreetMap · © CARTO",
  }).addTo(m);
  L.control.attribution({ prefix: false, position: "bottomleft" }).addTo(m);
  return m;
}
