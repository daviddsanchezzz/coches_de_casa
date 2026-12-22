"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type L from "leaflet";
import { baseMap, type CcMap, type MapKind } from "@/lib/tiles";
import { reverseGeocode } from "@/lib/geo";

type Pt = { lat: number; lng: number };
type Hit = { name: string; lat: number; lng: number };

const SPAIN: Pt = { lat: 40.4, lng: -3.7 };
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

export default function ManualPark({ carId, carName, start, onClose, onSaved }: { carId: string; carName: string; start: Pt | null; onClose: () => void; onSaved: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<CcMap | null>(null);
  const edited = useRef(false);
  const [mode, setMode] = useState<"street" | "garage">("street");
  const [pt, setPt] = useState<Pt>(start ?? SPAIN);
  const [placed, setPlaced] = useState(!!start);
  const [place, setPlace] = useState("");
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [kind, setKind] = useState<MapKind>("street");

  const fly = useCallback((p: Pt, zoom = 18) => map.current?.setView([p.lat, p.lng], zoom), []);

  const locate = useCallback((quiet = false) => {
    if (!navigator.geolocation) return quiet ? undefined : setErr("Este móvil no permite saber la ubicación.");
    setLocating(true);
    if (!quiet) setErr("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        fly({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        if (!quiet) setErr("No he podido ver dónde estás. Busca una dirección o mueve el mapa.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 },
    );
  }, [fly]);

  // mapa: el pin está fijo en el centro y se mueve el mapa por debajo
  useEffect(() => {
    if (!el.current || map.current) return;
    const m = baseMap(el.current, { zoomSnap: 0.5 }).setView([(start ?? SPAIN).lat, (start ?? SPAIN).lng], start ? 18 : 6);
    map.current = m;
    setKind(m.kind);
    m.on("movestart", () => setPlaced(true));
    m.on("moveend", () => {
      const c = m.getCenter();
      setPt({ lat: r6(c.lat), lng: r6(c.lng) });
    });
    const t = setTimeout(() => m.invalidateSize(), 120);
    if (!start) locate(true);
    return () => {
      clearTimeout(t);
      m.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mode === "street") setTimeout(() => map.current?.invalidateSize(), 50);
  }, [mode]);

  // nombre de la calle en cuanto se asienta el pin
  useEffect(() => {
    if (mode !== "street" || !placed) return;
    const t = setTimeout(async () => {
      const a = await reverseGeocode(pt.lat, pt.lng);
      if (!edited.current) setPlace(a ?? "");
    }, 800);
    return () => clearTimeout(t);
  }, [pt, placed, mode]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    const text = q.trim();
    if (text.length < 3 || searching) return;
    setSearching(true);
    setErr("");
    try {
      const c = map.current?.getCenter();
      const bias = c && placed ? `&viewbox=${c.lng - 0.3},${c.lat + 0.3},${c.lng + 0.3},${c.lat - 0.3}` : "";
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=es&q=${encodeURIComponent(text)}${bias}`);
      const j = (await r.json()) as { display_name: string; lat: string; lon: string }[];
      const list = j.map((x) => ({ name: x.display_name.split(",").slice(0, 3).join(",").trim(), lat: Number(x.lat), lng: Number(x.lon) })).filter((x) => Number.isFinite(x.lat) && Number.isFinite(x.lng));
      setHits(list);
      if (list.length === 1) choose(list[0]);
    } catch {
      setErr("No he podido buscar ahora. Mueve el mapa a mano.");
    }
    setSearching(false);
  }

  function choose(h: Hit) {
    setHits(null);
    edited.current = false;
    fly(h, 18);
  }

  async function save() {
    if (busy) return;
    if (mode === "street" && !placed) return setErr("Mueve el mapa hasta donde está el coche, o busca la dirección.");
    setBusy(true);
    setErr("");
    const body = mode === "garage" ? { car: carId, garage: true } : { car: carId, garage: false, lat: pt.lat, lng: pt.lng, ...(place.trim() ? { place: place.trim().slice(0, 80) } : {}) };
    const r = await fetch("/api/park", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (!r.ok) return setErr("No he podido guardarlo. Inténtalo de nuevo.");
    onSaved();
  }

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet mp" role="dialog" aria-modal="true" aria-label={`Dónde está ${carName}`} onClick={(e) => e.stopPropagation()}>
        <div className="grab" aria-hidden="true" />
        <h2>¿Dónde está {carName}?</h2>
        <div className="seg" role="group" aria-label="Sitio">
          <button type="button" className={mode === "street" ? "on" : ""} onClick={() => setMode("street")}>En la calle</button>
          <button type="button" className={mode === "garage" ? "on" : ""} onClick={() => setMode("garage")}>En el garaje</button>
        </div>

        <div hidden={mode !== "street"} className="mpbody">
          <form className="mpsearch" onSubmit={search}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Busca una calle o dirección" enterKeyHint="search" aria-label="Buscar dirección" />
            <button type="submit" disabled={searching || q.trim().length < 3}>{searching ? "…" : "Buscar"}</button>
          </form>
          {hits && (
            <div className="mphits">
              {hits.length === 0 && <p className="xnone-s">No encuentro ese sitio. Prueba con la calle y la ciudad.</p>}
              {hits.map((h, i) => (
                <button key={i} type="button" onClick={() => choose(h)}>{h.name}</button>
              ))}
            </div>
          )}
          <div className="picker">
            <div ref={el} className="map" style={{ height: 270 }} />
            <svg className="centerpin" width="40" height="48" viewBox="0 0 40 48" aria-hidden="true">
              <path d="M20 46C20 46 5 30 5 18a15 15 0 0 1 30 0c0 12-15 28-15 28z" fill="#E4572E" stroke="#fff" strokeWidth="3" />
              <circle cx="20" cy="18" r="5.5" fill="#fff" />
            </svg>
            <button type="button" className="mpgps mpkind" onClick={() => { const k = kind === "sat" ? "street" : "sat"; map.current?.setKind(k); setKind(k); }}>{kind === "sat" ? "Mapa" : "Satélite"}</button>
            <button type="button" className="mpgps" onClick={() => locate(false)} disabled={locating}>{locating ? "Buscando…" : "Mi ubicación"}</button>
          </div>
          <p className="mphint">{placed ? "Mueve el mapa para afinar: el pin marca dónde está el coche." : "Mueve el mapa hasta el sitio, busca la dirección o usa tu ubicación."}</p>
          <label className="ffld">Sitio <span className="opt">opcional</span>
            <input value={place} maxLength={80} placeholder="Calle y número" onChange={(e) => { edited.current = true; setPlace(e.target.value); }} />
          </label>
        </div>

        {mode === "garage" && <p className="mphint" style={{ fontSize: 15 }}>Se marcará como aparcado en el garaje. Si había otro coche dentro, pasará a «en marcha».</p>}

        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn dark fillbtn" onClick={save} disabled={busy}>{busy ? "Guardando…" : mode === "garage" ? "Está en el garaje" : "Guardar ubicación"}</button>
        <button className="dangerlink" style={{ color: "#4a463f" }} onClick={onClose}>Cancelar</button>
      </div>
    </div>
  );
}
