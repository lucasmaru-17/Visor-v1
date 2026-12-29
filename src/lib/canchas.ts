import type { Dispatch, SetStateAction } from "react";
import type { AppData, Torneo } from "./logic";
import { getAgenda } from "./competition";
import type { Cancha } from "./tipos";

type SetDataLocal = Dispatch<SetStateAction<AppData>>;

/**
 * UNA sola lista de canchas para todo el club.
 *
 * Antes cada módulo armaba la suya: Reservas juntaba lo que encontraba (y caía en 3 por defecto),
 * la Agenda guardaba una lista distinta dentro de cada torneo y los partidos generados usaban «1», «2»…
 * Ahora `data.canchas` es la fuente de verdad: Reservas, Clases, Turnos fijos, Agenda y Partidos de
 * torneos, Desafíos y Pedidos leen de acá, y las agendas de los torneos se mantienen sincronizadas.
 */

export const CANCHAS_BASE = ["Cancha 1", "Cancha 2", "Cancha 3"];
export const DURACIONES_TURNO = [30, 45, 60, 75, 90, 120];

export const ordenNatural = (a: string, b: string) => a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });

const slug = (n: string) => n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "x";
const idDe = (nombre: string) => `cancha_${slug(nombre)}`;
const mismaClave = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** «1» → «Cancha 1» (los fixtures generados usaban solo el número). */
export function nombreCanonico(nombre: string, conocidas: string[] = []): string {
  const n = (nombre || "").trim();
  if (/^\d+$/.test(n) && !conocidas.includes(n)) return `Cancha ${Number(n)}`;
  return n;
}

/* ------------------------------------------------------------------ */
/* Nombres que ya aparecen en algún módulo                              */
/* ------------------------------------------------------------------ */
const clave = (n: string) => n.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** El nombre del club o de la sede (p. ej. «Maipu Padel») a veces se cargó como si fuera una cancha. */
export function esNombreDeSede(d: AppData, nombre: string): boolean {
  const n = clave(nombre);
  return !!n && [d.club?.ciudad, d.club?.nombre, d.club?.titulo].some((x) => x && clave(x) === n);
}

/**
 * `desdeAgendas`: solo en la migración inicial se toman las canchas de las agendas de los torneos.
 * Una vez que existe el listado único, las agendas son una copia derivada (si no, al eliminar una
 * cancha volvería a aparecer desde la agenda vieja).
 */
function referencias(d: AppData, desdeAgendas = false): string[] {
  const s = new Set<string>();
  const add = (n?: string) => { const t = nombreCanonico(n || ""); if (t && !esNombreDeSede(d, t)) s.add(t); };
  for (const r of d.reservas || []) add(r.cancha);
  for (const t of d.turnos_fijos || []) add(t.cancha);
  for (const c of d.clases || []) add(c.cancha);
  for (const t of d.torneos || []) {
    for (const p of t.partidos || []) add(p.cancha);
    for (const e of t.agenda?.eventos || []) add(e.cancha);
    if (desdeAgendas) for (const c of t.agenda?.canchas || []) add(c.nombre);
  }
  return [...s];
}

export function derivarCanchas(d: AppData): Cancha[] {
  const dur = new Map<string, number>();
  for (const t of d.torneos || []) for (const c of t.agenda?.canchas || []) { const n = nombreCanonico(c.nombre); if (!dur.has(n)) dur.set(n, c.duracion || 60); }
  const nombres = new Set(referencias(d, true));
  CANCHAS_BASE.forEach((n) => nombres.add(n));
  return [...nombres].sort(ordenNatural).map((n) => ({ id: idDe(n), nombre: n, duracion: dur.get(n) || 60, activa: true }));
}

export const canchasDelClub = (d: AppData): Cancha[] => (d.canchas && d.canchas.length ? d.canchas : derivarCanchas(d));
export const nombresCanchas = (d: AppData, soloActivas = true): string[] => canchasDelClub(d).filter((c) => !soloActivas || c.activa).map((c) => c.nombre);

/** Duración del turno de una cancha: la del listado del club, o la de la agenda del torneo. */
export function duracionDeCancha(d: AppData, nombre: string, torneo?: Torneo): number {
  const delClub = (d.canchas || []).find((c) => c.nombre === nombre)?.duracion;
  if (delClub) return delClub;
  const delTorneo = torneo?.agenda?.canchas.find((c) => c.nombre === nombre)?.duracion;
  return delTorneo || 60;
}

