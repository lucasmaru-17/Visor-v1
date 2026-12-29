import type { AppData } from "./logic";
import type { AnimacionSorteo, Sorteo } from "./tipos";

export const ANIMACIONES_SORTEO: { id: AnimacionSorteo; label: string; desc: string }[] = [
  { id: "ruleta", label: "Ruleta", desc: "Los nombres giran cada vez más lento hasta frenar en el ganador" },
  { id: "tragamonedas", label: "Tragamonedas", desc: "Letras mezcladas estilo casino que se ordenan al final" },
  { id: "bombo", label: "Bombo", desc: "Bolillas saltando que se van eliminando hasta quedar una" },
  { id: "confeti", label: "Cuenta regresiva", desc: "3 · 2 · 1 con lluvia de confeti y el ganador en grande" },
];

export function sorteosDe(data: AppData): Sorteo[] {
  return data.sorteos || [];
}

/**
 * Sorteo que ocupa la pantalla del Visor TV («Mostrar en TV»). Mientras haya uno, el Visor
 * deja de rotar y queda fijo en él. Si datos viejos tienen varios marcados, gana el que se está
 * sorteando y si no el último.
 */
export function sorteoEnTV(data: AppData): Sorteo | null {
  const marcados = sorteosDe(data).filter((s) => s.mostrarTV);
  return marcados.find((s) => s.id === data.sorteo_en_vivo?.sorteoId) || marcados[marcados.length - 1] || null;
}

export function normalizarSorteo(s: Partial<Sorteo>): Sorteo {
  return {
    id: s.id || "",
    nombre: (s.nombre || "").trim() || "Sorteo",
    participantes: [...new Set((s.participantes || []).map((p) => String(p).trim()))].filter(Boolean),
    ganadores: s.ganadores || [],
    mostrarTV: !!s.mostrarTV,
    animacion: esAnimacion(s.animacion) ? (s.animacion as AnimacionSorteo) : "ruleta",
    creado: s.creado || new Date().toISOString(),
  };
}

function esAnimacion(v: unknown): v is AnimacionSorteo {
  return v === "ruleta" || v === "tragamonedas" || v === "bombo" || v === "confeti";
}

/** Genera números correlativos como participantes (ej: desde 0 hasta 100). */
export function rangoNumeros(desde: number, hasta: number): string[] {
  const a = Math.floor(desde);
  const b = Math.floor(hasta);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
  const [min, max] = a <= b ? [a, b] : [b, a];
  if (max - min > 5000) return [];
  const out: string[] = [];
  for (let n = min; n <= max; n++) out.push(String(n));
  return out;
}

/** Mezcla Fisher-Yates. */
export function mezclar<T>(lista: T[]): T[] {
  const arr = [...lista];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Elige un ganador al azar evitando repetir el último si hay más de uno. */
export function elegirGanador(participantes: string[], ultimoGanador?: string): string {
  if (!participantes.length) return "";
  if (participantes.length === 1) return participantes[0];
  const candidatos = ultimoGanador ? participantes.filter((p) => p !== ultimoGanador) : participantes;
  const lista = candidatos.length ? candidatos : participantes;
  return lista[Math.floor(Math.random() * lista.length)];
}
