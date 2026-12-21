import { db, getPerson, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const me = await getPerson(req);
  if (!me) return unauthorized();
  const sb = db();
  const [cars, rows, people] = await Promise.all([
    sb.from("parking_cars").select("id,name,brand,model,color,plate,logo").order("sort").order("name"),
    sb.from("parking").select("*"),
    sb.from("parking_people").select("id,name"),
  ]);
  if (cars.error || rows.error || people.error) {
    return Response.json({ error: "db" }, { status: 500 });
  }
  return Response.json({ me, cars: cars.data, rows: rows.data, people: people.data });
}
