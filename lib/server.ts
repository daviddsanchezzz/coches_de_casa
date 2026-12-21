import { createClient } from "@supabase/supabase-js";

export type Person = { id: string; name: string; is_admin: boolean };

export function db() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });
}

export const COOKIE = "ft";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 400;
export const cookieOpts = { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: COOKIE_MAX_AGE } as const;

function cookie(req: Request, name: string) {
  const raw = req.headers.get("cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

export async function personByToken(token: string | null | undefined): Promise<Person | null> {
  if (!token || token.length < 16) return null;
  const { data } = await db()
    .from("parking_people")
    .select("id,name,is_admin")
    .eq("token", token)
    .maybeSingle();
  return (data as Person | null) ?? null;
}

// Quien hace la peticion: se deduce de la cookie con su enlace personal (sin inicio de sesion).
export async function getPerson(req: Request) {
  return personByToken(cookie(req, COOKIE));
}

export const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });

export async function garageSettings(): Promise<{ lat: number; lng: number; radius: number } | null> {
  const { data } = await db().from("parking_settings").select("value").eq("key", "garage").maybeSingle();
  const v = data?.value as { lat?: number; lng?: number; radius?: number } | undefined;
  if (v && Number.isFinite(v.lat) && Number.isFinite(v.lng)) {
    return { lat: v.lat!, lng: v.lng!, radius: Number.isFinite(v.radius) ? v.radius! : 35 };
  }
  return null;
}

export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371000;
  const rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 24) || "coche";
