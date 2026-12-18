import "dotenv/config";
import express from "express";
import cors from "cors";

import { router } from "@/routes";

const app = express();

const originsPermitidos = (
  process.env.FRONTEND_URLS ??
  "http://localhost:5173,http://localhost:5500,http://127.0.0.1:5500"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Permite herramientas locales sin Origin y los dominios configurados.
      if (!origin || originsPermitidos.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origen no permitido por CORS."));
    },
    credentials: true,
  }),
);

app.use("/api", router);

const port = Number(process.env.PORT) || 4000;

app.listen(port, () => {
  console.log(`Floraly-API escuchando en el puerto ${port}`);
});
