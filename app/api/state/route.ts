import { authorized, db } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await db().from("parking").select("*");
  if (error) return Response.json({ error: error.message }, { status: 500 });
  return Response.json({ cars: data ?? [] });
}
