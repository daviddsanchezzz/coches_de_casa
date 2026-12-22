"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { baseMap, type CcMap, type MapKind } from "@/lib/tiles";

export type Pin = { id: string; name: string; lat: number; lng: number; color?: string; logo?: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const safeColor = (c?: string) => (c && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : "#E4572E");
const safeLogo = (l?: string | null) => (l && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(l) ? l : null);

function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const far = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace(".", ",")} km`);
const walk = (m: number) => {
  const min = Math.max(1, Math.round(m / 80));
  return min <= 45 ? `${min} min a pie` : "";
};

export default function CarMap({ pins }: { pins: Pin[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<CcMap | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");
  const [kind, setKind] = useState<MapKind>("street");
  const key = useMemo(() => JSON.stringify(pins), [pins]);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = baseMap(el.current, { scrollWheelZoom: false, zoomSnap: 0.5 }).setView([40.4, -3.7], 6);
    map.current = m;
    setKind(m.kind);
    layer.current = L.layerGroup().addTo(m);
    meLayer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
      layer.current = null;
      meLayer.current = null;
    };
  }, []);

  const fit = (withMe: { lat: number; lng: number } | null) => {
    const m = map.current;
    if (!m) return;
    const pts: [number, number][] = pins.map((p) => [p.lat, p.lng]);
    if (withMe) pts.push([withMe.lat, withMe.lng]);
    if (pts.length === 1) m.setView(pts[0], 17.5);
    else if (pts.length > 1) m.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [50, 80], paddingBottomRight: [70, 40], maxZoom: 18 });
  };

  useEffect(() => {
    const m = map.current;
    const l = layer.current;
    if (!m || !l) return;
    l.clearLayers();
    pins.forEach((p) => {
      const logo = safeLogo(p.logo);
      const html = `<div class="mk"><span class="mk-name">${esc(p.name)}</span><span class="mk-pin" style="background:${safeColor(p.color)}"><span class="mk-in">${logo ? `<img src="${logo}" alt="">` : ""}</span></span></div>`;
      L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "mkwrap", html, iconSize: [0, 0] }), keyboard: false }).addTo(l);
    });
    fit(me);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function locate() {
    if (!navigator.geolocation) return setNote("Este móvil no permite saber la ubicación.");
    setLocating(true);
    setNote("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setMe(p);
        meLayer.current?.clearLayers();
        L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "mkwrap", html: '<span class="me-dot"></span>', iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(meLayer.current!);
        fit(p);
      },
      () => {
        setLocating(false);
        setNote("No he podido ver dónde estás.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 20000 },
    );
  }

  return (
    <div className="mapwrap">
      <div ref={el} className="map" />
      <div className="mapbtns">
        <button type="button" aria-label={kind === "sat" ? "Ver mapa de calles" : "Ver satélite"} className={kind === "sat" ? "on" : ""} onClick={() => { const k = kind === "sat" ? "street" : "sat"; map.current?.setKind(k); setKind(k); }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></svg>
        </button>
        <button type="button" aria-label="Mi ubicación" className={me ? "on" : ""} onClick={locate} disabled={locating}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
          </svg>
        </button>
        {pins.length > 1 && (
          <button type="button" aria-label="Ver todos los coches" onClick={() => fit(me)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          </button>
        )}
      </div>
      {(me || note) && (
        <div className="distlist" role="status">
          {note ? <p className="distnote">{note}</p> : pins.map((p) => {
            const d = meters(me!, p);
            const logo = safeLogo(p.logo);
            return (
              <div key={p.id} className="distrow">
                <span className="distav" style={{ background: safeColor(p.color) }}>
                  <span>{logo ? <img src={logo} alt="" /> : null}</span>
                </span>
                <b>{p.name}</b>
                <span className="distval">{far(d)}</span>
                {walk(d) && <span className="distwalk">{walk(d)}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
