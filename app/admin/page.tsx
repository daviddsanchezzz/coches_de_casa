"use client";

import { useCallback, useEffect, useState } from "react";

type Car = { id: string; name: string };
type Person = { id: string; name: string; token: string; is_admin: boolean };
type Garage = { lat: number; lng: number; radius: number } | null;

export default function Admin() {
  const [state, setState] = useState<"loading" | "denied" | "ok">("loading");
  const [meId, setMeId] = useState("");
  const [cars, setCars] = useState<Car[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [garage, setGarage] = useState<Garage>(null);
  const [radius, setRadius] = useState("35");
  const [newCar, setNewCar] = useState("");
  const [newPerson, setNewPerson] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const load = useCallback(async () => {
    const r = await fetch("/api/admin", { cache: "no-store" });
    if (r.status === 401 || r.status === 403) return setState("denied");
    if (!r.ok) return setMsg("No he podido cargar los ajustes.");
    const j = await r.json();
    setMeId(j.me.id);
    setCars(j.cars);
    setPeople(j.people);
    setGarage(j.garage);
    if (j.garage) setRadius(String(j.garage.radius));
    setState("ok");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return false;
    setMsg(null);
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      setMsg(j.error ?? "No se ha podido hacer el cambio.");
      return false;
    }
    await load();
    return true;
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
      setTimeout(() => setCopied(""), 1800);
    } catch {
      window.prompt("Copia el enlace:", text);
    }
  }

  function useHere() {
    setMsg(null);
    if (!navigator.geolocation) return setMsg("Este móvil no da la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (pos) => act({ action: "setGarage", lat: pos.coords.latitude, lng: pos.coords.longitude, radius: Number(radius) }),
      () => setMsg("No he podido obtener la ubicación. Revisa el permiso del navegador."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  if (state === "denied") {
    return (
      <main className="wrap center">
        <p className="big">Solo para administradores</p>
        <a className="btn ghost" href="/">Volver</a>
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="head">
        <a className="gear" href="/" aria-label="Volver">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2b2a33" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <h1>Ajustes</h1>
      </header>

      {msg && <p className="err" role="alert">{msg}</p>}

      <section className="card pad">
        <h2>Coches</h2>
        {cars.map((c) => (
          <div className="item" key={c.id}>
            <div className="row">
              <input
                aria-label={`Nombre del coche ${c.name}`}
                defaultValue={c.name}
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.name && act({ action: "renameCar", id: c.id, name: e.target.value })}
              />
              <button className="btn small ghost" onClick={() => act({ action: "deleteCar", id: c.id }, `¿Borrar el coche ${c.name}? Se pierde su aparcamiento guardado y su pegatina dejará de funcionar.`)}>Borrar</button>
            </div>
            <button className="linkbtn" onClick={() => copy(`${origin}/aparcar?coche=${c.id}`, `car-${c.id}`)}>
              {copied === `car-${c.id}` ? "Enlace copiado" : "Copiar enlace de la pegatina"}
            </button>
          </div>
        ))}
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "addCar", name: newCar })) setNewCar("");
          }}
        >
          <input aria-label="Nuevo coche" placeholder="Nuevo coche (p. ej. Seat)" value={newCar} onChange={(e) => setNewCar(e.target.value)} />
          <button className="btn small dark" type="submit">Añadir</button>
        </form>
      </section>

      <section className="card pad">
        <h2>Familia y acceso</h2>
        <p className="note">Cada persona abre su enlace una vez en su móvil y queda guardado. Si lo regeneras o borras a la persona, el enlace viejo deja de funcionar.</p>
        {people.map((p) => (
          <div className="item" key={p.id}>
            <div className="row">
              <input
                aria-label={`Nombre de ${p.name}`}
                defaultValue={p.name}
                onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== p.name && act({ action: "renamePerson", id: p.id, name: e.target.value })}
              />
              <button className="btn small ghost" onClick={() => act({ action: "deletePerson", id: p.id }, `¿Quitar el acceso a ${p.name}? Su enlace dejará de funcionar.`)} disabled={p.id === meId}>Quitar</button>
            </div>
            <label className="check">
              <input type="checkbox" checked={p.is_admin} onChange={(e) => act({ action: "setAdmin", id: p.id, is_admin: e.target.checked })} />
              Administrador
            </label>
            <div className="row">
              <button className="linkbtn" onClick={() => copy(`${origin}/?t=${p.token}`, `p-${p.id}`)}>
                {copied === `p-${p.id}` ? "Enlace copiado" : "Copiar enlace personal"}
              </button>
              <button className="linkbtn" onClick={() => act({ action: "regenToken", id: p.id }, `¿Generar un enlace nuevo para ${p.name}? El anterior dejará de funcionar.`)}>
                Regenerar
              </button>
            </div>
          </div>
        ))}
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "addPerson", name: newPerson })) setNewPerson("");
          }}
        >
          <input aria-label="Nueva persona" placeholder="Nueva persona (p. ej. Mamá)" value={newPerson} onChange={(e) => setNewPerson(e.target.value)} />
          <button className="btn small dark" type="submit">Añadir</button>
        </form>
      </section>

      <section className="card pad">
        <h2>Garaje</h2>
        <p className="note">
          {garage
            ? `Ubicación guardada: ${garage.lat.toFixed(5)}, ${garage.lng.toFixed(5)}.`
            : "Aún no está fijada. Colócate en la puerta del garaje y pulsa el botón."}{" "}
          Si el coche aparca dentro del radio, cuenta como garaje.
        </p>
        <div className="row">
          <label className="grow" htmlFor="radius">Radio (metros)</label>
          <input id="radius" type="number" inputMode="numeric" min={10} max={500} value={radius} onChange={(e) => setRadius(e.target.value)} style={{ maxWidth: 110 }} />
        </div>
        <button className="btn dark" onClick={useHere}>Usar mi ubicación actual</button>
        {garage && (
          <button className="btn ghost" onClick={() => act({ action: "setGarage", clear: true })}>Quitar ubicación</button>
        )}
      </section>
    </main>
  );
}
