"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import { colorByKey } from "@/lib/colors";
import PageSkeleton from "@/components/PageSkeleton";

type Row = { id: string; car: string; person: string | null; liters: number | null; euros: number | null; km: number | null; created_at: string };
type Car = { id: string; name: string; color: string | null };
type Person = { id: string; name: string };
type Data = { me: { id: string; is_admin: boolean }; rows: Row[]; cars: Car[]; people: Person[] };

const eur = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR" });
const lit = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} L`;
const pad = (n: number) => String(n).padStart(2, "0");
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dateInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const labelOf = (k: string) => {
  const [y, m] = k.split("-").map(Number);
  const t = new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const shift = (k: string, delta: number) => {
  const [y, m] = k.split("-").map(Number);
  return keyOf(new Date(y, m - 1 + delta, 1));
};
const toNum = (s: string) => Number(s.replace(",", "."));

type Sum = { euros: number; liters: number; n: number };
const add = (s: Sum, r: Row): Sum => ({ euros: s.euros + (r.euros ?? 0), liters: s.liters + (r.liters ?? 0), n: s.n + 1 });
const zero: Sum = { euros: 0, liters: 0, n: 0 };

export default function Repostajes() {
  const [phase, setPhase] = useState<"loading" | "ok" | "error">("loading");
  const [err, setErr] = useState("");
  const [data, setData] = useState<Data | null>(null);
  const [month, setMonth] = useState(keyOf(new Date()));
  const [carFilter, setCarFilter] = useState("all");
  const [view, setView] = useState<"coche" | "persona">("coche");
  const [sheet, setSheet] = useState<null | { mode: "pick" } | { mode: "month" } | { mode: "edit"; row: Row }>(null);
  const [pickYear, setPickYear] = useState(new Date().getFullYear());
  const [form, setForm] = useState({ liters: "", euros: "", km: "", date: "", car: "" });
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ t: string; bad?: boolean } | null>(null);
  const started = useRef(false);

  const flash = (t: string, bad = false) => {
    setToast({ t, bad });
    setTimeout(() => setToast(null), 2600);
  };

  const load = async () => {
    const r = await fetch("/api/fuel/all", { cache: "no-store" });
    if (r.status === 401) {
      setErr("Este móvil aún no tiene tu enlace personal. Pídeselo a quien administra la app y ábrelo una vez.");
      return setPhase("error");
    }
    if (!r.ok) {
      setErr("No he podido cargar los repostajes.");
      return setPhase("error");
    }
    const j: Data = await r.json();
    put("fuel_all", j);
    setData(j);
    setPhase("ok");
  };

  useLayoutEffect(() => {
    const c = peek<Data>("fuel_all");
    if (c?.me) {
      setData(c);
      setPhase("ok");
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const t = new URLSearchParams(window.location.search).get("t");
      if (t) await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ t }) });
      await load();
    })();
  }, []);

  const rows = data?.rows ?? [];
  const cars = data?.cars ?? [];
  const people = data?.people ?? [];
  const now = keyOf(new Date());
  const withData = useMemo(() => new Set(rows.map((r) => keyOf(new Date(r.created_at)))), [rows]);

  const inMonth = useMemo(
    () => rows.filter((r) => keyOf(new Date(r.created_at)) === month && (carFilter === "all" || r.car === carFilter)),
    [rows, month, carFilter],
  );
  const total = inMonth.reduce(add, zero);
  const priced = inMonth.filter((r) => r.euros && r.liters);
  const avg = priced.length ? priced.reduce((s, r) => s + r.euros!, 0) / priced.reduce((s, r) => s + r.liters!, 0) : null;

  const nameOf = (id: string | null) => people.find((p) => p.id === id)?.name ?? "Alguien";
  const carOf = (id: string) => cars.find((c) => c.id === id);
  const groups: [string, Sum][] = (() => {
    const m = new Map<string, Sum>();
    for (const r of inMonth) {
      const k = view === "coche" ? r.car : r.person ?? "?";
      m.set(k, add(m.get(k) ?? zero, r));
    }
    return [...m.entries()].sort((a, b) => b[1].euros - a[1].euros);
  })();
  const maxEur = Math.max(1, ...groups.map(([, s]) => s.euros));
  const money = (s: Sum) => (s.euros > 0 ? eur(s.euros) : s.liters > 0 ? lit(s.liters) : "—");
  const canEdit = (r: Row) => !!data && (r.person === data.me.id || data.me.is_admin);

  function openEdit(r: Row) {
    if (!canEdit(r)) return;
    setForm({
      liters: r.liters !== null ? String(r.liters).replace(".", ",") : "",
      euros: r.euros !== null ? String(r.euros).replace(".", ",") : "",
      km: r.km !== null ? String(r.km) : "",
      date: dateInput(r.created_at),
      car: r.car,
    });
    setSheet({ mode: "edit", row: r });
  }

  async function saveEdit() {
    if (sheet?.mode !== "edit" || busy) return;
    setBusy(true);
    const [y, m, d] = form.date.split("-").map(Number);
    const orig = new Date(sheet.row.created_at);
    // conserva la hora original; solo cambia el día
    const at = new Date(y, m - 1, d, orig.getHours(), orig.getMinutes()).toISOString();
    const r = await fetch("/api/fuel", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: sheet.row.id, liters: form.liters, euros: form.euros, km: form.km, car: form.car, at }),
    });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido guardarlo.", true);
    }
    setSheet(null);
    flash("Repostaje actualizado");
    await load();
  }

  async function removeRow() {
    if (sheet?.mode !== "edit" || busy) return;
    if (!window.confirm("¿Borrar este repostaje?")) return;
    setBusy(true);
    const r = await fetch("/api/fuel", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: sheet.row.id }) });
    setBusy(false);
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      return flash(j.error ?? "No he podido borrarlo.", true);
    }
    setSheet(null);
    flash("Repostaje borrado");
    await load();
  }

  if (phase === "loading") return <PageSkeleton title="Gasolina" sub="Lo que se ha echado cada mes" />;
  if (phase === "error" && !data) {
    return (
      <main className="wrap center">
        <p className="big">Vaya…</p>
        <p className="msg">{err}</p>
        <a className="btn ghost" href="/">Ir al inicio</a>
      </main>
    );
  }

  return (
    <main className="wrap gas">
      <header className="head">
        <div className="grow">
          <h1>Gasolina</h1>
          <p className="sub">Lo que se ha echado cada mes</p>
        </div>
        {cars.length === 1 ? (
          <a className="addpill" href={`/repostar?coche=${cars[0].id}`}>+ Repostar</a>
        ) : (
          cars.length > 1 && <button className="addpill" onClick={() => setSheet({ mode: "pick" })}>+ Repostar</button>
        )}
      </header>

      <div className="mnav">
        <button className="mbtn" aria-label="Mes anterior" onClick={() => setMonth(shift(month, -1))}>‹</button>
        <button className="mlabel" onClick={() => { setPickYear(Number(month.slice(0, 4))); setSheet({ mode: "month" }); }} aria-haspopup="dialog">
          {labelOf(month)} <span aria-hidden="true">▾</span>
        </button>
        <button className="mbtn" aria-label="Mes siguiente" disabled={month >= now} onClick={() => setMonth(shift(month, 1))}>›</button>
      </div>

      {cars.length > 1 && (
        <div className="fchips scroll" role="group" aria-label="Filtrar por coche">
          <button className={carFilter === "all" ? "on" : ""} onClick={() => setCarFilter("all")}>Todos</button>
          {cars.map((c) => (
            <button key={c.id} className={carFilter === c.id ? "on" : ""} onClick={() => setCarFilter(c.id)}>
              <i style={{ background: colorByKey(c.color)?.hex ?? "#D8E6FF" }} />{c.name}
            </button>
          ))}
        </div>
      )}

      <section className="gsum" aria-label="Resumen del mes">
        <div className="gmain">
          <span>Total</span>
          <b>{total.euros > 0 ? eur(total.euros) : total.liters > 0 ? lit(total.liters) : "0,00 €"}</b>
        </div>
        <div className="gmini"><span>Litros</span><b>{total.liters > 0 ? lit(total.liters) : "—"}</b></div>
        <div className="gmini"><span>€/L</span><b>{avg ? avg.toLocaleString("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : "—"}</b></div>
        <div className="gmini"><span>Veces</span><b>{total.n}</b></div>
      </section>

      {total.n === 0 ? (
        <p className="gempty">Sin repostajes este mes.</p>
      ) : (
        <>
          {groups.length > 0 && (
            <section className="card gcard" aria-label="Reparto">
              <div className="seg" role="group" aria-label="Ver por">
                <button className={view === "coche" ? "on" : ""} onClick={() => setView("coche")}>Por coche</button>
                <button className={view === "persona" ? "on" : ""} onClick={() => setView("persona")}>Por persona</button>
              </div>
              {groups.map(([k, s]) => (
                <div className="gbar" key={k}>
                  <div className="gtop">
                    {view === "coche" && <span className="dot" style={{ background: colorByKey(carOf(k)?.color)?.hex ?? "#D8E6FF" }} />}
                    <b>{view === "coche" ? carOf(k)?.name ?? "Coche" : nameOf(k)}</b>
                    <span className="gval">{money(s)}</span>
                  </div>
                  <div className="bar"><i style={{ width: `${(s.euros / maxEur) * 100}%` }} /></div>
                </div>
              ))}
            </section>
          )}

          <section className="card gcard" aria-label="Repostajes">
            <h2>Repostajes</h2>
            <div className="glist">
              {inMonth.map((r) => {
                const d = new Date(r.created_at);
                const editable = canEdit(r);
                const Tag = editable ? "button" : "div";
                return (
                  <Tag key={r.id} className={`grow2 ${editable ? "tap" : ""}`} {...(editable ? { onClick: () => openEdit(r), "aria-label": "Editar repostaje" } : {})}>
                    <span className="gdate"><b>{d.getDate()}</b><i>{d.toLocaleDateString("es-ES", { month: "short" }).replace(".", "")}</i></span>
                    <span className="gbody">
                      <b>{[r.euros !== null && eur(r.euros), r.liters !== null && lit(r.liters)].filter(Boolean).join(" · ")}</b>
                      <span>{[carOf(r.car)?.name, nameOf(r.person), r.km !== null && `${r.km.toLocaleString("es-ES")} km`].filter(Boolean).join(" · ")}</span>
                    </span>
                    {editable && <span className="chev" aria-hidden="true">›</span>}
                  </Tag>
                );
              })}
            </div>
          </section>
        </>
      )}

      {sheet && (
        <div className="overlay" onClick={() => setSheet(null)}>
          <div className="sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="grab" aria-hidden="true" />
            {sheet.mode === "month" ? (
              <>
                <div className="yrow">
                  <button className="mbtn" aria-label="Año anterior" onClick={() => setPickYear(pickYear - 1)}>‹</button>
                  <h2>{pickYear}</h2>
                  <button className="mbtn" aria-label="Año siguiente" disabled={pickYear >= new Date().getFullYear()} onClick={() => setPickYear(pickYear + 1)}>›</button>
                </div>
                <div className="mgrid">
                  {Array.from({ length: 12 }, (_, i) => {
                    const k = `${pickYear}-${pad(i + 1)}`;
                    const label = new Date(pickYear, i, 1).toLocaleDateString("es-ES", { month: "short" }).replace(".", "");
                    return (
                      <button key={k} className={`mcell ${k === month ? "on" : ""}`} disabled={k > now} onClick={() => { setMonth(k); setSheet(null); }}>
                        {label.charAt(0).toUpperCase() + label.slice(1)}
                        {withData.has(k) && <i aria-label="con repostajes" />}
                      </button>
                    );
                  })}
                </div>
                <button className="dangerlink" style={{ color: "#4a463f" }} onClick={() => { setMonth(now); setSheet(null); }}>Ir al mes actual</button>
              </>
            ) : sheet.mode === "pick" ? (
              <>
                <h2>¿Qué coche?</h2>
                <div className="pickgrid">
                  {cars.map((c) => (
                    <a key={c.id} className="pick" href={`/repostar?coche=${c.id}`}>
                      <i style={{ background: colorByKey(c.color)?.hex ?? "#D8E6FF" }} />{c.name}
                    </a>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h2>Editar repostaje</h2>
                <div className="two">
                  <label className="ffld">Litros
                    <input inputMode="decimal" value={form.liters} onChange={(e) => setForm({ ...form, liters: e.target.value })} />
                  </label>
                  <label className="ffld">Importe (€)
                    <input inputMode="decimal" value={form.euros} onChange={(e) => setForm({ ...form, euros: e.target.value })} />
                  </label>
                </div>
                <div className="two">
                  <label className="ffld">Fecha
                    <input type="date" value={form.date} max={dateInput(new Date().toISOString())} onChange={(e) => setForm({ ...form, date: e.target.value })} />
                  </label>
                  <label className="ffld">Kilómetros
                    <input inputMode="numeric" value={form.km} placeholder="opcional" onChange={(e) => setForm({ ...form, km: e.target.value })} />
                  </label>
                </div>
                {cars.length > 1 && (
                  <div className="fld2" role="group" aria-label="Coche">
                    <span>Coche</span>
                    <div className="fchips left">
                      {cars.map((c) => (
                        <button key={c.id} className={form.car === c.id ? "on" : ""} onClick={() => setForm({ ...form, car: c.id })}>
                          <i style={{ background: colorByKey(c.color)?.hex ?? "#D8E6FF" }} />{c.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {form.liters && form.euros && toNum(form.liters) > 0 && toNum(form.euros) > 0 && (
                  <p className="note">{(toNum(form.euros) / toNum(form.liters)).toLocaleString("es-ES", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} €/L</p>
                )}
                <button className="btn dark fillbtn" disabled={busy || (!form.liters && !form.euros)} onClick={saveEdit}>{busy ? "Guardando…" : "Guardar cambios"}</button>
                <button className="dangerlink" disabled={busy} onClick={removeRow}>Borrar repostaje</button>
              </>
            )}
          </div>
        </div>
      )}

      {toast && <div role="status" className={`gtoast ${toast.bad ? "bad" : ""}`}>{toast.t}</div>}
    </main>
  );
}
