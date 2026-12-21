"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import PageSkeleton from "@/components/PageSkeleton";
import { KINDS, kindByKey } from "@/lib/kinds";
import { colorByKey } from "@/lib/colors";

type Car = { id: string; name: string; color: string | null };
type Ev = { id: string; person: string | null; kind: string; title: string; date: string; amount: number | null; done: boolean; notes: string | null };
type Person = { id: string; name: string };

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const monthLabel = (y: number, m: number) => {
  const t = new Date(y, m, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const longDay = (s: string) => parse(s).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
const daysFrom = (s: string, today: string) => Math.round((parse(s).getTime() - parse(today).getTime()) / 86400000);
const when = (n: number) => (n === 0 ? "hoy" : n === 1 ? "mañana" : n === -1 ? "ayer" : n > 0 ? `en ${n} días` : `hace ${-n} días`);

export default function Gastos() {
  const today = ymd(new Date());
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");
  const [cars, setCars] = useState<Car[]>([]);
  const [carId, setCarId] = useState("");
  const [meId, setMeId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [events, setEvents] = useState<Ev[]>([]);
  const [fuel, setFuel] = useState<{ euros: number; created_at: string }[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [cursor, setCursor] = useState({ y: new Date().getFullYear(), m: new Date().getMonth() });
  const [sel, setSel] = useState(today);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ kind: "revision", title: "", date: today, amount: "", done: false, notes: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; bad?: boolean } | null>(null);
  const started = useRef(false);

  const flash = (t: string, bad = false) => {
    setMsg({ t, bad });
    setTimeout(() => setMsg(null), 2600);
  };

  const loadCar = useCallback(async (id: string) => {
    const r = await fetch(`/api/events?car=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!r.ok) return;
    const j = await r.json();
    put(`events:${id}`, j);
    setEvents(j.events);
    setFuel(j.fuel);
    setPeople(j.people);
  }, []);

  useLayoutEffect(() => {
    const st = peek<{ me: { id: string; is_admin: boolean }; cars: Car[] }>("state");
    if (!st || !st.cars.length) return;
    const want = new URLSearchParams(window.location.search).get("coche") ?? peek<string>("gastos_car");
    const first = st.cars.find((c) => c.id === want) ?? st.cars[0];
    const ev = peek<{ events: Ev[]; fuel: { euros: number; created_at: string }[]; people: Person[] }>(`events:${first.id}`);
    setMeId(st.me.id);
    setIsAdmin(!!st.me.is_admin);
    setCars(st.cars);
    setCarId(first.id);
    if (ev) {
      setEvents(ev.events);
      setFuel(ev.fuel);
      setPeople(ev.people);
    }
    setPhase("ok");
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const p = new URLSearchParams(window.location.search);
      const t = p.get("t");
      if (t) await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t }) });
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
      const list = j.cars as Car[];
      setCars(list);
      const first = list.find((c) => c.id === (p.get("coche") ?? peek<string>("gastos_car"))) ?? list[0];
      if (!first) {
        setErr("Todavía no hay coches. Añádelos en Ajustes.");
        return setPhase("error");
      }
      setCarId(first.id);
      await loadCar(first.id);
      setPhase("ok");
    })();
  }, [loadCar]);

  async function pick(id: string) {
    put("gastos_car", id);
    setCarId(id);
    const c = peek<{ events: Ev[]; fuel: { euros: number; created_at: string }[]; people: Person[] }>(`events:${id}`);
    if (c) {
      setEvents(c.events);
      setFuel(c.fuel);
      setPeople(c.people);
    } else {
      setEvents([]);
      setFuel([]);
    }
    setAdding(false);
    await loadCar(id);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const r = await fetch("/api/events", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ car: carId, ...f, title: f.title.trim() || kindByKey(f.kind).label }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido guardarlo.", true);
    }
    setAdding(false);
    setF({ kind: "revision", title: "", date: sel, amount: "", done: false, notes: "" });
    flash("Guardado");
    await loadCar(carId);
  }

  async function toggle(ev: Ev) {
    let amount: string | undefined;
    if (!ev.done && ev.amount === null) {
      const a = window.prompt("¿Cuánto ha costado? (déjalo vacío si no lo sabes)", "");
      if (a === null) return;
      amount = a;
    }
    const r = await fetch("/api/events", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: ev.id, done: !ev.done, ...(amount !== undefined ? { amount } : {}) }),
    });
    if (!r.ok) return flash("No he podido cambiarlo.", true);
    await loadCar(carId);
  }

  async function remove(ev: Ev) {
    if (!window.confirm(`¿Borrar «${ev.title}»?`)) return;
    const r = await fetch("/api/events", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ev.id }) });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido borrarlo.", true);
    }
    await loadCar(carId);
  }

  const car = cars.find((c) => c.id === carId);
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? "Alguien";

  // calendario (semana empieza en lunes)
  const cells = useMemo(() => {
    const first = new Date(cursor.y, cursor.m, 1);
    const lead = (first.getDay() + 6) % 7;
    const days = new Date(cursor.y, cursor.m + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => ymd(new Date(cursor.y, cursor.m, i + 1)))] as (string | null)[];
  }, [cursor]);
  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [events]);

  const year = cursor.y;
  const spentEvents = events.filter((e) => e.done && e.amount !== null && e.date.startsWith(String(year)));
  const fuelYear = fuel.filter((x) => new Date(x.created_at).getFullYear() === year).reduce((s, x) => s + Number(x.euros), 0);
  const totalYear = spentEvents.reduce((s, e) => s + Number(e.amount), 0) + fuelYear;
  const byKind = KINDS.map((k) => ({ k, v: spentEvents.filter((e) => e.kind === k.key).reduce((s, e) => s + Number(e.amount), 0) })).filter((x) => x.v > 0);
  const upcoming = events.filter((e) => !e.done).sort((a, b) => a.date.localeCompare(b.date));
  const dayEvents = byDay.get(sel) ?? [];

  if (phase === "loading") return <PageSkeleton title="Gastos" sub="Revisiones, seguro y reparaciones" />;
  if (phase === "error") {
    return (
      <main className="wrap center">
        <p className="big">Vaya…</p>
        <p className="msg">{err}</p>
        <a className="btn ghost" href="/">Ir al inicio</a>
      </main>
    );
  }

  const Row = ({ e, showDate }: { e: Ev; showDate?: boolean }) => {
    const k = kindByKey(e.kind);
    const n = daysFrom(e.date, today);
    return (
      <div className="evrow">
        <span className="evdot" style={{ background: k.color }} aria-hidden="true" />
        <div className="grow">
          <b>{e.title}</b>
          <span>
            {k.label}
            {showDate ? ` · ${parse(e.date).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}` : ""}
            {e.amount !== null ? ` · ${eur(Number(e.amount))}` : ""}
            {e.person ? ` · ${nameOf(e.person)}` : ""}
          </span>
          {e.notes && <span className="enote">{e.notes}</span>}
          {!e.done && <span className={`when ${n < 0 ? "late" : n <= 14 ? "soon" : ""}`}>{n < 0 ? `Vencido · ${when(n)}` : `Pendiente · ${when(n)}`}</span>}
        </div>
        <div className="evact">
          <button onClick={() => toggle(e)}>{e.done ? "Deshacer" : "Hecho"}</button>
          {(e.person === meId || isAdmin) && <button className="del" onClick={() => remove(e)}>Borrar</button>}
        </div>
      </div>
    );
  };

  return (
    <main className="wrap">
      <header className="head">
        <div className="grow">
          <h1>Gastos</h1>
          <p className="sub">Revisiones, seguro y reparaciones</p>
        </div>
      </header>

      <div className="chips" role="tablist" aria-label="Coche">
        {cars.map((c) => (
          <button key={c.id} role="tab" aria-selected={c.id === carId} className={`cchip ${c.id === carId ? "on" : ""}`} onClick={() => pick(c.id)}>
            <i style={{ background: colorByKey(c.color)?.hex ?? "#D8E6FF" }} />
            {c.name}
          </button>
        ))}
      </div>

      <section className="card pad totalcard" aria-label={`Gasto de ${year}`}>
        <span className="tlabel">{car?.name} · {year}</span>
        <span className="tbig">{eur(totalYear)}</span>
        <span className="tsub">
          {[fuelYear > 0 && `Gasolina ${eur(fuelYear)}`, ...byKind.map((x) => `${x.k.label} ${eur(x.v)}`)].filter(Boolean).join(" · ") || "Aún no hay gastos este año"}
        </span>
      </section>

      {upcoming.length > 0 && (
        <section className="card pad" aria-labelledby="h-up">
          <h2 id="h-up">Próximos</h2>
          {upcoming.slice(0, 6).map((e) => <Row key={e.id} e={e} showDate />)}
        </section>
      )}

      <section className="card pad" aria-label="Calendario">
        <div className="calhead">
          <button className="mbtn" aria-label="Mes anterior" onClick={() => setCursor(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}>‹</button>
          <b>{monthLabel(cursor.y, cursor.m)}</b>
          <button className="mbtn" aria-label="Mes siguiente" onClick={() => setCursor(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}>›</button>
        </div>
        <div className="calgrid" role="grid">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => <span className="dow" key={d}>{d}</span>)}
          {cells.map((d, i) =>
            d === null ? <span key={`b${i}`} /> : (
              <button key={d} className={`day ${d === sel ? "sel" : ""} ${d === today ? "today" : ""}`} onClick={() => { setSel(d); setF((x) => ({ ...x, date: d })); }} aria-label={longDay(d)} aria-pressed={d === sel}>
                {Number(d.slice(8))}
                <span className="dots">
                  {(byDay.get(d) ?? []).slice(0, 3).map((e) => <i key={e.id} style={{ background: kindByKey(e.kind).color, opacity: e.done ? 0.45 : 1 }} />)}
                </span>
              </button>
            ),
          )}
        </div>
      </section>

      <section className="card pad" aria-label="Día seleccionado">
        <h2>{longDay(sel).replace(/^./, (c) => c.toUpperCase())}</h2>
        {dayEvents.length === 0 && <p className="note">Nada apuntado este día.</p>}
        {dayEvents.map((e) => <Row key={e.id} e={e} />)}
        {!adding && <button className="btn dark" onClick={() => { setF((x) => ({ ...x, date: sel })); setAdding(true); }}>Añadir en este día</button>}
        {adding && (
          <form className="fuel" onSubmit={save}>
            <div className="kinds" role="group" aria-label="Tipo">
              {KINDS.map((k) => (
                <button type="button" key={k.key} className={`kchip ${f.kind === k.key ? "on" : ""}`} onClick={() => setF({ ...f, kind: k.key })}>
                  <i style={{ background: k.color }} />{k.label}
                </button>
              ))}
            </div>
            <label className="ffld">Qué es
              <input value={f.title} maxLength={60} placeholder={kindByKey(f.kind).label} onChange={(e) => setF({ ...f, title: e.target.value })} />
            </label>
            <label className="ffld">Fecha
              <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
            </label>
            <label className="ffld">Importe (€) <span className="opt">opcional</span>
              <input inputMode="decimal" placeholder="320" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            </label>
            <div className="seg" role="group" aria-label="Estado">
              <button type="button" className={!f.done ? "on" : ""} onClick={() => setF({ ...f, done: false })}>Pendiente</button>
              <button type="button" className={f.done ? "on" : ""} onClick={() => setF({ ...f, done: true })}>Ya hecho / pagado</button>
            </div>
            <label className="ffld">Notas <span className="opt">opcional</span>
              <input value={f.notes} maxLength={200} placeholder="Taller, qué se cambió…" onChange={(e) => setF({ ...f, notes: e.target.value })} />
            </label>
            <div className="actions">
              <button className="btn ghost" type="button" onClick={() => setAdding(false)}>Cancelar</button>
              <button className="btn dark" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        )}
      </section>

      {msg && <div role="status" style={{ position: "fixed", left: "50%", bottom: "calc(80px + env(safe-area-inset-bottom))", transform: "translateX(-50%)", background: msg.bad ? "#7a2410" : "#2b2a33", color: "#fff", padding: "12px 20px", borderRadius: 22, fontWeight: 800, fontSize: 14, zIndex: 1000 }}>{msg.t}</div>}
    </main>
  );
}
