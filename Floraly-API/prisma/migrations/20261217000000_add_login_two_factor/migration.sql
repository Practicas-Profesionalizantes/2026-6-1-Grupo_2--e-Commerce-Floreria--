CREATE TABLE "desafios_login" (
    "id" SERIAL NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "codigoHash" VARCHAR(64) NOT NULL,
    "intentos" INTEGER NOT NULL DEFAULT 0,
    "reenvios" INTEGER NOT NULL DEFAULT 0,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "proximoReenvioEn" TIMESTAMP(3) NOT NULL,
    "usadoEn" TIMESTAMP(3),
    CONSTRAINT "desafios_login_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "desafios_login_tokenHash_key" ON "desafios_login"("tokenHash");
CREATE INDEX "desafios_login_usuarioId_creadoEn_idx" ON "desafios_login"("usuarioId", "creadoEn");
ALTER TABLE "desafios_login" ADD CONSTRAINT "desafios_login_usuarioId_fkey"
  FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
