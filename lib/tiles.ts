import L from "leaflet";

// Mapa base de OpenStreetMap (sin clave). En pantallas retina pide teselas de un nivel más
// y las muestra a mitad de tamaño, así se ve nítido sin depender de ningún servicio de pago.
export function baseMap(el: HTMLElement, opts: L.MapOptions = {}) {
  const m = L.map(el, { zoomControl: false, attributionControl: false, maxZoom: 20, ...opts });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxNativeZoom: 19,
    maxZoom: 20,
    detectRetina: true,
    attribution: "© OpenStreetMap",
  }).addTo(m);
  L.control.attribution({ prefix: false, position: "bottomleft" }).addTo(m);
  return m;
}
