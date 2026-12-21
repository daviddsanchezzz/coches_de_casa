import { db, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const sb = db();
  const [fuel, cars, people] = await Promise.all([
    sb.from("parking_fuel").select("id,car,person,liters,euros,km,created_at").order("created_at", { ascending: false }).limit(3000),
    sb.from("parking_cars").select("id,name,color").order("sort").order("name"),
    sb.from("parking_people").select("id,name"),
  ]);
  if (fuel.error || cars.error || people.error) return Response.json({ error: "db" }, { status: 500 });
  return Response.json({ me, rows: fuel.data, cars: cars.data, people: people.data });
}
