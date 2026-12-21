"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import PageSkeleton from "@/components/PageSkeleton";
import { colorByKey } from "@/lib/colors";

type Row = { id: string; car: string; person: string | null; liters: number | null; euros: number | null; km: number | null; created_at: string };
type Car = { id: string; name: string; color: string | null };
type Person = { id: string; name: string };

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const lit = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} L`;
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const labelOf = (k: string) => {
  const [y, m] = k.split("-").map(Number);
  const t = new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const shift = (k: string, delta: number) => {
  const [y, m] = k.split("-").map(Number);
  return keyOf(new Date(y, m - 1 + delta, 1));
};

type Sum = { euros: number; liters: number; n: number };
const add = (s: Sum, r: Row): Sum => ({ euros: s.euros + (r.euros ?? 0), liters: s.liters + (r.liters ?? 0), n: s.n + 1 });
const zero: Sum = { euros: 0, liters: 0, n: 0 };

export default function Repostajes() {
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [cars, setCars] = useState<Car[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [month, setMonth] = useState(keyOf(new Date()));
  const [pick, setPick] = useState(false);
  const started = useRef(false);

  useLayoutEffect(() => {
    const c = peek<{ rows: Row[]; cars: Car[]; people: Person[] }>("fuel_all");
    if (!c) return;
    setRows(c.rows);
    setCars(c.cars);
    setPeople(c.people);
    setPhase("ok");
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const t = new URLSearchParams(window.location.search).get("t");
      if (t) await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t }) });
      const r = await fetch("/api/fuel/all", { cache: "no-store" });
      if (r.status === 401) {
        setErr("Este móvil aún no tiene tu enlace personal. Pídeselo a quien administra la app y ábrelo una vez.");
        return setPhase("error");
      }
      if (!r.ok) {
        setErr("No he podido cargar los repostajes.");
        return setPhase("error");
      }
      const j = await r.json();
      put("fuel_all", j);
      setRows(j.rows);
      setCars(j.cars);
      setPeople(j.people);
      setPhase("ok");
    })();
  }, []);

  const now = keyOf(new Date());
  const first = useMemo(() => (rows.length ? keyOf(new Date(rows[rows.length - 1].created_at)) : now), [rows, now]);
  const inMonth = useMemo(() => rows.filter((r) => keyOf(new Date(r.created_at)) === month), [rows, month]);

  const total = inMonth.reduce(add, zero);
  const byCar = cars
    .map((c) => {
      const mine = inMonth.filter((r) => r.car === c.id);
      const who = new Map<string, Sum>();
      for (const r of mine) who.set(r.person ?? "?", add(who.get(r.person ?? "?") ?? zero, r));
      return { car: c, sum: mine.reduce(add, zero), who: [...who.entries()].sort((a, b) => b[1].euros - a[1].euros) };
    })
    .filter((x) => x.sum.n > 0)
    .sort((a, b) => b.sum.euros - a.sum.euros);
  const byPerson = (() => {
    const m = new Map<string, Sum>();
    for (const r of inMonth) m.set(r.person ?? "?", add(m.get(r.person ?? "?") ?? zero, r));
    return [...m.entries()].sort((a, b) => b[1].euros - a[1].euros);
  })();

  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Alguien";
  const carName = (id: string) => cars.find((c) => c.id === id)?.name ?? "Coche";
  const maxEur = Math.max(1, ...byCar.map((x) => x.sum.euros));
  const maxPerson = Math.max(1, ...byPerson.map(([, s]) => s.euros));
  const money = (s: Sum) => (s.euros > 0 ? eur(s.euros) : "—");

  if (phase === "loading") return <PageSkeleton title="Gasolina" sub="Lo que se ha echado cada mes" />;
  if (phase === "error") {
    return (
      <main className="wrap center">
        <p className="big">Vaya…</p>
        <p className="msg">{err}</p>
        <a className="btn ghost" href="/">Ir al inicio</a>
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="head">
        <div className="grow">
          <h1>Gasolina</h1>
          <p className="sub">Lo que se ha echado cada mes</p>
        </div>
      </header>

      {cars.length === 1 && <a className="btn dark fillbtn" href={`/repostar?coche=${cars[0].id}`}>Repostar</a>}
      {cars.length > 1 && (
        <div className="fillwrap">
          <button className="btn dark fillbtn" aria-expanded={pick} onClick={() => setPick(!pick)}>{pick ? "¿Qué coche?" : "Repostar"}</button>
          {pick && (
            <div className="actions">
              {cars.map((c) => (
                <a key={c.id} className="btn ghost" href={`/repostar?coche=${c.id}`}>{c.name}</a>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="monthnav">
        <button className="mbtn" aria-label="Mes anterior" disabled={month <= first} onClick={() => setMonth(shift(month, -1))}>‹</button>
        <b>{labelOf(month)}</b>
        <button className="mbtn" aria-label="Mes siguiente" disabled={month >= now} onClick={() => setMonth(shift(month, 1))}>›</button>
      </div>

      <section className="card pad totalcard" aria-label="Total del mes">
        <span className="tlabel">Total del mes</span>
        <span className="tbig">{money(total)}</span>
        <span className="tsub">{total.n === 0 ? "Sin repostajes este mes" : `${total.liters > 0 ? lit(total.liters) + " · " : ""}${total.n} ${total.n === 1 ? "repostaje" : "repostajes"}`}</span>
      </section>

      {total.n > 0 && (
        <>
          <section className="card pad" aria-labelledby="h-car">
            <h2 id="h-car">Por coche</h2>
            {byCar.map(({ car, sum, who }) => (
              <div className="grp" key={car.id}>
                <div className="grow">
                  <div className="gtop">
                    <span className="dot" style={{ background: colorByKey(car.color)?.hex ?? "#D8E6FF" }} />
                    <b>{car.name}</b>
                    <span className="gval">{money(sum)}</span>
                  </div>
                  <div className="bar"><i style={{ width: `${(sum.euros / maxEur) * 100}%` }} /></div>
                  <p className="gmeta">{sum.liters > 0 ? `${lit(sum.liters)} · ` : ""}{sum.n} {sum.n === 1 ? "repostaje" : "repostajes"}</p>
                  {who.map(([pid, s]) => (
                    <p className="who" key={pid}><span>{nameOf(pid)}</span><span>{[s.euros > 0 && eur(s.euros), s.liters > 0 && lit(s.liters)].filter(Boolean).join(" · ")}</span></p>
                  ))}
                </div>
              </div>
            ))}
          </section>

          <section className="card pad" aria-labelledby="h-per">
            <h2 id="h-per">Quién ha echado</h2>
            {byPerson.map(([pid, s]) => (
              <div className="grp" key={pid}>
                <div className="grow">
                  <div className="gtop"><b>{nameOf(pid)}</b><span className="gval">{money(s)}</span></div>
                  <div className="bar"><i style={{ width: `${(s.euros / maxPerson) * 100}%` }} /></div>
                  <p className="gmeta">{s.liters > 0 ? `${lit(s.liters)} · ` : ""}{s.n} {s.n === 1 ? "repostaje" : "repostajes"}</p>
                </div>
              </div>
            ))}
          </section>

          <section className="card pad" aria-labelledby="h-all">
            <h2 id="h-all">Repostajes del mes</h2>
            {inMonth.map((r) => (
              <div className="fuelrow" key={r.id}>
                <div className="grow">
                  <b>{[r.euros !== null && eur(r.euros), r.liters !== null && lit(r.liters)].filter(Boolean).join(" · ")}</b>
                  <span>{new Date(r.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · {carName(r.car)} · {r.person ? nameOf(r.person) : "Alguien"}</span>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </main>
  );
}
