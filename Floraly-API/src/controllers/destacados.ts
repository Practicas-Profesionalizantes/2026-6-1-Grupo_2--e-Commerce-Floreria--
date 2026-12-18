import { getDestacados } from "@/lib/destacados";

export async function GET() {
  try {
    return Response.json(await getDestacados());
  } catch {
    return Response.json({ error: "No se pudieron obtener los destacados." }, { status: 500 });
  }
}