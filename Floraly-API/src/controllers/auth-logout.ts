import { buildCookie } from "@/lib/auth";

export async function POST() {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": buildCookie("", 0) } });
}