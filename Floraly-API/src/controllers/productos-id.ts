import { getPublicProduct } from "@/lib/public-catalog";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: idParam } = await params;
  const id = Number(idParam);

  if (!/^[1-9]\d*$/.test(idParam) || !Number.isSafeInteger(id)) {
    return Response.json({ error: "Producto no encontrado." }, { status: 404 });
  }

  try {
    const producto = await getPublicProduct(id);
    if (!producto) {
      return Response.json({ error: "Producto no encontrado." }, { status: 404 });
    }
    return Response.json(producto);
  } catch {
    return Response.json({ error: "No se pudo obtener el producto." }, { status: 500 });
  }
}