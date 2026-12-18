-- Motivos de merma (se validan según el tipo de producto en la API)
CREATE TYPE "MotivoMerma" AS ENUM ('MARCHITA', 'DANADA', 'SOBRANTE', 'ROTA', 'DEFECTUOSA', 'EXTRAVIADA', 'OTRO');

-- Merma: motivo estructurado y costo unitario congelado al momento de la pérdida
ALTER TABLE "movimientos_stock"
  ADD COLUMN "motivoMerma" "MotivoMerma",
  ADD COLUMN "costoUnitario" DECIMAL(12,2);

-- Costo unitario congelado al momento de la compra (para calcular ganancias sin que cambie el historial)
ALTER TABLE "pedido_detalles" ADD COLUMN "costoUnitario" DECIMAL(12,2);
