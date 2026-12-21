export const KINDS: { key: string; label: string; color: string }[] = [
  { key: "seguro", label: "Seguro", color: "#2F5FC4" },
  { key: "revision", label: "Revisión", color: "#2E8B57" },
  { key: "itv", label: "ITV", color: "#7A5FC4" },
  { key: "reparacion", label: "Reparación", color: "#D43A2F" },
  { key: "impuesto", label: "Impuesto", color: "#C98A1B" },
  { key: "neumaticos", label: "Neumáticos", color: "#5B6670" },
  { key: "otro", label: "Otro", color: "#8A857B" },
];
export const kindByKey = (k: string) => KINDS.find((x) => x.key === k) ?? KINDS[KINDS.length - 1];