/* ------------------------------------------------------------------ */
/* Sincronización: se aplica al cargar y después de cada cambio         */
/* ------------------------------------------------------------------ */
/** Devuelve el MISMO objeto si no hubo nada que corregir (así no genera renders ni guardados de más). */
export function sincronizarCanchas(d: AppData): AppData {
  let cambio = false;
  let catalogo: Cancha[];
  if (!d.canchas || !d.canchas.length) { catalogo = derivarCanchas(d); cambio = true; }
  else {
    catalogo = d.canchas;
    const conocidas = new Set(catalogo.map((c) => c.nombre));
    const faltan = referencias(d).filter((n) => !conocidas.has(n)).sort(ordenNatural);
    if (faltan.length) { catalogo = [...catalogo, ...faltan.map((n) => ({ id: idDe(n), nombre: n, duracion: 60, activa: true }))]; cambio = true; }
  }
  const nombres = catalogo.map((c) => c.nombre);
  const activas = catalogo.filter((c) => c.activa);

  const torneos = (d.torneos || []).map((t) => {
    let partidos = t.partidos;
    if (partidos.some((p) => p.cancha && nombreCanonico(p.cancha, nombres) !== p.cancha)) partidos = partidos.map((p) => (p.cancha ? { ...p, cancha: nombreCanonico(p.cancha, nombres) } : p));
    const a = getAgenda({ ...t, partidos });
    let eventos = a.eventos;
    if (eventos.some((e) => e.cancha && nombreCanonico(e.cancha, nombres) !== e.cancha)) eventos = eventos.map((e) => (e.cancha ? { ...e, cancha: nombreCanonico(e.cancha, nombres) } : e));
    const igual = !!t.agenda && eventos === a.eventos && a.canchas.length === activas.length
      && a.canchas.every((c, i) => c.nombre === activas[i].nombre && c.duracion === activas[i].duracion);
    if (igual && partidos === t.partidos) return t;
    cambio = true;
    return { ...t, partidos, agenda: { ...a, eventos, canchas: activas.map((c) => ({ nombre: c.nombre, duracion: c.duracion })) } };
  });

  // Reservas, fijos y clases con nombres «1», «2»… también se llevan a su nombre canónico.
  const fix = <T extends { cancha: string }>(lista?: T[]) => {
    if (!lista || !lista.some((x) => x.cancha && nombreCanonico(x.cancha, nombres) !== x.cancha)) return lista;
    cambio = true;
    return lista.map((x) => (x.cancha ? { ...x, cancha: nombreCanonico(x.cancha, nombres) } : x));
  };
  const reservas = fix(d.reservas), turnos_fijos = fix(d.turnos_fijos), clases = fix(d.clases);

  if (!cambio) return d;
  return { ...d, canchas: catalogo, torneos, reservas, turnos_fijos, clases };
}

/* ------------------------------------------------------------------ */
/* Uso de cada cancha                                                   */
/* ------------------------------------------------------------------ */
export interface UsoCancha { reservas: number; fijos: number; clases: number; partidos: number; eventos: number; pedidosAbiertos: number; total: number; }

export function usoDeCancha(d: AppData, nombre: string): UsoCancha {
  const reservas = (d.reservas || []).filter((r) => r.cancha === nombre && r.estado !== "cancelada").length;
  const fijos = (d.turnos_fijos || []).filter((t) => t.cancha === nombre && t.activo).length;
  const clases = (d.clases || []).filter((c) => c.cancha === nombre && c.activo).length;
  const partidos = (d.torneos || []).reduce((n, t) => n + t.partidos.filter((p) => p.cancha === nombre).length, 0);
  const eventos = (d.torneos || []).reduce((n, t) => n + (t.agenda?.eventos || []).filter((e) => e.cancha === nombre).length, 0);
  const pedidosAbiertos = (d.pedidos || []).filter((p) => p.esCancha !== false && p.cancha === nombre && p.estado !== "entregado" && p.estado !== "cancelado").length;
  return { reservas, fijos, clases, partidos, eventos, pedidosAbiertos, total: reservas + fijos + clases + partidos + eventos };
}

/** Hay algo (aunque sea histórico) que menciona esta cancha: no se puede eliminar sin perder datos. */
export function hayHistoriaDeCancha(d: AppData, nombre: string): boolean {
  return (d.reservas || []).some((r) => r.cancha === nombre) || (d.turnos_fijos || []).some((t) => t.cancha === nombre)
    || (d.clases || []).some((c) => c.cancha === nombre)
    || (d.torneos || []).some((t) => t.partidos.some((p) => p.cancha === nombre) || (t.agenda?.eventos || []).some((e) => e.cancha === nombre));
}

/* ------------------------------------------------------------------ */
/* Alta, edición y baja                                                 */
/* ------------------------------------------------------------------ */
const conSync = (d: AppData) => sincronizarCanchas(d);
export type ResultadoCancha = { ok: true; mensaje: string } | { ok: false; mensaje: string };

export function agregarCancha(setData: SetDataLocal, data: AppData, nombre: string, duracion = 60): ResultadoCancha {
  const n = nombre.trim();
  if (!n) return { ok: false, mensaje: "Escribí el nombre de la cancha." };
  if (canchasDelClub(data).some((c) => mismaClave(c.nombre, n))) return { ok: false, mensaje: `Ya existe una cancha llamada «${n}».` };
  setData((d) => conSync({ ...d, canchas: [...canchasDelClub(d), { id: idDe(n), nombre: n, duracion, activa: true }] }));
  return { ok: true, mensaje: `Cancha «${n}» agregada. Ya aparece en Reservas, Clases, Agenda, Partidos y Pedidos.` };
}

