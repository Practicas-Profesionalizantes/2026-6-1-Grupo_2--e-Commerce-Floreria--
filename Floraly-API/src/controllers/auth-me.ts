import { auth } from "@/lib/auth";

export async function GET() {
  const session = await auth();
  if (!session) {
    return Response.json({ error: "Se requiere iniciar sesión." }, { status: 401 });
  }
  return Response.json({ user: session.user });
}