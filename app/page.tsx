"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { peek, put } from "@/lib/cache";
import dynamic from "next/dynamic";
import type { Pin } from "@/components/CarMap";
import { colorByKey } from "@/lib/colors";
import { far, meters, reverseGeocode, walk, type Pt } from "@/lib/geo";

const CarMap = dynamic(() => import("@/components/CarMap"), { ssr: false });
const ManualPark = dynamic(() => import("@/components/ManualPark"), { ssr: false });

type Row = {
  car: string;
  status: "parked" | "driving";
  lat: number | null;
  lng: number | null;
  in_garage: boolean;
  place: string | null;
  who: string | null;
  updated_at: string;
};
type Me = { id: string; name: string; is_admin: boolean };
type Named = { id: string; name: string; brand?: string | null; model?: string | null; color?: string | null; plate?: string | null; logo?: string | null };

const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function since(iso: string) {
  const d = new Date(iso);
  const hm = d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  const diff = Math.round((day(new Date()) - day(d)) / 86400000);
  if (diff <= 0) return `hoy ${hm}`;
  if (diff === 1) return `ayer ${hm}`;
  return `${d.toLocaleDateString("es-ES", { day: "numeric", month: "short" })} ${hm}`;
}

function rel(iso: string, now: number) {
  const min = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  return h < 12 ? `hace ${h} h` : since(iso);
}
const ago = (d: Date, now: number) => {
  const min = Math.floor((now - d.getTime()) / 60000);
  return min < 1 ? "actualizado ahora" : min < 60 ? `actualizado hace ${min} min` : "actualizado hace rato";
};
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const stroke = { fill: "none", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export default function Home() {
  const [access, setAccess] = useState<"loading" | "none" | "ok">("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [cars, setCars] = useState<Named[]>([]);
  const [people, setPeople] = useState<Named[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [myPos, setMyPos] = useState<Pt | null>(null);
  const [locating, setLocating] = useState(false);
  const [busyCar, setBusyCar] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [toast, setToast] = useState<{ t: string; bad?: boolean } | null>(null);
  const [manual, setManual] = useState<null | { id: string; name: string; start: { lat: number; lng: number } | null }>(null);

  // Pinta al instante lo último que se vio, antes de pedir datos nuevos
  useLayoutEffect(() => {
    const c = peek<{ me: Me; cars: Named[]; people: Named[]; rows: Row[] }>("state");
    if (!c) return;
    setMe(c.me);
    setCars(c.cars);
    setPeople(c.people);
    setRows(c.rows ?? []);
    setAccess("ok");
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/state", { cache: "no-store" });
      if (r.status === 401) return setAccess("none");
      if (!r.ok) return setError("No he podido cargar los coches. Inténtalo de nuevo.");
      const j = await r.json();
      put("state", j);
      setMe(j.me);
      setCars(j.cars);
      setPeople(j.people);
      setRows(j.rows ?? []);
      setUpdated(new Date());
      setAccess("ok");
      setError(null);
    } catch {
      setError("Sin conexión.");
    }
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval>;
    const vis = () => document.visibilityState === "visible" && load();
    (async () => {
      const t = new URLSearchParams(window.location.search).get("t");
      if (t) {
        await fetch("/api/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ t }),
        });
        window.history.replaceState(null, "", "/");
      }
      await load();
      timer = setInterval(load, 20000);
      document.addEventListener("visibilitychange", vis);
    })();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [load]);

  async function take(car: string) {
    await fetch("/api/take", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ car }),
    });
    load();
  }

  const flash = (t: string, bad = false) => {
    setToast({ t, bad });
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    try {
      setHint(localStorage.getItem("cc_hint") !== "0");
    } catch {
      setHint(true);
    }
  }, []);

  const locate = useCallback((quiet = false) => {
    if (!navigator.geolocation) return quiet ? undefined : setToast({ t: "Este móvil no permite saber la ubicación.", bad: true });
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      () => {
        setLocating(false);
        if (!quiet) flash("No he podido ver dónde estás.", true);
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 30000 },
    );
  }, []);

  // si ya diste permiso de ubicación, se usa sin preguntar para mostrar la distancia a cada coche
  useEffect(() => {
    (async () => {
      try {
        const st = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
        if (st?.state === "granted") locate(true);
      } catch {}
    })();
  }, [locate]);

  async function parkHere(car: string) {
    if (busyCar) return;
    setBusyCar(car);
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) => {
        if (!navigator.geolocation) return rej(new Error("sin ubicación"));
        navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 });
      });
      const lat = r6(pos.coords.latitude);
      const lng = r6(pos.coords.longitude);
      const place = await reverseGeocode(lat, lng);
      const r = await fetch("/api/park", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ car, lat, lng, ...(place ? { place } : {}) }),
      });
      if (!r.ok) throw new Error("guardar");
      flash("Ubicación guardada");
      load();
    } catch {
      flash("No he podido ver dónde estás. Prueba con «Indicar a mano».", true);
    }
    setBusyCar(null);
  }

  const who = (id: string | null) => people.find((p) => p.id === id)?.name ?? null;
  const items = useMemo(() => cars.map((c) => ({ ...c, row: rows.find((r) => r.car === c.id) })), [cars, rows]);
  const garageCar = items.find((c) => c.row?.status === "parked" && c.row.in_garage);
  const pins: Pin[] = items
    .filter((c) => c.row?.status === "parked" && !c.row.in_garage && c.row.lat !== null && c.row.lng !== null)
    .map((c) => ({ id: c.id, name: c.name, lat: c.row!.lat!, lng: c.row!.lng!, color: colorByKey(c.color)?.hex, logo: c.logo }));

  if (access === "none") {
    return (
      <main className="wrap center">
        <p className="big">Necesitas tu enlace personal</p>
        <p className="msg">Pídeselo a quien administra la app. Al abrirlo una vez, este móvil se acuerda de ti.</p>
      </main>
    );
  }

  const pin = <svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" {...stroke} aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>;
  const carIcon = (size: number, color: string) => (
    <svg width={size} height={size} viewBox="0 0 24 24" stroke={color} {...stroke} aria-hidden="true">
      <path d="M3 15v-3l1.7-4.4A2 2 0 0 1 6.6 6.3h10.8a2 2 0 0 1 1.9 1.3L21 12v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M3.5 12h17" />
      <circle cx="7.5" cy="16.5" r="1.7" />
      <circle cx="16.5" cy="16.5" r="1.7" />
    </svg>
  );

  return (
    <main className="wrap">
      <header className="head">
        <div className="logo">{carIcon(28, "#7a4300")}</div>
        <div className="grow">
          <h1>Aparcamiento</h1>
          <p className="sub">
            {me ? `Hola, ${me.name}` : "Cargando…"}
            {updated ? ` · ${ago(updated, now)}` : ""}
          </p>
        </div>
      </header>

      {error && <p className="err" role="alert">{error}</p>}

      <section className="card garage">
        <div className="ico">
          <svg width="28" height="28" viewBox="0 0 24 24" stroke="#7a4300" {...stroke} aria-hidden="true">
            <path d="M3 10l9-6 9 6v10H3z" />
            <path d="M7 20v-6h10v6" />
            <path d="M7 17h10" />
          </svg>
        </div>
        <div className="grow">
          <h2>Garaje</h2>
          <p>
            {garageCar
              ? [garageCar.name, who(garageCar.row!.who), rel(garageCar.row!.updated_at, now)].filter(Boolean).join(" · ")
              : "Puedes aparcar"}
          </p>
        </div>
        <span className={garageCar ? "pill busy" : "pill free"}>{garageCar ? "Ocupado" : "Libre"}</span>
      </section>

      {items.map((c) => {
        const r = c.row;
        const parked = r?.status === "parked";
        const onStreet = parked && !r!.in_garage;
        const by = who(r?.who ?? null);
        const compact = !r;
        let lines: string[] = ["Sin datos todavía"];
        if (r?.status === "driving") lines = ["En marcha", [by && `lo cogió ${by}`, rel(r.updated_at, now)].filter(Boolean).join(" · ")];
        else if (r && r.in_garage) lines = ["En el garaje", [by && `aparcó ${by}`, rel(r.updated_at, now)].filter(Boolean).join(" · ")];
        else if (r) lines = [r.place ?? "En la calle", [by && `aparcó ${by}`, rel(r.updated_at, now)].filter(Boolean).join(" · ")];
        const dist = myPos && onStreet && r!.lat !== null && r!.lng !== null ? meters(myPos, { lat: r!.lat, lng: r!.lng }) : null;
        const hereBtn = (cls: string) => (
          <button className={cls} onClick={() => parkHere(c.id)} disabled={busyCar === c.id}>
            {busyCar === c.id ? "Buscando…" : compact ? "Aparqué aquí" : "He aparcado aquí"}
          </button>
        );
        return (
          <section className={`card car ${compact ? "compact" : ""}`} key={c.id}>
            <div className="car-top">
              <div className="avatar" style={colorByKey(c.color) ? { background: colorByKey(c.color)!.hex, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)" } : undefined}>
                {c.logo ? <span className="logodisc"><img className="carlogo" src={c.logo} alt="" /></span> : carIcon(26, ["negro", "azul", "rojo", "verde", "marron", "gris", "naranja"].includes(c.color ?? "") ? "#fff" : "#1b4a9c")}
              </div>
              <div className="grow">
                <h2>{c.name}</h2>
                <p className="lines">
                  {lines.filter(Boolean).map((l, i) => <span key={i}>{l}</span>)}
                </p>
                {dist !== null && <span className="distchip">{far(dist)}{walk(dist) ? ` · ${walk(dist)}` : ""}</span>}
              </div>
              {compact && hereBtn("mini")}
              <button
                className="cornerbtn"
                aria-label={r ? `Corregir la ubicación de ${c.name} a mano` : `Indicar a mano dónde está ${c.name}`}
                onClick={() => {
                  const here = r && r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : null;
                  setManual({ id: c.id, name: c.name, start: onStreet ? here : null });
                }}
              >
                {pin}
              </button>
            </div>
            {parked && (
              <div className="actions">
                {onStreet && r!.lat !== null && r!.lng !== null && (
                  <a className="btn dark" href={`https://www.google.com/maps/dir/?api=1&destination=${r!.lat},${r!.lng}&travelmode=walking`} target="_blank" rel="noreferrer">
                    Cómo llegar
                  </a>
                )}
                <button className="btn ghost" onClick={() => take(c.id)}>
                  Lo he cogido
                </button>
              </div>
            )}
            {r?.status === "driving" && <div className="actions">{hereBtn("btn dark")}</div>}
          </section>
        );
      })}

      {access === "ok" && cars.length === 0 && (
        <p className="hint">Todavía no hay coches. {me?.is_admin ? "Añádelos en Ajustes." : "Pídele al administrador que los añada."}</p>
      )}

      {pins.length > 0 && (
        <section className="card mapcard" aria-label="Mapa de los coches aparcados en la calle">
          <CarMap pins={pins} me={myPos} locating={locating} onLocate={() => locate(false)} />
        </section>
      )}

      {manual && (
        <ManualPark
          carId={manual.id}
          carName={manual.name}
          start={manual.start}
          onClose={() => setManual(null)}
          onSaved={() => {
            setManual(null);
            load();
          }}
        />
      )}

      {hint && (
        <p className="hint">
          <svg width="26" height="26" viewBox="0 0 24 24" stroke="#6a645a" {...stroke} aria-hidden="true" style={{ flex: "none" }}>
            <path d="M6 8a6 6 0 0 1 0 8" />
            <path d="M10 6a10 10 0 0 1 0 12" />
            <path d="M14 4a14 14 0 0 1 0 16" />
          </svg>
          <span>Al aparcar, acerca el móvil a la pegatina del coche y se guarda aquí. Al cogerlo, pulsa «Lo he cogido».</span>
          <button
            className="hintx"
            aria-label="Entendido, no mostrar más"
            onClick={() => {
              setHint(false);
              try {
                localStorage.setItem("cc_hint", "0");
              } catch {}
            }}
          >
            ×
          </button>
        </p>
      )}

      {toast && <div role="status" className={`gtoast ${toast.bad ? "bad" : ""}`}>{toast.t}</div>}
    </main>
  );
}
