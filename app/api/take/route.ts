import { CARS } from "@/lib/config";
import { authorized, db } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const car = body?.car;
  if (!CARS.some((c) => c.id === car)) return Response.json({ error: "coche desconocido" }, { status: 400 });

  const { error } = await db()
    .from("parking")
    .upsert(
      { car, status: "driving", in_garage: false, lat: null, lng: null, place: null, updated_at: new Date().toISOString() },
      { onConflict: "car" },
    );
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ ok: true });
}
