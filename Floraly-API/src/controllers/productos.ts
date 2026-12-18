import { getPublicCatalog } from "@/lib/public-catalog";

export async function GET() {
  try {
    return Response.json(await getPublicCatalog());
  } catch {
    return Response.json({ error: "No se pudieron obtener los productos." }, { status: 500 });
  }
}