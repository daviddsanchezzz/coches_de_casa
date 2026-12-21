import { cookies } from "next/headers";
import { COOKIE, cookieOpts, personByToken, unauthorized } from "@/lib/server";

export const dynamic = "force-dynamic";

// El enlace personal (?t=...) se guarda en una cookie de servidor de ~400 dias: no hay contraseña ni inicio de sesion.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const person = await personByToken(typeof body.t === "string" ? body.t : null);
  if (!person) return unauthorized();
  (await cookies()).set(COOKIE, body.t, cookieOpts);
  return Response.json({ ok: true, me: person });
}

export async function DELETE() {
  (await cookies()).delete(COOKIE);
  return Response.json({ ok: true });
}