/** Completa el listado hasta tener `total` canchas numeradas («Cancha 4», «Cancha 5»…). */
export function completarCanchasHasta(setData: SetDataLocal, data: AppData, total: number, duracion = 60): ResultadoCancha {
  const actuales = canchasDelClub(data);
  const nuevas: Cancha[] = [];
  let n = 1;
  while (actuales.length + nuevas.length < total && n < 200) {
    const nombre = `Cancha ${n}`;
    if (![...actuales, ...nuevas].some((c) => mismaClave(c.nombre, nombre))) nuevas.push({ id: idDe(nombre), nombre, duracion, activa: true });
    n++;
  }
  if (!nuevas.length) return { ok: false, mensaje: `Ya hay ${actuales.length} canchas en el club.` };
  setData((d) => conSync({ ...d, canchas: [...canchasDelClub(d), ...nuevas] }));
  return { ok: true, mensaje: `Agregué ${nuevas.length} cancha${nuevas.length === 1 ? "" : "s"}: ${nuevas.map((c) => c.nombre).join(", ")}.` };
}

function renombrarEnTodo(d: AppData, viejo: string, nuevo: string): AppData {
  const cambiar = <T extends { cancha: string }>(l?: T[]) => l?.map((x) => (x.cancha === viejo ? { ...x, cancha: nuevo } : x));
  return {
    ...d,
    reservas: cambiar(d.reservas), turnos_fijos: cambiar(d.turnos_fijos), clases: cambiar(d.clases), desafios: cambiar(d.desafios),
    pedidos: (d.pedidos || []).map((p) => (p.esCancha !== false && p.cancha === viejo ? { ...p, cancha: nuevo } : p)),
    torneos: d.torneos.map((t) => {
      const a = t.agenda;
      return {
        ...t,
        partidos: t.partidos.map((p) => (p.cancha === viejo ? { ...p, cancha: nuevo } : p)),
        agenda: a ? {
          ...a,
          eventos: a.eventos.map((e) => (e.cancha === viejo ? { ...e, cancha: nuevo } : e)),
          bloqueos: a.bloqueos.map((b) => (b.slice(17) === viejo ? `${b.slice(0, 17)}${nuevo}` : b)),
        } : a,
      };
    }),
  };
}

export function editarCancha(setData: SetDataLocal, data: AppData, id: string, cambios: { nombre?: string; duracion?: number; nota?: string; activa?: boolean }): ResultadoCancha {
  const actual = canchasDelClub(data).find((c) => c.id === id);
  if (!actual) return { ok: false, mensaje: "No encontré esa cancha." };
  const nuevoNombre = cambios.nombre?.trim();
  if (nuevoNombre !== undefined && !nuevoNombre) return { ok: false, mensaje: "El nombre no puede quedar vacío." };
  if (nuevoNombre && canchasDelClub(data).some((c) => c.id !== id && mismaClave(c.nombre, nuevoNombre))) return { ok: false, mensaje: `Ya existe una cancha llamada «${nuevoNombre}».` };
  if (cambios.activa === false && canchasDelClub(data).filter((c) => c.activa && c.id !== id).length === 0) return { ok: false, mensaje: "Tiene que quedar al menos una cancha activa." };
  setData((d) => {
    const lista = canchasDelClub(d).map((c) => (c.id === id ? { ...c, ...cambios, nombre: nuevoNombre || c.nombre } : c));
    const base = nuevoNombre && nuevoNombre !== actual.nombre ? renombrarEnTodo({ ...d, canchas: lista }, actual.nombre, nuevoNombre) : { ...d, canchas: lista };
    return conSync(base);
  });
  return { ok: true, mensaje: nuevoNombre && nuevoNombre !== actual.nombre ? `Renombrada a «${nuevoNombre}» en turnos, clases, partidos y pedidos.` : "Cancha actualizada." };
}

export function eliminarCancha(setData: SetDataLocal, data: AppData, id: string): ResultadoCancha {
  const c = canchasDelClub(data).find((x) => x.id === id);
  if (!c) return { ok: false, mensaje: "No encontré esa cancha." };
  if (hayHistoriaDeCancha(data, c.nombre)) return { ok: false, mensaje: `«${c.nombre}» tiene turnos, clases o partidos registrados. Para no perder esa historia, desactivala: deja de aparecer para reservar pero conserva todo.` };
  if (canchasDelClub(data).length <= 1) return { ok: false, mensaje: "El club tiene que tener al menos una cancha." };
  setData((d) => conSync({ ...d, canchas: canchasDelClub(d).filter((x) => x.id !== id) }));
  return { ok: true, mensaje: `Cancha «${c.nombre}» eliminada.` };
}
