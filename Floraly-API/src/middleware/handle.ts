import { Readable } from "node:stream";
import type { RequestHandler } from "express";

import { runWithRequest } from "@/lib/request-context";

type Controlador = (request: Request, context: { params: Promise<any> }) => Response | Promise<Response>;

export function handle(controlador: Controlador): RequestHandler {
  return async (req, res, next) => {
    try {
      const url = `${req.protocol}://${req.get("host")}${req.originalUrl}`;
      const headers = new Headers();
      for (const [nombre, valor] of Object.entries(req.headers)) {
        if (valor !== undefined) headers.set(nombre, Array.isArray(valor) ? valor.join(", ") : valor);
      }

      const init: RequestInit & { duplex?: "half" } = { method: req.method, headers };
      if (req.method !== "GET" && req.method !== "HEAD") {
        init.body = Readable.toWeb(req) as unknown as BodyInit;
        init.duplex = "half";
      }

      const request = new Request(url, init);
      const respuesta = await runWithRequest(request, () =>
        controlador(request, { params: Promise.resolve({ ...req.params }) }),
      );

      res.statusCode = respuesta.status;
      respuesta.headers.forEach((valor, nombre) => {
        if (nombre.toLowerCase() !== "set-cookie") res.setHeader(nombre, valor);
      });
      const cookies = respuesta.headers.getSetCookie();
      if (cookies.length > 0) res.setHeader("Set-Cookie", cookies);

      res.end(Buffer.from(await respuesta.arrayBuffer()));
    } catch (error) {
      next(error);
    }
  };
}