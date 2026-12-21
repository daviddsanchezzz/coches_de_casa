"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { CARS } from "@/lib/config";
import type { Pin } from "@/components/CarMap";

const CarMap = dynamic(() => import("@/components/CarMap"), { ssr: false });

type Row = {
  car: string;
  status: "parked" | "driving";
  lat: number | null;
  lng: number | null;
  in_garage: boolean;
  place: string | null;
  updated_at: string;
};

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
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [rows, setRows] = useState<Row[]>([]);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("k");
    if (k) {
      localStorage.setItem("fk", k);
      window.history.replaceState(null, "", "/");
    }
    setKey(localStorage.getItem("fk"));
  }, []);

  const load = useCallback(async () => {
    if (!key) return;
    try {
      const r = await fetch("/api/state", { headers: { "x-key": key }, cache: "no-store" });
      if (r.status === 401) return setError("Este enlace no es válido. Pide a la familia el enlace bueno.");
      if (!r.ok) return setError("No he podido cargar los coches. Inténtalo de nuevo.");
      const j = await r.json();
      setRows(j.cars ?? []);
      setUpdated(new Date());
      setError(null);
    } catch {
      setError("Sin conexión.");
    }
  }, [key]);

  useEffect(() => {
    if (!key) return;
    load();
    const t = setInterval(load, 20000);
    const vis = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [key, load]);

  async function take(car: string) {
    await fetch("/api/take", {
      method: "POST",
      headers: { "content-type": "application/json", "x-key": key ?? "" },
      body: JSON.stringify({ car }),
    });
    load();
  }

  const cars = useMemo(
    () => CARS.map((c) => ({ ...c, row: rows.find((r) => r.car === c.id) })),
    [rows],
  );
  const garageCar = cars.find((c) => c.row?.status === "parked" && c.row.in_garage);
  const pins: Pin[] = cars
    .filter((c) => c.row?.status === "parked" && !c.row.in_garage && c.row.lat !== null && c.row.lng !== null)
    .map((c) => ({ id: c.id, name: c.name, lat: c.row!.lat!, lng: c.row!.lng! }));

  if (key === null) {
    return (
      <main className="wrap center">
        <p className="big">Falta el enlace de la familia</p>
        <p className="msg">Abre el enlace que incluye tu clave (el de la pegatina o el que te pasaron) una vez en este móvil.</p>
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
        <div>
          <h1>Coches de casa</h1>
          <p className="sub">
            {updated
              ? `Actualizado ${updated.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}`
              : "Cargando…"}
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
          <p>{garageCar ? `${garageCar.name} · desde ${since(garageCar.row!.updated_at)}` : "Puedes aparcar"}</p>
        </div>
        <span className={garageCar ? "pill busy" : "pill free"}>{garageCar ? "Ocupado" : "Libre"}</span>
      </section>

      {pins.length > 0 && (
        <section className="card mapcard" aria-label="Mapa de los coches aparcados en la calle">
          <CarMap pins={pins} />
        </section>
      )}

      {cars.map((c) => {
        const r = c.row;
        const onStreet = r?.status === "parked" && !r.in_garage;
        const parked = r?.status === "parked";
        let text = "Sin datos todavía";
        if (r?.status === "driving") text = "En marcha";
        else if (r && r.in_garage) text = `En el garaje · desde ${since(r.updated_at)}`;
        else if (r) text = `${r.place ?? "En la calle"} · desde ${since(r.updated_at)}`;
        return (
          <section className="card car" key={c.id}>
            <div className="car-top">
              <div className="avatar">
                <svg width="26" height="26" viewBox="0 0 24 24" stroke="#1b4a9c" {...stroke} aria-hidden="true">
                  <path d="M5 16V12l2-5h10l2 5v4" />
                  <path d="M3 16h18v3H3z" />
                </svg>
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
          </section>
        );
      })}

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
