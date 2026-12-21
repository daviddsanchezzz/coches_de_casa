import { CARS } from "@/lib/config";
import { authorized, db, distanceM } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const car = body?.car;
  if (!CARS.some((c) => c.id === car)) return Response.json({ error: "coche desconocido" }, { status: 400 });

  const lat = typeof body.lat === "number" ? body.lat : null;
  const lng = typeof body.lng === "number" ? body.lng : null;

  let inGarage = false;
  if (typeof body.garage === "boolean") {
    inGarage = body.garage;
  } else if (lat !== null && lng !== null) {
    const gLat = Number(process.env.GARAGE_LAT);
    const gLng = Number(process.env.GARAGE_LNG);
    const radius = Number(process.env.GARAGE_RADIUS_M ?? 35);
    if (Number.isFinite(gLat) && Number.isFinite(gLng)) {
      inGarage = distanceM(lat, lng, gLat, gLng) <= radius;
    }
  }

  const sb = db();
  const { error } = await sb.from("parking").upsert(
    {
      car,
      status: "parked",
      lat: inGarage ? null : lat,
      lng: inGarage ? null : lng,
      in_garage: inGarage,
      place: inGarage ? "Garaje" : typeof body.place === "string" ? body.place : null,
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
