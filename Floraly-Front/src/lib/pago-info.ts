// Datos para que el cliente sepa a dónde transferir.
export const ALIAS_MERCADO_PAGO = "rosa.floral";
// Link de cobro de la florería en Mercado Pago ("Tu link" de Mercado Pago, que se crea desde la cuenta).
// OJO: el alias NO sirve como URL. Pegá acá el link real, por ejemplo "https://mpago.la/xxxxxxx".
// Si queda vacío, no se redirige y solo se muestran las instrucciones con el alias.
export const URL_MERCADO_PAGO: string = "https://www.mercadopago.com.ar/";

// Indica si el método de pago elegido es transferencia bancaria / Mercado Pago.
export function esMetodoTransferencia(nombre: string | undefined | null): boolean {
  return /transfer|mercado/i.test(nombre ?? "");
}
