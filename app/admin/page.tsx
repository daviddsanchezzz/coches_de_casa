"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Car = { id: string; name: string };
type Person = { id: string; name: string; token: string; is_admin: boolean };
type Garage = { lat: number; lng: number; radius: number } | null;

const Trash = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></svg>
);
const CarIc = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 15v-3l2-5h12l2 5v3" /><path d="M3 15h18v3H3z" /><circle cx="7.5" cy="18" r="1.5" /><circle cx="16.5" cy="18" r="1.5" /></svg>
);

function Back() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
  );
}

export default function Admin() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [meId, setMeId] = useState("");
  const [cars, setCars] = useState<Car[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [garage, setGarage] = useState<Garage>(null);
  const [radius, setRadius] = useState(35);
  const [newCar, setNewCar] = useState("");
  const [newPerson, setNewPerson] = useState("");
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const say = useCallback((text: string, bad = false) => {
    setToast({ text, bad });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const load = useCallback(async () => {
    const r = await fetch("/api/admin", { cache: "no-store" });
    // Quien no es administrador no ve ni que esta pantalla existe: vuelve al inicio.
    if (r.status === 401 || r.status === 403) return router.replace("/");
    if (!r.ok) return say("No he podido cargar los ajustes.", true);
    const j = await r.json();
    setMeId(j.me.id);
    setCars(j.cars);
    setPeople(j.people);
    setGarage(j.garage);
    if (j.garage) setRadius(j.garage.radius);
    setReady(true);
  }, [router, say]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(body: Record<string, unknown>, confirmText?: string, ok?: string) {
    if (confirmText && !window.confirm(confirmText)) return false;
    const r = await fetch("/api/admin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!r.ok) {
      const j = await r.json().catch(() => ({}));
      say(j.error ?? "No se ha podido hacer el cambio.", true);
      return false;
    }
    if (ok) say(ok);
    await load();
    return true;
  }

  async function copy(text: string, ok: string) {
    try {
      await navigator.clipboard.writeText(text);
      say(ok);
    } catch {
      window.prompt("Copia el enlace:", text);
    }
  }

  async function share(p: Person) {
    const url = `${origin}/?t=${p.token}`;
    const text = `Hola ${p.name}, abre este enlace en tu móvil para usar Coches de casa:`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "Coches de casa", text, url });
        return;
      } catch {
        return;
      }
    }
    copy(url, "Enlace copiado");
  }

  function useHere() {
    if (!navigator.geolocation) return say("Este móvil no da la ubicación.", true);
    say("Buscando tu ubicación…");
    navigator.geolocation.getCurrentPosition(
      (pos) => act({ action: "setGarage", lat: pos.coords.latitude, lng: pos.coords.longitude, radius }, undefined, "Garaje guardado"),
      () => say("No he podido obtener la ubicación. Revisa el permiso del navegador.", true),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  if (!ready) {
    return (
      <div className="adm"><div className="loading"><div className="spinner" role="status" aria-label="Cargando" /></div></div>
    );
  }

  return (
    <div className="adm">
      <main className="page">
        <div className="bar">
          <a className="back" href="/" aria-label="Volver"><Back /></a>
          <h1>Ajustes</h1>
        </div>

        <div className="sec"><h2>Coches</h2><span>{cars.length}</span></div>
        <div className="group">
          {cars.map((c) => (
            <div className="li" key={c.id}>
              <div className="line">
                <span className="av car"><CarIc /></span>
                <div className="who">
                  <input
                    className="name"
                    aria-label={`Nombre del coche ${c.name}`}
                    defaultValue={c.name}
                    maxLength={40}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== c.name) act({ action: "renameCar", id: c.id, name: v }, undefined, "Guardado");
                      else e.target.value = c.name;
                    }}
                  />
                  <span className="meta">Pegatina NFC</span>
                </div>
                <button className="iconbtn" aria-label={`Borrar ${c.name}`} onClick={() => act({ action: "deleteCar", id: c.id }, `¿Borrar el coche ${c.name}? Se pierde su aparcamiento guardado y su pegatina dejará de funcionar.`, "Coche borrado")}><Trash /></button>
              </div>
              <div className="acts">
                <button className="pill" onClick={() => copy(`${origin}/aparcar?coche=${c.id}`, "Enlace de la pegatina copiado")}>Copiar enlace de la pegatina</button>
              </div>
            </div>
          ))}
          <form
            className="add"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ action: "addCar", name: newCar }, undefined, "Coche añadido")) setNewCar("");
            }}
          >
            <input aria-label="Nuevo coche" placeholder="Añadir coche" value={newCar} maxLength={40} onChange={(e) => setNewCar(e.target.value)} />
            <button type="submit" disabled={!newCar.trim()}>Añadir</button>
          </form>
        </div>

        <div className="sec"><h2>Familia</h2><span>{people.length}</span></div>
        <div className="group">
          {people.map((p) => {
            const mine = p.id === meId;
            return (
              <div className="li" key={p.id}>
                <div className="line">
                  <span className="av" aria-hidden="true">{p.name.charAt(0).toUpperCase()}</span>
                  <div className="who">
                    <input
                      className="name"
                      aria-label={`Nombre de ${p.name}`}
                      defaultValue={p.name}
                      maxLength={40}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && v !== p.name) act({ action: "renamePerson", id: p.id, name: v }, undefined, "Guardado");
                        else e.target.value = p.name;
                      }}
                    />
                    <span className={`meta ${p.is_admin ? "admin" : ""}`}>{p.is_admin ? "Administrador" : "Acceso por enlace"}</span>
                  </div>
                  {!mine && (
                    <button className="iconbtn" aria-label={`Quitar a ${p.name}`} onClick={() => act({ action: "deletePerson", id: p.id }, `¿Quitar el acceso a ${p.name}? Su enlace dejará de funcionar.`, `${p.name} ya no tiene acceso`)}><Trash /></button>
                  )}
                </div>
                <div className="acts">
                  <button className="pill solid" onClick={() => share(p)}>Compartir</button>
                  <button className="pill" onClick={() => copy(`${origin}/?t=${p.token}`, "Enlace copiado")}>Copiar enlace</button>
                  <button className="pill" onClick={() => act({ action: "regenToken", id: p.id }, `¿Generar un enlace nuevo para ${p.name}? El anterior dejará de funcionar.`, "Enlace nuevo generado")}>Renovar</button>
                </div>
              </div>
            );
          })}
          <form
            className="add"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ action: "addPerson", name: newPerson }, undefined, "Persona añadida")) setNewPerson("");
            }}
          >
            <input aria-label="Nueva persona" placeholder="Añadir persona" value={newPerson} maxLength={40} onChange={(e) => setNewPerson(e.target.value)} />
            <button type="submit" disabled={!newPerson.trim()}>Añadir</button>
          </form>
        </div>
        <p className="foot">Cada persona abre su enlace una vez en su móvil y queda guardado. Si renuevas el enlace o quitas a alguien, el anterior deja de funcionar.</p>

        <div className="sec"><h2>Garaje</h2></div>
        <div className="group">
          <div className="li">
            <div className="kv">
              <b className={`state ${garage ? "ok" : ""}`}>{garage ? "Ubicación fijada" : "Sin fijar"}</b>
              {garage && <a href={`https://www.google.com/maps?q=${garage.lat},${garage.lng}`} target="_blank" rel="noreferrer">Ver en el mapa</a>}
            </div>
          </div>
          <div className="li">
            <div className="kv">Radio de detección <span>{radius} m</span></div>
            <input aria-label="Radio de detección en metros" type="range" min={10} max={150} step={5} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
          </div>
        </div>
        <p className="foot">{garage ? "Si un coche aparca dentro del radio, cuenta como garaje." : "Colócate en la puerta del garaje y pulsa el botón. Si un coche aparca dentro del radio, cuenta como garaje."}</p>
        <button className="primary" onClick={useHere}>{garage ? "Actualizar con mi ubicación" : "Usar mi ubicación actual"}</button>
        {garage && (
          <>
            <button className="secondary" onClick={() => act({ action: "setGarage", lat: garage.lat, lng: garage.lng, radius }, undefined, "Radio guardado")}>Guardar radio</button>
            <button className="secondary" onClick={() => act({ action: "setGarage", clear: true }, "¿Quitar la ubicación del garaje?", "Ubicación quitada")}>Quitar ubicación</button>
          </>
        )}

        {toast && <div className={`toast ${toast.bad ? "bad" : ""}`} role="status">{toast.text}</div>}
      </main>
    </div>
  );
}
