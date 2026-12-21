"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import PageSkeleton from "@/components/PageSkeleton";

type Car = { id: string; name: string };
type Row = { id: string; person: string | null; liters: number | null; euros: number | null; km: number | null; created_at: string };
type Person = { id: string; name: string };

const fmt = (n: number, d = 2) => n.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const day = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

export default function Repostar() {
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");
  const [car, setCar] = useState<Car | null>(null);
  const [meId, setMeId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [liters, setLiters] = useState("");
  const [euros, setEuros] = useState("");
  const [km, setKm] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const started = useRef(false);

  const loadRows = useCallback(async (carId: string) => {
    const r = await fetch(`/api/fuel?car=${encodeURIComponent(carId)}`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    put(`fuel:${carId}`, j);
    setRows(j.rows);
    setPeople(j.people);
  }, []);

  useLayoutEffect(() => {
    const st = peek<{ me: { id: string; is_admin: boolean }; cars: Car[] }>("state");
    const car = st?.cars.find((c) => c.id === new URLSearchParams(window.location.search).get("coche"));
    if (!st || !car) return;
    const c = peek<{ rows: Row[]; people: Person[] }>(`fuel:${car.id}`);
    setMeId(st.me.id);
    setIsAdmin(!!st.me.is_admin);
    setCar(car);
    if (c) {
      setRows(c.rows);
      setPeople(c.people);
    }
    setPhase("ok");
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const p = new URLSearchParams(window.location.search);
      const t = p.get("t");
      if (t) {
        await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t }) });
      }
      const s = await fetch("/api/state", { cache: "no-store" });
      if (s.status === 401) {
        setErr("Este móvil aún no tiene tu enlace personal. Pídeselo a quien administra la app y ábrelo una vez.");
        return setPhase("error");
      }
      if (!s.ok) {
        setErr("No he podido conectar. Inténtalo de nuevo.");
        return setPhase("error");
      }
      const j = await s.json();
      put("state", j);
      setMeId(j.me.id);
      setIsAdmin(!!j.me.is_admin);
      const c = (j.cars as Car[]).find((x) => x.id === p.get("coche"));
      if (!c) {
        setErr("Este enlace no corresponde a ningún coche. Quizá se borró en Ajustes.");
        return setPhase("error");
      }
      setCar(c);
      await loadRows(c.id);
      setPhase("ok");
    })();
  }, [loadRows]);

  function flash(t: string, bad = false) {
    setMsg({ t, bad });
    setTimeout(() => setMsg(null), 2600);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!car || busy) return;
    setBusy(true);
    const r = await fetch("/api/fuel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ car: car.id, liters, euros, km }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido guardarlo.", true);
    }
    setLiters("");
    setEuros("");
    setKm("");
    flash("Repostaje guardado");
    await loadRows(car.id);
  }

  async function remove(id: string) {
    if (!car || !window.confirm("¿Borrar este repostaje?")) return;
    const r = await fetch("/api/fuel", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido borrarlo.", true);
    }
    await loadRows(car.id);
  }

  if (phase === "loading") {
    return <PageSkeleton title="Repostar" />;
  }
  if (phase === "error") {
    return (
      <main className="wrap center">
        <p className="big">Vaya…</p>
        <p className="msg">{err}</p>
        <a className="btn ghost" href="/">Ir al inicio</a>
      </main>
    );
  }

  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? "Alguien";
  // consumo: litros del repostaje / km desde el anterior con kilometraje (depósito lleno)
  const withKm = rows.filter((r) => r.km !== null);
  const consumo = (r: Row) => {
    if (r.km === null || r.liters === null) return null;
    const prev = withKm.find((o) => o.km !== null && o.km < r.km! && new Date(o.created_at) < new Date(r.created_at));
    if (!prev) return null;
    const d = r.km - prev.km!;
    return d > 0 ? (r.liters / d) * 100 : null;
  };
  const price = liters && euros && Number(euros.replace(",", ".")) > 0 && Number(liters.replace(",", ".")) > 0
    ? Number(euros.replace(",", ".")) / Number(liters.replace(",", "."))
    : null;

  return (
    <main className="wrap">
      <header className="head">
        <a className="gear" href="/repostajes" aria-label="Volver">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2b2a33" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <div className="grow">
          <h1>Repostar</h1>
          <p className="sub">{car!.name}</p>
        </div>
      </header>

      <form className="card pad fuel" onSubmit={save}>
        <label className="ffld">Litros
          <input inputMode="decimal" placeholder="38,5" value={liters} onChange={(e) => setLiters(e.target.value)} />
        </label>
        <label className="ffld">Importe (€)
          <input inputMode="decimal" placeholder="62,40" value={euros} onChange={(e) => setEuros(e.target.value)} />
        </label>
        <label className="ffld">Kilómetros del coche <span className="opt">opcional</span>
          <input inputMode="numeric" placeholder="84500" value={km} onChange={(e) => setKm(e.target.value)} />
        </label>
        {price && <p className="note">{fmt(price, 3)} €/L</p>}
        <button className="btn dark" type="submit" disabled={busy || (!liters && !euros)}>{busy ? "Guardando…" : "Guardar repostaje"}</button>
      </form>

      {rows.length > 0 && (
        <section className="card pad" aria-label="Historial">
          <h2>Historial</h2>
          {rows.map((r) => {
            const c = consumo(r);
            return (
              <div className="fuelrow" key={r.id}>
                <div className="grow">
                  <b>{[r.liters !== null && `${fmt(r.liters)} L`, r.euros !== null && `${fmt(r.euros)} €`].filter(Boolean).join(" · ")}</b>
                  <span>{day(r.created_at)} · {nameOf(r.person)}{r.km !== null ? ` · ${r.km.toLocaleString("es-ES")} km` : ""}{c ? ` · ${fmt(c, 1)} L/100` : ""}</span>
                </div>
                {(r.person === meId || isAdmin) && <button className="fdel" onClick={() => remove(r.id)} aria-label="Borrar repostaje">Borrar</button>}
              </div>
            );
          })}
        </section>
      )}

      {msg && <div className={`toast ${msg.bad ? "bad" : ""}`} role="status" style={{ position: "fixed", left: "50%", bottom: "calc(80px + env(safe-area-inset-bottom))", transform: "translateX(-50%)", background: msg.bad ? "#7a2410" : "#2b2a33", color: "#fff", padding: "12px 20px", borderRadius: 22, fontWeight: 800, fontSize: 14, zIndex: 1000 }}>{msg.t}</div>}
    </main>
  );
}
