"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import PageSkeleton from "@/components/PageSkeleton";
import { KINDS, kindByKey } from "@/lib/kinds";
import { colorByKey } from "@/lib/colors";

type Car = { id: string; name: string; color: string | null };
type Ev = { id: string; person: string | null; kind: string; title: string; date: string; amount: number | null; done: boolean; notes: string | null };
type Person = { id: string; name: string };
type FuelRow = { euros: number; created_at: string };
type Form = { kind: string; title: string; date: string; amount: string; done: boolean; notes: string };
type Sheet = null | { mode: "add" } | { mode: "edit"; ev: Ev } | { mode: "done"; ev: Ev };

const GAS_COLOR = "#E4572E";
const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 });
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const monthName = (y: number, m: number) => cap(new Date(y, m, 1).toLocaleDateString("es-ES", { month: "long" }));
const longDay = (s: string) => cap(parse(s).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }));
const shortMon = (s: string) => parse(s).toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
const daysFrom = (s: string, today: string) => Math.round((parse(s).getTime() - parse(today).getTime()) / 86400000);
const when = (n: number) => (n === 0 ? "Hoy" : n === 1 ? "Mañana" : n === -1 ? "Ayer" : n > 0 ? (n < 60 ? `En ${n} días` : `En ${Math.round(n / 30)} meses`) : n > -60 ? `Hace ${-n} días` : `Hace ${Math.round(-n / 30)} meses`);

function DateBadge({ date, color }: { date: string; color: string }) {
  return (
    <span className="gdate" style={{ background: color + "22" }} aria-hidden="true">
      <b>{Number(date.slice(8))}</b>
      <i style={{ color }}>{shortMon(date)}</i>
    </span>
  );
}

function EvRow({ e, today, onOpen, onDone, nameOf, showDone }: { e: Ev; today: string; onOpen: (e: Ev) => void; onDone: (e: Ev) => void; nameOf: (id: string | null) => string; showDone?: boolean }) {
  const k = kindByKey(e.kind);
  const n = daysFrom(e.date, today);
  const cls = n < 0 ? "late" : n <= 14 ? "soon" : "ok";
  return (
    <div className="xrow">
      <button className="xmain" onClick={() => onOpen(e)} aria-label={`Editar ${e.title}`}>
        <DateBadge date={e.date} color={k.color} />
        <span className="gbody">
          <b>{e.title}</b>
          <span>
            {k.label}
            {e.person ? ` · ${nameOf(e.person)}` : ""}
          </span>
          {e.notes && <span className="enote">{e.notes}</span>}
        </span>
        <span className="xright">
          {e.done ? (
            <b>{e.amount !== null ? eur(Number(e.amount)) : "—"}</b>
          ) : (
            <>
              {e.amount !== null && <b>{eur(Number(e.amount))}</b>}
              <em className={`dchip ${cls}`}>{n < 0 ? "Vencido" : when(n)}</em>
            </>
          )}
        </span>
      </button>
      {showDone && !e.done && (
        <button className="ck" onClick={() => onDone(e)} aria-label={`Marcar «${e.title}» como hecho`}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </button>
      )}
    </div>
  );
}

