export const CAR_COLORS: { key: string; label: string; hex: string }[] = [
  { key: "blanco", label: "Blanco", hex: "#F4F4F2" },
  { key: "negro", label: "Negro", hex: "#232328" },
  { key: "gris", label: "Gris", hex: "#9A9CA3" },
  { key: "plata", label: "Plata", hex: "#C9CCD2" },
  { key: "azul", label: "Azul", hex: "#2F5FC4" },
  { key: "rojo", label: "Rojo", hex: "#D43A2F" },
  { key: "verde", label: "Verde", hex: "#2E8B57" },
  { key: "amarillo", label: "Amarillo", hex: "#F2C230" },
  { key: "naranja", label: "Naranja", hex: "#EE7B2E" },
  { key: "marron", label: "Marrón", hex: "#7A5234" },
  { key: "beige", label: "Beige", hex: "#D9C7A3" },
];

export const colorByKey = (k?: string | null) => CAR_COLORS.find((c) => c.key === k);
