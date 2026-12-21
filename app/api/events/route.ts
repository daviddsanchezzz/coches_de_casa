import { KINDS } from "@/lib/kinds";
import { db, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

const bad = (msg: string, status = 400) => Response.json({ error: msg }, { status });
const money = (v: unknown) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const text = (s: unknown, max: number) => (typeof s === "string" ? s.trim().slice(0, max) : "");

export async function GET(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const car = new URL(req.url).searchParams.get("car") ?? "";
  const sb = db();
  const [ev, fuel, people] = await Promise.all([
    sb.from("parking_events").select("id,person,kind,title,date,amount,done,notes").eq("car", car).order("date", { ascending: true }).limit(2000),
    sb.from("parking_fuel").select("euros,created_at").eq("car", car).not("euros", "is", null).limit(3000),
    sb.from("parking_people").select("id,name"),
  ]);
  if (ev.error || fuel.error || people.error) return bad("db", 500);
  return Response.json({ me, events: ev.data, fuel: fuel.data, people: people.data });
}

export async function POST(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: carRow } = await sb.from("parking_cars").select("id").eq("id", b.car).maybeSingle();
  if (!carRow) return bad("coche desconocido");
  const kind = KINDS.some((k) => k.key === b.kind) ? b.kind : "otro";
  const title = text(b.title, 60);
  if (!title) return bad("Ponle un título.");
  if (!isDate(b.date)) return bad("Fecha no válida.");
  const amount = money(b.amount);
  if (Number.isNaN(amount) || (amount !== null && (amount < 0 || amount > 100000))) return bad("El importe no parece correcto.");
  const { error } = await sb.from("parking_events").insert({
    car: carRow.id,
    person: me.id,
    kind,
    title,
    date: b.date,
    amount: amount === null ? null : Math.round(amount * 100) / 100,
    done: !!b.done,
    notes: text(b.notes, 200) || null,
  });
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}

export async function PATCH(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: row } = await sb.from("parking_events").select("id,person").eq("id", b.id).maybeSingle();
  if (!row) return bad("no existe", 404);
  const patch: Record<string, unknown> = {};
  if (typeof b.done === "boolean") patch.done = b.done;
  if ("amount" in b) {
    const a = money(b.amount);
    if (Number.isNaN(a) || (a !== null && (a < 0 || a > 100000))) return bad("El importe no parece correcto.");
    patch.amount = a === null ? null : Math.round(a * 100) / 100;
  }
  const full = "kind" in b || "title" in b || "date" in b || "notes" in b;
  if (full) {
    if (row.person !== me.id && !me.is_admin) return bad("Solo puedes editar lo que has añadido tú.", 403);
    if ("kind" in b) patch.kind = KINDS.some((k) => k.key === b.kind) ? b.kind : "otro";
    if ("title" in b) {
      const t = text(b.title, 60);
      if (!t) return bad("Ponle un título.");
      patch.title = t;
    }
    if ("date" in b) {
      if (!isDate(b.date)) return bad("Fecha no válida.");
      patch.date = b.date;
    }
    if ("notes" in b) patch.notes = text(b.notes, 200) || null;
  }
  if (!Object.keys(patch).length) return bad("nada que cambiar");
  const { error } = await sb.from("parking_events").update(patch).eq("id", row.id);
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const b = await req.json().catch(() => ({}));
  const sb = db();
  const { data: row } = await sb.from("parking_events").select("id,person").eq("id", b.id).maybeSingle();
  if (!row) return bad("no existe", 404);
  if (row.person !== me.id && !me.is_admin) return bad("Solo puedes borrar lo que has añadido tú.", 403);
  const { error } = await sb.from("parking_events").delete().eq("id", row.id);
  return error ? bad(error.message, 500) : Response.json({ ok: true });
}
