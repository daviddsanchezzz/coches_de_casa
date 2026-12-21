import { db, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });
const num = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

export async function GET(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const car = new URL(req.url).searchParams.get("car") ?? "";
  const sb = db();
  const [fuel, people] = await Promise.all([
    sb.from("parking_fuel").select("id,person,liters,euros,km,created_at").eq("car", car).order("created_at", { ascending: false }).limit(60),
    sb.from("parking_people").select("id,name"),
  ]);
  if (fuel.error || people.error) return bad("db", 500);
  return Response.json({ me, rows: fuel.data, people: people.data });
}

export async function POST(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: carRow } = await sb.from("parking_cars").select("id").eq("id", b.car).maybeSingle();
  if (!carRow) return bad("coche desconocido");

  const liters = num(b.liters);
  const euros = num(b.euros);
  const km = num(b.km);
  if ([liters, euros, km].some((n) => Number.isNaN(n))) return bad("Revisa los números.");
  if (liters === null && euros === null) return bad("Pon los litros o los euros.");
  if (liters !== null && (liters <= 0 || liters > 200)) return bad("Los litros no parecen correctos.");
  if (euros !== null && (euros <= 0 || euros > 500)) return bad("El importe no parece correcto.");
  if (km !== null && (km < 0 || km > 2_000_000)) return bad("Los kilómetros no parecen correctos.");

  const { error } = await sb.from("parking_fuel").insert({
    car: carRow.id,
    person: me.id,
    liters: liters === null ? null : Math.round(liters * 100) / 100,
    euros: euros === null ? null : Math.round(euros * 100) / 100,
    km: km === null ? null : Math.round(km),
  });
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}

export async function PATCH(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: row } = await sb.from("parking_fuel").select("id,person").eq("id", b.id).maybeSingle();
  if (!row) return bad("no existe", 404);
  if (row.person !== me.id && !me.is_admin) return bad("Solo puedes editar tus repostajes.", 403);

  const liters = num(b.liters);
  const euros = num(b.euros);
  const km = num(b.km);
  if ([liters, euros, km].some((n) => Number.isNaN(n))) return bad("Revisa los números.");
  if (liters === null && euros === null) return bad("Pon los litros o los euros.");
  if (liters !== null && (liters <= 0 || liters > 200)) return bad("Los litros no parecen correctos.");
  if (euros !== null && (euros <= 0 || euros > 500)) return bad("El importe no parece correcto.");
  if (km !== null && (km < 0 || km > 2_000_000)) return bad("Los kilómetros no parecen correctos.");

  const patch: Record<string, unknown> = {
    liters: liters === null ? null : Math.round(liters * 100) / 100,
    euros: euros === null ? null : Math.round(euros * 100) / 100,
    km: km === null ? null : Math.round(km),
  };
  if (typeof b.car === "string") {
    const { data: carRow } = await sb.from("parking_cars").select("id").eq("id", b.car).maybeSingle();
    if (!carRow) return bad("coche desconocido");
    patch.car = carRow.id;
  }
  if (typeof b.at === "string") {
    const t = Date.parse(b.at);
    if (Number.isNaN(t) || t > Date.now() + 2 * 86400000) return bad("Fecha no válida.");
    patch.created_at = new Date(t).toISOString();
  }
  const { error } = await sb.from("parking_fuel").update(patch).eq("id", row.id);
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: row } = await sb.from("parking_fuel").select("id,person").eq("id", b.id).maybeSingle();
  if (!row) return bad("no existe", 404);
  if (row.person !== me.id && !me.is_admin) return bad("Solo puedes borrar tus repostajes.", 403);
  const { error } = await sb.from("parking_fuel").delete().eq("id", row.id);
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}
