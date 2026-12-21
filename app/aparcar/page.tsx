"use client";

import { useEffect, useRef, useState } from "react";
import { reverseGeocode } from "@/lib/geo";

type Phase = "locating" | "saving" | "ask" | "done" | "error";

export default function Aparcar() {
  const [phase, setPhase] = useState<Phase>("locating");
  const [carName, setCarName] = useState("");
  const [carId, setCarId] = useState("");
  const [who, setWho] = useState("");
  const [where, setWhere] = useState("");
  const [msg, setMsg] = useState("");
  const started = useRef(false);

  async function save(car: string, body: Record<string, unknown>) {
    setPhase("saving");
    const r = await fetch("/api/park", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ car, ...body }),
    });
    if (r.status === 401) throw new Error("Este móvil aún no tiene tu enlace personal. Pídeselo a quien administra la app.");
    if (!r.ok) throw new Error("No he podido guardarlo. Inténtalo de nuevo.");
    const j = await r.json();
    setWhere(j.in_garage ? "en el garaje" : typeof body.place === "string" ? `en ${body.place}` : "en la calle");
    setPhase("done");
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const p = new URLSearchParams(window.location.search);
      const t = p.get("t");
      if (t) {
        await fetch("/api/session", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ t }),
        });
      }
      const s = await fetch("/api/state", { cache: "no-store" });
      if (s.status === 401) {
        setMsg("Este móvil aún no tiene tu enlace personal. Pídeselo a quien administra la app y ábrelo una vez.");
        return setPhase("error");
      }
      if (!s.ok) {
        setMsg("No he podido conectar. Inténtalo de nuevo.");
        return setPhase("error");
      }
      const j = await s.json();
      setWho(j.me.name);
      const car = (j.cars as { id: string; name: string }[]).find((c) => c.id === p.get("coche"));
      if (!car) {
        setMsg("Esta pegatina no corresponde a ningún coche. Quizá se borró en Ajustes.");
        return setPhase("error");
      }
      setCarId(car.id);
      setCarName(car.name);

      if (!navigator.geolocation) return setPhase("ask");
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            const { latitude: lat, longitude: lng } = pos.coords;
            const place = await reverseGeocode(lat, lng);
            await save(car.id, { lat, lng, place });
          } catch (e) {
            setMsg(e instanceof Error ? e.message : "Error");
            setPhase("error");
          }
        },
        () => setPhase("ask"),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
      );
    })();
  }, []);

  async function manual(garage: boolean) {
    try {
      await save(carId, { garage });
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Error");
      setPhase("error");
    }
  }

  return (
    <main className="wrap center">
      {(phase === "locating" || phase === "saving") && (
        <>
          <div className="spinner" role="status" aria-label="Cargando" />
          <p className="big">{phase === "locating" ? "Buscando tu ubicación…" : "Guardando…"}</p>
          {carName && <p className="msg">{carName}</p>}
        </>
      )}

      {phase === "ask" && (
        <>
          <p className="big">No consigo la ubicación</p>
          <p className="msg">¿Dónde has dejado el {carName}?</p>
          <div className="stack">
            <button className="btn dark" onClick={() => manual(true)}>En el garaje</button>
            <button className="btn ghost" onClick={() => manual(false)}>En la calle</button>
          </div>
        </>
      )}

      {phase === "done" && (
        <>
          <p className="big">{carName} aparcado</p>
          <p className="msg">Guardado {where}{who ? `, a nombre de ${who}` : ""}.</p>
          <div className="stack">
            <a className="btn dark" href="/">Ver coches</a>
          </div>
        </>
      )}

      {phase === "error" && (
        <>
          <p className="big">Vaya, algo falló</p>
          <p className="msg">{msg}</p>
          <div className="stack">
            <a className="btn ghost" href="/">Ir a la página principal</a>
          </div>
        </>
      )}
    </main>
  );
}
