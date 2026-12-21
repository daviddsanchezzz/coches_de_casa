"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { peek, put } from "@/lib/cache";
import { useRouter } from "next/navigation";
import { CAR_COLORS, colorByKey } from "@/lib/colors";

type Car = { id: string; name: string; brand: string | null; model: string | null; color: string | null; plate: string | null; logo: string | null };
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
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ name: string; brand: string; model: string; color: string; plate: string; logo?: string | null }>({ name: "", brand: "", model: "", color: "", plate: "" });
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
    put("admin", j);
    setMeId(j.me.id);
    setCars(j.cars);
    setPeople(j.people);
    setGarage(j.garage);
    if (j.garage) setRadius(j.garage.radius);
    setReady(true);
  }, [router, say]);

  useLayoutEffect(() => {
    const c = peek<{ me: { id: string }; cars: Car[]; people: Person[]; garage: Garage }>("admin");
    if (!c) return;
    setMeId(c.me.id);
    setCars(c.cars);
    setPeople(c.people);
    setGarage(c.garage);
    if (c.garage) setRadius(c.garage.radius);
    setReady(true);
  }, []);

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

  function openEdit(c: Car) {
    if (editing === c.id) return setEditing(null);
    setDraft({ name: c.name, brand: c.brand ?? "", model: c.model ?? "", color: c.color ?? "", plate: c.plate ?? "", logo: c.logo });
    setEditing(c.id);
  }

  function pickLogo(file: File | undefined) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const S = 128;
      const k = Math.min(S / img.width, S / img.height, 1);
      const w = Math.max(1, Math.round(img.width * k));
      const h = Math.max(1, Math.round(img.height * k));
      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      cv.getContext("2d")!.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      setDraft((d) => ({ ...d, logo: cv.toDataURL("image/png") }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      say("No he podido leer esa imagen.", true);
    };
    img.src = url;
  }

  async function saveCar(id: string) {
    if (!draft.name.trim()) return say("Ponle un nombre al coche.", true);
    if (await act({ action: "updateCar", id, ...draft }, undefined, "Coche guardado")) setEditing(null);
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
      <div className="adm"><main className="page" aria-busy="true">
        <header className="head"><div className="grow"><h1>Ajustes</h1><p className="sub">Coches, familia y garaje</p></div></header>
        <div className="skel" style={{ height: 200, marginTop: 24 }} />
        <div className="skel" style={{ height: 260, marginTop: 20 }} />
      </main></div>
    );
  }

  return (
    <div className="adm">
      <main className="page">
        <header className="head">
          <div className="grow">
            <h1>Ajustes</h1>
            <p className="sub">Coches, familia y garaje</p>
          </div>
        </header>

        <div className="sec"><h2>Coches</h2><span>{cars.length}</span></div>
        <div className="group">
          {cars.map((c) => {
            const col = colorByKey(c.color);
            const open = editing === c.id;
            const sub = [[c.brand, c.model].filter(Boolean).join(" "), col?.label, c.plate].filter(Boolean).join(" · ") || "Sin datos todavía";
            return (
              <div className="li" key={c.id}>
                <div className="line">
                  <span className="av car" style={col ? { background: col.hex, color: col.key === "blanco" || col.key === "amarillo" || col.key === "plata" || col.key === "beige" ? "#232328" : "#fff", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" } : undefined}>{c.logo ? <span className="logodisc"><img className="carlogo" src={c.logo} alt="" /></span> : <CarIc />}</span>
                  <div className="who">
                    <b className="title">{c.name}</b>
                    <span className="meta">{sub}</span>
                  </div>
                  <button className="iconbtn" aria-label={`Borrar ${c.name}`} onClick={() => act({ action: "deleteCar", id: c.id }, `¿Borrar el coche ${c.name}? Se pierde su aparcamiento guardado y su pegatina dejará de funcionar.`, "Coche borrado")}><Trash /></button>
                </div>
                <div className="acts">
                  <button className="pill solid" aria-expanded={open} onClick={() => openEdit(c)}>{open ? "Cerrar" : "Editar datos"}</button>
                  <button className="pill" onClick={() => copy(`${origin}/aparcar?coche=${c.id}`, "Enlace de la pegatina copiado")}>Enlace de la pegatina</button>
                  <button className="pill" onClick={() => copy(`${origin}/repostar?coche=${c.id}`, "Enlace de repostaje copiado")}>Enlace de repostaje</button>
                </div>
                {open && (
                  <form className="edit" onSubmit={(e) => { e.preventDefault(); saveCar(c.id); }}>
                    <label className="fld">Nombre
                      <input value={draft.name} maxLength={40} placeholder="Cómo lo llamáis (p. ej. El Seat)" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                    </label>
                    <div className="two">
                      <label className="fld">Marca
                        <input value={draft.brand} maxLength={40} placeholder="Seat" onChange={(e) => setDraft({ ...draft, brand: e.target.value })} />
                      </label>
                      <label className="fld">Modelo
                        <input value={draft.model} maxLength={40} placeholder="Ibiza" onChange={(e) => setDraft({ ...draft, model: e.target.value })} />
                      </label>
                    </div>
                    <label className="fld">Matrícula
                      <input value={draft.plate} maxLength={12} placeholder="1234 ABC" autoCapitalize="characters" onChange={(e) => setDraft({ ...draft, plate: e.target.value.toUpperCase() })} />
                    </label>
                    <div className="fld" role="group" aria-label="Color">
                      Color{draft.color ? ` · ${colorByKey(draft.color)?.label}` : ""}
                      <div className="swatches">
                        {CAR_COLORS.map((k) => (
                          <button type="button" key={k.key} className={`sw ${draft.color === k.key ? "on" : ""}`} style={{ background: k.hex }} aria-label={k.label} aria-pressed={draft.color === k.key} onClick={() => setDraft({ ...draft, color: draft.color === k.key ? "" : k.key })} />
                        ))}
                      </div>
                    </div>
                    <div className="fld">
                      Logo o imagen
                      <div className="logorow">
                        <span className="av car big" style={colorByKey(draft.color) ? { background: colorByKey(draft.color)!.hex, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" } : undefined}>
                          {draft.logo ? <span className="logodisc"><img className="carlogo" src={draft.logo} alt="" /></span> : <CarIc />}
                        </span>
                        <label className="pill filebtn">
                          {draft.logo ? "Cambiar" : "Subir imagen"}
                          <input type="file" accept="image/*" onChange={(e) => { pickLogo(e.target.files?.[0]); e.target.value = ""; }} />
                        </label>
                        {draft.logo && <button type="button" className="pill" onClick={() => setDraft({ ...draft, logo: null })}>Quitar</button>}
                      </div>
                    </div>
                    <button className="primary tight" type="submit">Guardar</button>
                  </form>
                )}
              </div>
            );
          })}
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
