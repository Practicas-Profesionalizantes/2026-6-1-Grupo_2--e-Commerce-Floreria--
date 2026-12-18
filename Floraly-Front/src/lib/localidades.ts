// Sugerencias de localidad para el formulario de dirección.
// Incluye CABA y sus 48 barrios; se combinan con las zonas de envío habilitadas
// que llegan desde el backend (ver checkout-client.tsx).
export const LOCALIDADES_BASE: string[] = [
  "CABA",
  "Agronomía", "Almagro", "Balvanera", "Barracas", "Belgrano", "Boedo", "Caballito",
  "Chacarita", "Coghlan", "Colegiales", "Constitución", "Flores", "Floresta",
  "La Boca", "La Paternal", "Liniers", "Mataderos", "Monte Castro", "Montserrat",
  "Nueva Pompeya", "Núñez", "Palermo", "Parque Avellaneda", "Parque Chacabuco",
  "Parque Chas", "Parque Patricios", "Puerto Madero", "Recoleta", "Retiro",
  "Saavedra", "San Cristóbal", "San Nicolás", "San Telmo", "Vélez Sarsfield",
  "Versalles", "Villa Crespo", "Villa del Parque", "Villa Devoto", "Villa Gral. Mitre",
  "Villa Lugano", "Villa Luro", "Villa Ortúzar", "Villa Pueyrredón", "Villa Real",
  "Villa Riachuelo", "Villa Santa Rita", "Villa Soldati", "Villa Urquiza",
];

// Une la lista base con los nombres de zonas habilitadas, sin repetidos y ordenada.
export function armarLocalidades(zonas: string[]): string[] {
  const todas = new Set([...LOCALIDADES_BASE, ...zonas.map((z) => z.trim()).filter(Boolean)]);
  return [...todas].sort((a, b) => a.localeCompare(b, "es"));
}
