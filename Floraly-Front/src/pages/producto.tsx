import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { api, ApiError } from "@/api/client";
import { AddToCartButton } from "@/components/productos/add-to-cart-button";
import type { PublicCatalogProduct } from "@/lib/catalog-filter";
import { decimalToCents, formatCents } from "@/lib/format-currency";

type Estado =
  | { tipo: "cargando" }
  | { tipo: "ok"; producto: PublicCatalogProduct }
  | { tipo: "noEncontrado" }
  | { tipo: "error" };

export default function ProductoPage() {
  const { id } = useParams();
  const [estado, setEstado] = useState<Estado>({ tipo: "cargando" });

  useEffect(() => {
    api<PublicCatalogProduct>(`/productos/${id}`)
      .then((producto) => setEstado({ tipo: "ok", producto }))
      .catch((e) =>
        setEstado(
          e instanceof ApiError && e.status === 404 ? { tipo: "noEncontrado" } : { tipo: "error" },
        ),
      );
  }, [id]);

  return (
    <main className="tienda-ref min-h-screen bg-cream px-4 py-8 text-bark sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <Link to="/" className="text-sm font-semibold text-gold-dark underline underline-offset-4">
          Volver al catálogo
        </Link>

        {estado.tipo === "cargando" && <p className="mt-8 text-sm text-cocoa">Cargando producto…</p>}
        {estado.tipo === "noEncontrado" && (
          <p className="mt-8 text-sm text-cocoa">No encontramos este producto.</p>
        )}
        {estado.tipo === "error" && (
          <p className="mt-8 text-sm text-cocoa">No se pudo cargar el producto. Intentá nuevamente.</p>
        )}

        {estado.tipo === "ok" && (
          <article className="mt-6 grid overflow-hidden rounded-3xl border border-sand bg-white shadow-sm md:grid-cols-2">
            <div className="relative aspect-square bg-petal md:aspect-auto md:min-h-[28rem]">
              {estado.producto.imagenPrincipal ? (
                <img
                  src={estado.producto.imagenPrincipal}
                  alt={estado.producto.nombre}
                  className="absolute inset-0 h-full w-full object-contain p-2"
                />
              ) : (
                <div className="grid h-full min-h-72 place-items-center text-6xl text-gold">
                  <span aria-label="Sin imagen" role="img">✿</span>
                </div>
              )}
            </div>

            <div className="p-6 sm:p-8 lg:p-10">
              <p className="text-sm font-medium uppercase tracking-wide text-gold-dark">
                {estado.producto.categoria.nombre}
              </p>
              <h1 className="font-serif-ref mt-2 text-3xl font-semibold tracking-tight">
                {estado.producto.nombre}
              </h1>
              {estado.producto.descripcion ? (
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-cocoa">
                  {estado.producto.descripcion}
                </p>
              ) : null}

              <p className="mt-6 text-2xl font-semibold text-bark">
                {formatCents(decimalToCents(estado.producto.precio))}
              </p>
              <p
                className={`mt-3 text-sm font-medium ${
                  estado.producto.disponible ? "text-gold-dark" : "text-cocoa"
                }`}
              >
                {estado.producto.disponible
                  ? "Disponible para comprar"
                  : "Producto sin stock por el momento"}
              </p>
              <AddToCartButton
                id={estado.producto.id}
                name={estado.producto.nombre}
                imageUrl={estado.producto.imagenPrincipal}
                price={estado.producto.precio}
                available={estado.producto.disponible}
                stockDisponible={estado.producto.stockDisponible}
              />
            </div>
          </article>
        )}
      </div>
    </main>
  );
}