export default function Gastos() {
  const today = ymd(new Date());
  const thisYear = new Date().getFullYear();
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");
  const [cars, setCars] = useState<Car[]>([]);
  const [carId, setCarId] = useState("");
  const [meId, setMeId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [events, setEvents] = useState<Ev[]>([]);
  const [fuel, setFuel] = useState<FuelRow[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [year, setYear] = useState(thisYear);
  const [cursor, setCursor] = useState({ y: new Date().getFullYear(), m: new Date().getMonth() });
  const [sel, setSel] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState("all");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [f, setF] = useState<Form>({ kind: "revision", title: "", date: today, amount: "", done: false, notes: "" });
  const [confirmDel, setConfirmDel] = useState(false);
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
    const ev = peek<{ events: Ev[]; fuel: FuelRow[]; people: Person[] }>(`events:${first.id}`);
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
    const c = peek<{ events: Ev[]; fuel: FuelRow[]; people: Person[] }>(`events:${id}`);
    setEvents(c?.events ?? []);
    setFuel(c?.fuel ?? []);
    setSel(null);
    setKindFilter("all");
    await loadCar(id);
  }

  const canEdit = (e: Ev) => e.person === meId || isAdmin;

  function openAdd(date?: string) {
    setF({ kind: "revision", title: "", date: date ?? sel ?? today, amount: "", done: false, notes: "" });
    setConfirmDel(false);
    setSheet({ mode: "add" });
  }
  function openEdit(e: Ev) {
    if (!canEdit(e)) {
      // quien no lo creó solo puede marcar hecho/pendiente
      if (!e.done) return openDone(e);
      return flash("Solo quien lo apuntó puede editarlo.", true);
    }
    setF({ kind: e.kind, title: e.title, date: e.date, amount: e.amount === null ? "" : String(e.amount).replace(".", ","), done: e.done, notes: e.notes ?? "" });
    setConfirmDel(false);
    setSheet({ mode: "edit", ev: e });
  }
  function openDone(e: Ev) {
    setF({ ...f, amount: e.amount === null ? "" : String(e.amount).replace(".", ",") });
    setSheet({ mode: "done", ev: e });
  }

  async function submitAdd(ev: React.FormEvent) {
    ev.preventDefault();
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
    setSheet(null);
    flash("Apuntado");
    await loadCar(carId);
  }

  async function submitEdit(ev: React.FormEvent) {
    ev.preventDefault();
    if (busy || sheet?.mode !== "edit") return;
    setBusy(true);
    const r = await fetch("/api/events", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sheet.ev.id, ...f, title: f.title.trim() || kindByKey(f.kind).label }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido guardarlo.", true);
    }
    setSheet(null);
    flash("Cambios guardados");
    await loadCar(carId);
  }

  async function submitDone(ev: React.FormEvent) {
    ev.preventDefault();
    if (busy || sheet?.mode !== "done") return;
    setBusy(true);
    const r = await fetch("/api/events", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sheet.ev.id, done: true, amount: f.amount }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido guardarlo.", true);
    }
    setSheet(null);
    flash("Marcado como hecho");
    await loadCar(carId);
  }

  async function undo(e: Ev) {
    const r = await fetch("/api/events", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: e.id, done: false }) });
    if (!r.ok) return flash("No he podido cambiarlo.", true);
    setSheet(null);
    await loadCar(carId);
  }

  async function remove() {
    if (sheet?.mode !== "edit" || busy) return;
    if (!confirmDel) return setConfirmDel(true);
    setBusy(true);
    const r = await fetch("/api/events", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sheet.ev.id }) });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido borrarlo.", true);
    }
    setSheet(null);
    flash("Borrado");
    await loadCar(carId);
  }

  const car = cars.find((c) => c.id === carId);
  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? "Alguien";

  // ---- resumen del año ----
  const yearEvents = events.filter((e) => e.date.startsWith(String(year)));
  const spent = yearEvents.filter((e) => e.done && e.amount !== null);
  const fuelYear = fuel.filter((x) => new Date(x.created_at).getFullYear() === year).reduce((s, x) => s + Number(x.euros), 0);
  const maint = spent.reduce((s, e) => s + Number(e.amount), 0);
  const totalYear = maint + fuelYear;
  const planned = yearEvents.filter((e) => !e.done && e.amount !== null).reduce((s, e) => s + Number(e.amount), 0);
  const parts = [
    ...(fuelYear > 0 ? [{ key: "gasolina", label: "Gasolina", color: GAS_COLOR, v: fuelYear }] : []),
    ...KINDS.map((k) => ({ key: k.key, label: k.label, color: k.color, v: spent.filter((e) => e.kind === k.key).reduce((s, e) => s + Number(e.amount), 0) })).filter((x) => x.v > 0),
  ].sort((a, b) => b.v - a.v);

  // ---- próximos ----
  const upcoming = events.filter((e) => !e.done).sort((a, b) => a.date.localeCompare(b.date));
  const late = upcoming.filter((e) => e.date < today).length;

  // ---- calendario ----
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
  const dayEvents = sel ? byDay.get(sel) ?? [] : [];

  // ---- historial ----
  const kindsPresent = KINDS.filter((k) => events.some((e) => e.kind === k.key));
  const hist = yearEvents
    .filter((e) => e.done && (kindFilter === "all" || e.kind === kindFilter))
    .sort((a, b) => b.date.localeCompare(a.date));
  const groups = useMemo(() => {
    const m = new Map<number, Ev[]>();
    for (const e of hist) {
      const mo = Number(e.date.slice(5, 7)) - 1;
      m.set(mo, [...(m.get(mo) ?? []), e]);
    }
    return [...m.entries()].sort((a, b) => b[0] - a[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events, year, kindFilter]);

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

  const shownDay = sel ?? "";

  return (
    <main className="wrap xp">
      <header className="head">
        <div className="grow">
          <h1>Gastos</h1>
          <p className="sub">{car ? `${car.name} · mantenimiento y papeles` : "Mantenimiento y papeles"}</p>
        </div>
        <button className="addpill" onClick={() => openAdd()}>+ Apuntar</button>
      </header>

      {cars.length > 1 && (
        <div className="fchips scroll" role="tablist" aria-label="Coche">
          {cars.map((c) => (
            <button key={c.id} role="tab" aria-selected={c.id === carId} className={c.id === carId ? "on" : ""} onClick={() => pick(c.id)}>
              <i style={{ background: colorByKey(c.color)?.hex ?? "#D8E6FF" }} />
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* ---------- Resumen del año ---------- */}
      <section className="xhero" aria-label={`Gasto de ${year}`}>
        <div className="xhead">
          <button className="xyr" aria-label="Año anterior" onClick={() => setYear(year - 1)}>‹</button>
          <span>Gastado en {year}</span>
          <button className="xyr" aria-label="Año siguiente" disabled={year >= thisYear} onClick={() => setYear(year + 1)}>›</button>
        </div>
        <b className="xbig">{eur(totalYear)}</b>
        {totalYear > 0 ? (
          <>
            <div className="xstack" role="img" aria-label={parts.map((p) => `${p.label} ${eur(p.v)}`).join(", ")}>
              {parts.map((p) => <i key={p.key} style={{ width: `${(p.v / totalYear) * 100}%`, background: p.color }} />)}
            </div>
            <ul className="xleg">
              {parts.map((p) => (
                <li key={p.key}>
                  <i style={{ background: p.color }} />
                  <span>{p.label}</span>
                  <b>{eur(p.v)}</b>
                  <em>{Math.round((p.v / totalYear) * 100)}%</em>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="xempty">Cuando marques como hechas revisiones, seguros o reparaciones con su importe, o apuntes gasolina, aparecerán aquí.</p>
        )}
        <div className="xfoot">
          {planned > 0 && <span>Pendiente de pagar <b>{eur(planned)}</b></span>}
          <Link href="/repostajes">Ver gasolina ›</Link>
        </div>
      </section>

      {/* ---------- Próximos ---------- */}
      <section className="gcard" aria-labelledby="h-up">
        <div className="xtitle">
          <h2 id="h-up">Próximos</h2>
          {late > 0 ? <em className="dchip late">{late} vencido{late > 1 ? "s" : ""}</em> : upcoming.length > 0 ? <em className="dchip ok">{upcoming.length} pendiente{upcoming.length > 1 ? "s" : ""}</em> : null}
        </div>
        {upcoming.length === 0 ? (
          <div className="xnone">
            <p>Nada pendiente en {car?.name ?? "este coche"}.</p>
            <button className="xlink" onClick={() => openAdd()}>Apuntar una revisión, el seguro, la ITV…</button>
          </div>
        ) : (
          <div className="glist">
            {upcoming.slice(0, 5).map((e) => <EvRow key={e.id} e={e} today={today} onOpen={openEdit} onDone={openDone} nameOf={nameOf} showDone />)}
            {upcoming.length > 5 && <p className="xmore">y {upcoming.length - 5} más en el calendario</p>}
          </div>
        )}
      </section>

      {/* ---------- Calendario ---------- */}
      <section className="gcard" aria-label="Calendario">
        <div className="xcal">
          <button className="mbtn" aria-label="Mes anterior" onClick={() => setCursor(({ y, m }) => (m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 }))}>‹</button>
          <div className="xmonth">
            <b>{monthName(cursor.y, cursor.m)}</b>
            <span>{cursor.y}</span>
          </div>
          <button className="mbtn" aria-label="Mes siguiente" onClick={() => setCursor(({ y, m }) => (m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 }))}>›</button>
        </div>
        {(cursor.y !== new Date().getFullYear() || cursor.m !== new Date().getMonth()) && (
          <button className="xlink center" onClick={() => { const n = new Date(); setCursor({ y: n.getFullYear(), m: n.getMonth() }); }}>Ir a hoy</button>
        )}
        <div className="calgrid" role="grid">
          {["L", "M", "X", "J", "V", "S", "D"].map((d) => <span className="dow" key={d}>{d}</span>)}
          {cells.map((d, i) =>
            d === null ? <span key={`b${i}`} /> : (
              <button key={d} className={`day ${d === sel ? "sel" : ""} ${d === today ? "today" : ""}`} onClick={() => setSel(d === sel ? null : d)} aria-label={longDay(d)} aria-pressed={d === sel}>
                {Number(d.slice(8))}
                <span className="dots">
                  {(byDay.get(d) ?? []).slice(0, 3).map((e) => <i key={e.id} style={{ background: d === sel ? "#fff" : kindByKey(e.kind).color, opacity: e.done ? 0.5 : 1 }} />)}
                </span>
              </button>
            ),
          )}
        </div>
        {sel && (
          <div className="xday">
            <div className="xtitle">
              <h2>{longDay(shownDay)}</h2>
              <button className="xplus" onClick={() => openAdd(sel)} aria-label={`Apuntar algo el ${longDay(shownDay)}`}>+</button>
            </div>
            {dayEvents.length === 0 ? <p className="xnone-s">Nada apuntado este día.</p> : (
              <div className="glist">
                {dayEvents.map((e) => <EvRow key={e.id} e={e} today={today} onOpen={openEdit} onDone={openDone} nameOf={nameOf} showDone />)}
              </div>
            )}
          </div>
        )}
      </section>

      {/* ---------- Historial ---------- */}
      <section className="gcard" aria-labelledby="h-hist">
        <div className="xtitle">
          <h2 id="h-hist">Historial {year}</h2>
        </div>
        {kindsPresent.length > 1 && (
          <div className="fchips scroll inner" role="group" aria-label="Filtrar por tipo">
            <button className={kindFilter === "all" ? "on" : ""} onClick={() => setKindFilter("all")}>Todo</button>
            {kindsPresent.map((k) => (
              <button key={k.key} className={kindFilter === k.key ? "on" : ""} onClick={() => setKindFilter(k.key)}>
                <i style={{ background: k.color }} />{k.label}
              </button>
            ))}
          </div>
        )}
        {groups.length === 0 ? (
          <p className="xnone-s">Todavía no hay gastos hechos en {year}.</p>
        ) : (
          groups.map(([mo, list]) => (
            <div key={mo} className="xgroup">
              <div className="xgh">
                <span>{monthName(year, mo)}</span>
                <b>{eur(list.reduce((s, e) => s + Number(e.amount ?? 0), 0))}</b>
              </div>
              <div className="glist">
                {list.map((e) => <EvRow key={e.id} e={e} today={today} onOpen={openEdit} onDone={openDone} nameOf={nameOf} />)}
              </div>
            </div>
          ))
        )}
      </section>

      {/* ---------- Hojas ---------- */}
      {sheet && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="grab" aria-hidden="true" />
            {sheet.mode === "done" ? (
              <form className="fuel" onSubmit={submitDone} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <h2>¿Cuánto ha costado?</h2>
                <p className="xnone-s" style={{ marginTop: -6 }}>{sheet.ev.title} · {kindByKey(sheet.ev.kind).label}</p>
                <label className="ffld">Importe (€) <span className="opt">opcional</span>
                  <input inputMode="decimal" autoFocus placeholder="0" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
                </label>
                <button className="btn dark fillbtn" type="submit" disabled={busy}>{busy ? "Guardando…" : "Marcar como hecho"}</button>
              </form>
            ) : (
              <form className="fuel" onSubmit={sheet.mode === "add" ? submitAdd : submitEdit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                <h2>{sheet.mode === "add" ? "Apuntar gasto o cita" : "Editar"}</h2>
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
                <div className="two">
                  <label className="ffld">Fecha
                    <input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
                  </label>
                  <label className="ffld">Importe (€)
                    <input inputMode="decimal" placeholder="opcional" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
                  </label>
                </div>
                <div className="seg" role="group" aria-label="Estado">
                  <button type="button" className={!f.done ? "on" : ""} onClick={() => setF({ ...f, done: false })}>Pendiente</button>
                  <button type="button" className={f.done ? "on" : ""} onClick={() => setF({ ...f, done: true })}>Hecho / pagado</button>
                </div>
                <label className="ffld">Notas <span className="opt">opcional</span>
                  <input value={f.notes} maxLength={200} placeholder="Taller, qué se cambió…" onChange={(e) => setF({ ...f, notes: e.target.value })} />
                </label>
                <button className="btn dark fillbtn" type="submit" disabled={busy}>{busy ? "Guardando…" : sheet.mode === "add" ? "Guardar" : "Guardar cambios"}</button>
                {sheet.mode === "edit" && (
                  <>
                    {sheet.ev.done && canEdit(sheet.ev) && (
                      <button type="button" className="dangerlink" style={{ color: "#4a463f" }} onClick={() => undo(sheet.ev)}>Volver a pendiente</button>
                    )}
                    <button type="button" className="dangerlink" onClick={remove}>{confirmDel ? "Toca otra vez para borrar" : "Borrar"}</button>
                  </>
                )}
              </form>
            )}
          </div>
        </div>
      )}

      {msg && <div role="status" className={`gtoast ${msg.bad ? "bad" : ""}`}>{msg.t}</div>}
    </main>
  );
}
