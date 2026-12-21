"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Car = { id: string; name: string };
type Person = { id: string; name: string; token: string; is_admin: boolean };
type Garage = { lat: number; lng: number; radius: number } | null;

const TINTS = ["#FFD3C2", "#D8E6FF", "#CDEFD3", "#FFE9A8", "#E7D6FF", "#FFD6E7"];
const tint = (i: number) => TINTS[i % TINTS.length];

const Icon = {
  back: <path d="M15 5l-7 7 7 7" />,
  lock: <><rect x="5" y="11" width="14" height="9" rx="3" /><path d="M8 11V8a4 4 0 018 0v3" /></>,
  trash: <><path d="M4 7h16" /><path d="M9 7V4h6v3" /><path d="M6 7l1 13h10l1-13" /></>,
  link: <><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1" /></>,
  share: <><path d="M12 15V4" /><path d="M8 8l4-4 4 4" /><path d="M5 13v6h14v-6" /></>,
  refresh: <><path d="M20 11a8 8 0 10-2.3 5.7" /><path d="M20 4v7h-7" /></>,
  pin: <><path d="M12 21s7-6.2 7-11.5A7 7 0 005 9.5C5 14.800 12 21 12 21z" /><circle cx="12" cy="9.500" r="2.500" /></>,
  car: <><path d="M4 15v-3l2-5h12l2 5v3" /><path d="M3 15h18v3H3z" /><circle cx="7.500" cy="18" r="1.500" /><circle cx="16.500" cy="18" r="1.500" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  check: <path d="M5 12l5 5 9-10" />,
};

