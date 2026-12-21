import { db, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();

  const body = await req.json().catch(() => null);
  const car = typeof body?.car === "string" ? body.car : "";
  const sb = db();
  const { data: carRow } = await sb.from("parking_cars").select("id").eq("id", car).maybeSingle();
  if (!carRow) return Response.json({ error: "coche desconocido" }, { status: 400 });

  const { error } = await sb.from("parking").upsert(
    {
      car,
      status: "driving",
      in_garage: false,
      lat: null,
      lng: null,
      place: null,
      who: me.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "car" },
  );
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
