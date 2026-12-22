"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { peek, put } from "@/lib/cache";
import dynamic from "next/dynamic";
import type { Pin } from "@/components/CarMap";
import { colorByKey } from "@/lib/colors";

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

const stroke = { fill: "none", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export default function Home() {
  const [access, setAccess] = useState<"loading" | "none" | "ok">("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [cars, setCars] = useState<Named[]>([]);
  const [people, setPeople] = useState<Named[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  return (
    <main className="wrap">
      <header className="head">
        <div className="logo">
          <svg width="28" height="28" viewBox="0 0 24 24" stroke="#7a4300" {...stroke} aria-hidden="true">
            <path d="M5 16V12l2-5h10l2 5v4" />
            <path d="M3 16h18v3H3z" />
          </svg>
        </div>
        <div className="grow">
          <h1>Aparcamiento</h1>
          <p className="sub">
            {me ? `Hola, ${me.name}` : "Cargando…"}
            {updated
              ? ` · ${updated.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`
              : ""}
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
              ? [garageCar.name, who(garageCar.row!.who) && `lo aparcó ${who(garageCar.row!.who)}`, `desde ${since(garageCar.row!.updated_at)}`]
                  .filter(Boolean)
                  .join(" · ")
              : "Puedes aparcar"}
          </p>
        </div>
        <span className={garageCar ? "pill busy" : "pill free"}>{garageCar ? "Ocupado" : "Libre"}</span>
      </section>

      {pins.length > 0 && (
        <section className="card mapcard" aria-label="Mapa de los coches aparcados en la calle">
          <CarMap pins={pins} />
        </section>
      )}

      {items.map((c) => {
        const r = c.row;
        const parked = r?.status === "parked";
        const onStreet = parked && !r!.in_garage;
        const by = who(r?.who ?? null);
        let text = "Sin datos todavía";
        if (r?.status === "driving") text = by ? `En marcha · lo cogió ${by}` : "En marcha";
        else if (r && r.in_garage)
          text = ["En el garaje", by && `aparcó ${by}`, `desde ${since(r.updated_at)}`].filter(Boolean).join(" · ");
        else if (r)
          text = [r.place ?? "En la calle", by && `aparcó ${by}`, `desde ${since(r.updated_at)}`].filter(Boolean).join(" · ");
        return (
          <section className="card car" key={c.id}>
            <div className="car-top">
              <div className="avatar" style={colorByKey(c.color) ? { background: colorByKey(c.color)!.hex, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.1)" } : undefined}>
                {c.logo ? <span className="logodisc"><img className="carlogo" src={c.logo} alt="" /></span> : <svg width="26" height="26" viewBox="0 0 24 24" stroke={["negro", "azul", "rojo", "verde", "marron", "gris", "naranja"].includes(c.color ?? "") ? "#fff" : "#1b4a9c"} {...stroke} aria-hidden="true">
                  <path d="M5 16V12l2-5h10l2 5v4" />
                  <path d="M3 16h18v3H3z" />
                </svg>}
              </div>
              <div className="grow">
                <h2>{c.name}</h2>
                <p>{text}</p>
              </div>
            </div>
            {parked && (
              <div className="actions">
                {onStreet && r!.lat !== null && r!.lng !== null && (
                  <a
                    className="btn dark"
                    href={`https://www.google.com/maps/dir/?api=1&destination=${r!.lat},${r!.lng}&travelmode=walking`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Cómo llegar
                  </a>
                )}
                <button className="btn ghost" onClick={() => take(c.id)}>
                  Lo he cogido
                </button>
              </div>
            )}
            <button
              className="manualbtn"
              onClick={() => {
                const here = r && r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : (pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : null);
                setManual({ id: c.id, name: c.name, start: onStreet ? here : null });
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" {...stroke} aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
              {parked ? "Corregir ubicación a mano" : "Indicar dónde está a mano"}
            </button>
          </section>
        );
      })}

      {access === "ok" && cars.length === 0 && (
        <p className="hint">Todavía no hay coches. {me?.is_admin ? "Añádelos en Ajustes." : "Pídele al administrador que los añada."}</p>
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

      <p className="hint">
        <svg width="26" height="26" viewBox="0 0 24 24" stroke="#6a645a" {...stroke} aria-hidden="true" style={{ flex: "none" }}>
          <path d="M6 8a6 6 0 0 1 0 8" />
          <path d="M10 6a10 10 0 0 1 0 12" />
          <path d="M14 4a14 14 0 0 1 0 16" />
        </svg>
        <span>Al aparcar, acerca el móvil a la pegatina del coche y se guarda aquí. Al cogerlo, pulsa «Lo he cogido».</span>
      </p>
    </main>
  );
}