function Ic({ n, size = 20, color = "currentColor" }: { n: keyof typeof Icon; size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {Icon[n]}
    </svg>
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
      <main className="wrap center">
        <div className="spinner" role="status" aria-label="Cargando" />
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="head">
        <a className="gear" href="/" aria-label="Volver">
          <Ic n="back" size={22} color="#2b2a33" />
        </a>
        <div className="grow">
          <h1>Ajustes</h1>
          <p className="sub lockline"><Ic n="lock" size={14} /> Solo tú puedes ver esta pantalla</p>
        </div>
      </header>

      <div className="stats" aria-label="Resumen">
        <span className="stat"><b>{cars.length}</b> {cars.length === 1 ? "coche" : "coches"}</span>
        <span className="stat"><b>{people.length}</b> {people.length === 1 ? "persona" : "personas"}</span>
        <span className={`stat ${garage ? "ok" : "warn"}`}>{garage ? "Garaje fijado" : "Garaje sin fijar"}</span>
      </div>

      {/* COCHES */}
      <section className="card pad" aria-labelledby="h-cars">
        <div className="sec-head">
          <span className="sec-ico" style={{ background: "#D8E6FF" }}><Ic n="car" size={22} /></span>
          <div className="grow">
            <h2 id="h-cars">Coches</h2>
            <p className="sub">Cada coche tiene su pegatina NFC</p>
          </div>
        </div>

        {cars.map((c, i) => (
          <div className="tile" key={c.id}>
            <div className="row">
              <span className="av square" style={{ background: tint(i + 1) }}><Ic n="car" size={22} /></span>
              <input
                className="plain"
                aria-label={`Nombre del coche ${c.name}`}
                defaultValue={c.name}
                maxLength={40}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== c.name) act({ action: "renameCar", id: c.id, name: v }, undefined, "Nombre guardado");
                  else e.target.value = c.name;
                }}
              />
              <button
                className="iconbtn danger"
                aria-label={`Borrar ${c.name}`}
                onClick={() => act({ action: "deleteCar", id: c.id }, `¿Borrar el coche ${c.name}? Se pierde su aparcamiento guardado y su pegatina dejará de funcionar.`, "Coche borrado")}
              >
                <Ic n="trash" size={20} />
              </button>
            </div>
            <button className="chip" onClick={() => copy(`${origin}/aparcar?coche=${c.id}`, "Enlace de la pegatina copiado")}>
              <Ic n="link" size={16} /> Copiar enlace de la pegatina
            </button>
          </div>
        ))}

        <form
          className="addrow"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "addCar", name: newCar }, undefined, "Coche añadido")) setNewCar("");
          }}
        >
          <input aria-label="Nuevo coche" placeholder="Nuevo coche (p. ej. Seat)" value={newCar} maxLength={40} onChange={(e) => setNewCar(e.target.value)} />
          <button className="iconbtn solid" type="submit" aria-label="Añadir coche" disabled={!newCar.trim()}><Ic n="plus" size={22} /></button>
        </form>
      </section>

      {/* FAMILIA */}
      <section className="card pad" aria-labelledby="h-people">
        <div className="sec-head">
          <span className="sec-ico" style={{ background: "#FFD3C2" }}><span className="emoji" aria-hidden="true">👨‍👩‍👧</span></span>
          <div className="grow">
            <h2 id="h-people">Familia</h2>
            <p className="sub">Cada uno abre su enlace una vez y listo</p>
          </div>
        </div>

        {people.map((p, i) => {
          const mine = p.id === meId;
          return (
            <div className="tile" key={p.id}>
              <div className="row">
                <span className="av" style={{ background: tint(i) }} aria-hidden="true">{p.name.charAt(0).toUpperCase()}</span>
                <div className="grow">
                  <input
                    className="plain"
                    aria-label={`Nombre de ${p.name}`}
                    defaultValue={p.name}
                    maxLength={40}
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v && v !== p.name) act({ action: "renamePerson", id: p.id, name: v }, undefined, "Nombre guardado");
                      else e.target.value = p.name;
                    }}
                  />
                  {(mine || p.is_admin) && <span className="badge">{mine ? "Tú · administrador" : "Administrador"}</span>}
                </div>
                {!mine && (
                  <button
                    className="iconbtn danger"
                    aria-label={`Quitar a ${p.name}`}
                    onClick={() => act({ action: "deletePerson", id: p.id }, `¿Quitar el acceso a ${p.name}? Su enlace dejará de funcionar.`, `${p.name} ya no tiene acceso`)}
                  >
                    <Ic n="trash" size={20} />
                  </button>
                )}
              </div>
              <div className="actions2">
                <button className="chip primary" onClick={() => share(p)}><Ic n="share" size={16} /> Compartir enlace</button>
                <button className="chip" onClick={() => copy(`${origin}/?t=${p.token}`, "Enlace copiado")}><Ic n="link" size={16} /> Copiar</button>
                <button
                  className="chip"
                  aria-label={`Generar un enlace nuevo para ${p.name}`}
                  onClick={() => act({ action: "regenToken", id: p.id }, `¿Generar un enlace nuevo para ${p.name}? El anterior dejará de funcionar.`, "Enlace nuevo generado")}
                >
                  <Ic n="refresh" size={16} /> Renovar
                </button>
              </div>
            </div>
          );
        })}

        <form
          className="addrow"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await act({ action: "addPerson", name: newPerson }, undefined, "Persona añadida")) setNewPerson("");
          }}
        >
          <input aria-label="Nueva persona" placeholder="Nueva persona (p. ej. Mamá)" value={newPerson} maxLength={40} onChange={(e) => setNewPerson(e.target.value)} />
          <button className="iconbtn solid" type="submit" aria-label="Añadir persona" disabled={!newPerson.trim()}><Ic n="plus" size={22} /></button>
        </form>
      </section>

      {/* GARAJE */}
      <section className="card pad" aria-labelledby="h-garage">
        <div className="sec-head">
          <span className="sec-ico" style={{ background: "#FFE9A8" }}><Ic n="pin" size={22} /></span>
          <div className="grow">
            <h2 id="h-garage">Garaje</h2>
            <p className="sub">Para saber cuándo un coche está dentro</p>
          </div>
        </div>

        <div className={`gstate ${garage ? "ok" : "warn"}`}>
          {garage ? (
            <>
              <span className="gdot"><Ic n="check" size={16} color="#14532d" /></span>
              <div className="grow">
                <b>Ubicación guardada</b>
                <a href={`https://www.google.com/maps?q=${garage.lat},${garage.lng}`} target="_blank" rel="noreferrer">Ver en el mapa</a>
              </div>
            </>
          ) : (
            <div className="grow">
              <b>Aún no está fijado</b>
              <span>Ponte en la puerta del garaje y pulsa el botón.</span>
            </div>
          )}
        </div>

        <div className="slider">
          <label htmlFor="radius">Radio de detección <b>{radius} m</b></label>
          <input id="radius" type="range" min={10} max={150} step={5} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
          <p className="note">Si el coche aparca dentro de este radio, cuenta como garaje.</p>
        </div>

        <button className="btn dark" onClick={useHere}><Ic n="pin" size={18} /> {garage ? "Actualizar con mi ubicación" : "Usar mi ubicación actual"}</button>
        {garage && (
          <div className="actions2">
            <button className="chip" onClick={() => act({ action: "setGarage", lat: garage.lat, lng: garage.lng, radius }, undefined, "Radio guardado")}>Guardar radio</button>
            <button className="chip" onClick={() => act({ action: "setGarage", clear: true }, "¿Quitar la ubicación del garaje?", "Ubicación quitada")}>Quitar ubicación</button>
          </div>
        )}
      </section>

      {toast && <div className={`toast ${toast.bad ? "bad" : ""}`} role="status">{toast.text}</div>}
    </main>
  );
}
