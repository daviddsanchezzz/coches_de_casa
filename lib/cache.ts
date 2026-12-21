// Caché sencilla en memoria + localStorage: las pantallas pintan al instante lo último que
// vieron y se actualizan en segundo plano (nada de pantallas en blanco al cambiar de pestaña).
const mem = new Map<string, unknown>();

export function peek<T>(key: string): T | undefined {
  if (mem.has(key)) return mem.get(key) as T;
  try {
    const raw = localStorage.getItem(`cc:${key}`);
    if (raw) {
      const v = JSON.parse(raw);
      mem.set(key, v);
      return v as T;
    }
  } catch {}
  return undefined;
}

export function put(key: string, value: unknown) {
  mem.set(key, value);
  try {
    localStorage.setItem(`cc:${key}`, JSON.stringify(value));
  } catch {}
}
