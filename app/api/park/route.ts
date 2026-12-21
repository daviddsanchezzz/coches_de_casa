import { db, distanceM, garageSettings, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();

  const body = await req.json().catch(() => null);
  const car = typeof body?.car === "string" ? body.car : "";
  const sb = db();
  const { data: carRow } = await sb.from("parking_cars").select("id").eq("id", car).maybeSingle();
  if (!carRow) return Response.json({ error: "coche desconocido" }, { status: 400 });

  const lat = typeof body.lat === "number" ? body.lat : null;
  const lng = typeof body.lng === "number" ? body.lng : null;

  let inGarage = false;
  if (typeof body.garage === "boolean") {
    inGarage = body.garage;
  } else if (lat !== null && lng !== null) {
    const g = await garageSettings();
    if (g) inGarage = distanceM(lat, lng, g.lat, g.lng) <= g.radius;
  }

  const { error } = await sb.from("parking").upsert(
    {
      car,
      status: "parked",
      lat: inGarage ? null : lat,
      lng: inGarage ? null : lng,
      in_garage: inGarage,
      place: inGarage ? "Garaje" : typeof body.place === "string" ? body.place : null,
      who: me.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "car" },
  );
  if (error) return Response.json({ error: error.message }, { status: 500 });

  // Si este coche entra al garaje, el que estuviera marcado dentro ya se fue sin avisar.
  if (inGarage) {
    await sb
      .from("parking")
      .update({ status: "driving", in_garage: false })
      .eq("in_garage", true)
      .neq("car", car);
  }

  return Response.json({ ok: true, in_garage: inGarage });
}
