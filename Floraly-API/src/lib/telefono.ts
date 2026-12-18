export function normalizarTelefono(valor: string): string | null {
  const limpio = valor.replace(/[\s().-]/g, "");

  if (/^\+549\d{10}$/.test(limpio)) {
    return limpio;
  }

  if (/^549\d{10}$/.test(limpio)) {
    return `+${limpio}`;
  }

  // Número local de 10 dígitos (ej. 1112345678) -> +5491112345678
  if (/^\d{10}$/.test(limpio)) {
    return `+549${limpio}`;
  }

  // Número local con 0 inicial (ej. 01112345678) -> +5491112345678
  if (/^0\d{10}$/.test(limpio)) {
    return `+549${limpio.slice(1)}`;
  }

  // Otros formatos internacionales válidos (E.164)
  if (/^\+[1-9]\d{7,14}$/.test(limpio)) {
    return limpio;
  }

  return null;
}

export const ERROR_TELEFONO =
  "Ingresá un teléfono válido, por ejemplo 11 1234 5678 o +54 9 11 1234-5678.";