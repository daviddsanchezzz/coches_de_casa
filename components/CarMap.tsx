"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { baseMap, type CcMap, type MapKind } from "@/lib/tiles";
import type { Pt } from "@/lib/geo";
import { useState } from "react";

export type Pin = { id: string; name: string; lat: number; lng: number; color?: string; logo?: string | null };

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const safeColor = (c?: string) => (c && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : "#E4572E");
const safeLogo = (l?: string | null) => (l && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(l) ? l : null);

export default function CarMap({ pins, me, locating, onLocate }: { pins: Pin[]; me: Pt | null; locating: boolean; onLocate: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<CcMap | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const meLayer = useRef<L.LayerGroup | null>(null);
  const fitNext = useRef(false);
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

  const fit = (withMe: Pt | null) => {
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

  // punto azul de "tú": se dibuja siempre, pero solo se reencuadra si se ha pulsado el botón
  useEffect(() => {
    const ml = meLayer.current;
    if (!ml) return;
    ml.clearLayers();
    if (!me) return;
    L.marker([me.lat, me.lng], { icon: L.divIcon({ className: "mkwrap", html: '<span class="me-dot"></span>', iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(ml);
    if (fitNext.current) {
      fitNext.current = false;
      fit(me);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me]);

  return (
    <div className="mapwrap">
      <div ref={el} className="map" />
      <div className="mapbtns">
        <button type="button" aria-label={kind === "sat" ? "Ver mapa de calles" : "Ver satélite"} className={kind === "sat" ? "on" : ""} onClick={() => { const k = kind === "sat" ? "street" : "sat"; map.current?.setKind(k); setKind(k); }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></svg>
        </button>
        <button
          type="button"
          aria-label="Mi ubicación"
          className={me ? "on" : ""}
          disabled={locating}
          onClick={() => {
            if (me) fit(me);
            else {
              fitNext.current = true;
              onLocate();
            }
          }}
        >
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
    </div>
  );
}
