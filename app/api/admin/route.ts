import { randomBytes, randomUUID } from "crypto";
import { CAR_COLORS } from "@/lib/colors";
import { db, garageSettings, getPerson, slug, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });
const clean = (s: unknown) => (typeof s === "string" ? s.trim().slice(0, 40) : "");

async function admin(req: Request) {
  const me = await getPerson(req);
  return me?.is_admin ? me : null;
}

export async function GET(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  if (!me.is_admin) return bad("solo administradores", 403);
  const sb = db();
  const [cars, people] = await Promise.all([
    sb.from("parking_cars").select("id,name,brand,model,color,plate,logo").order("sort").order("name"),
    sb.from("parking_people").select("id,name,token,is_admin").order("created_at"),
  ]);
  if (cars.error || people.error) return bad("db", 500);
  return Response.json({ me, cars: cars.data, people: people.data, garage: await garageSettings() });
}

export async function POST(req: Request) {
  const me = await admin(req);
  if (!me) return bad("solo administradores", 403);
  const b = await req.json().catch(() => ({}));
  const sb = db();

  switch (b.action) {
    case "addCar": {
      const name = clean(b.name);
      if (!name) return bad("falta el nombre");
      const { data: existing } = await sb.from("parking_cars").select("id,sort");
      const ids = new Set((existing ?? []).map((c) => c.id));
      const base = slug(name);
      let id = base;
      for (let i = 2; ids.has(id); i++) id = `${base}-${i}`;
      const sort = Math.max(0, ...(existing ?? []).map((c) => c.sort)) + 1;
      const { error } = await sb.from("parking_cars").insert({ id, name, sort });
      return error ? bad(error.message, 500) : Response.json({ ok: true, id });
    }
    case "renameCar": {
      const name = clean(b.name);
      if (!name) return bad("falta el nombre");
      const { error } = await sb.from("parking_cars").update({ name }).eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "updateCar": {
      const name = clean(b.name);
      if (!name) return bad("falta el nombre");
      const color = typeof b.color === "string" && CAR_COLORS.some((c) => c.key === b.color) ? b.color : null;
      const plate = (typeof b.plate === "string" ? b.plate : "").toUpperCase().replace(/[^A-Z0-9 -]/g, "").trim().slice(0, 12);
      const patch: Record<string, unknown> = { name, brand: clean(b.brand) || null, model: clean(b.model) || null, color, plate: plate || null };
      // logo: ausente = no tocar; null = quitar; data URL de imagen pequeña = guardar
      if (b.logo === null) patch.logo = null;
      else if (typeof b.logo === "string") {
        if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(b.logo) || b.logo.length > 80_000) return bad("imagen no válida o demasiado grande");
        patch.logo = b.logo;
      }
      const { error } = await sb.from("parking_cars").update(patch).eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "deleteCar": {
      await sb.from("parking").delete().eq("car", b.id);
      const { error } = await sb.from("parking_cars").delete().eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "addPerson": {
      const name = clean(b.name);
      if (!name) return bad("falta el nombre");
      const id = randomUUID().replace(/-/g, "").slice(0, 12);
      const token = randomBytes(24).toString("hex");
      const { error } = await sb.from("parking_people").insert({ id, name, token, is_admin: false });
      return error ? bad(error.message, 500) : Response.json({ ok: true, id });
    }
    case "renamePerson": {
      const name = clean(b.name);
      if (!name) return bad("falta el nombre");
      const { error } = await sb.from("parking_people").update({ name }).eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "regenToken": {
      const token = randomBytes(24).toString("hex");
      const { error } = await sb.from("parking_people").update({ token }).eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "deletePerson": {
      const { data: target } = await sb.from("parking_people").select("id,is_admin").eq("id", b.id).maybeSingle();
      if (!target) return bad("no existe", 404);
      if (target.is_admin) {
        const { data: admins } = await sb.from("parking_people").select("id").eq("is_admin", true);
        if ((admins ?? []).length <= 1) return bad("No puedes borrar al único administrador.");
      }
      const { error } = await sb.from("parking_people").delete().eq("id", b.id);
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    case "setGarage": {
      if (b.clear) {
        await sb.from("parking_settings").delete().eq("key", "garage");
        return Response.json({ ok: true });
      }
      const lat = Number(b.lat);
      const lng = Number(b.lng);
      const radius = Number(b.radius);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return bad("coordenadas no válidas");
      }
      const r = Number.isFinite(radius) ? Math.min(Math.max(radius, 10), 500) : 35;
      const { error } = await sb
        .from("parking_settings")
        .upsert({ key: "garage", value: { lat, lng, radius: r } }, { onConflict: "key" });
      return error ? bad(error.message, 500) : Response.json({ ok: true });
    }
    default:
      return bad("acción desconocida");
  }
}
