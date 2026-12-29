import type { AppData, Torneo, Partido } from "./logic";
import { nombreParejaTorneo, conflictoAgenda } from "./competition";
import { agendaDelDia, diaSemana, horaAMin, sumarDias, sumarMin, hoyISO } from "./club";
import { canchasDelClub, duracionDeCancha } from "./canchas";

/**
 * OCUPACIÓN ÚNICA DE CANCHAS.
 *
 * Reservas, turnos fijos, clases, partidos de torneo, actividades de la agenda y bloqueos viven en
 * lugares distintos, pero ocupan la misma cancha física. Esta función los junta para que cualquier
 * módulo pueda preguntar «¿está libre la Cancha 2 de 18:00 a 19:00?» y obtener la misma respuesta.
 */
export type OrigenOcupacion = "reserva" | "fijo" | "clase" | "partido" | "evento" | "bloqueo";

export interface Ocupacion {
  id: string;
  origen: OrigenOcupacion;
  cancha: string;
  inicio: string; // HH:mm
  fin: string; // HH:mm
  titulo: string;
  detalle: string;
  torneoId?: string;
  estado?: string;
}

const horaValida = (h: string) => /^\d{2}:\d{2}$/.test(h);

export function ocupacionDelDia(d: AppData, fecha: string): Ocupacion[] {
  const salida: Ocupacion[] = agendaDelDia(d, fecha).map((b) => ({
    id: b.id, origen: b.origen, cancha: b.cancha, inicio: b.inicio, fin: b.fin, titulo: b.titulo, detalle: b.detalle, estado: b.estado,
  }));
  const bloqueosVistos = new Set<string>();
  // Solo cuentan los nombres que son canchas del club (no la sede, ni textos sueltos).
  const conocidas = new Set(canchasDelClub(d).map((c) => c.nombre));
  for (const t of d.torneos || []) {
    for (const p of t.partidos || []) {
      if (!p.cancha || !conocidas.has(p.cancha) || !p.horario || p.horario.slice(0, 10) !== fecha) continue;
      const inicio = p.horario.slice(11, 16);
      if (!horaValida(inicio)) continue;
      salida.push({
        id: `partido_${p.id}`, origen: "partido", cancha: p.cancha, inicio, fin: sumarMin(inicio, duracionDeCancha(d, p.cancha, t)),
        titulo: `${nombreParejaTorneo(t, p.pareja_a, p.pareja_a_label)} vs ${nombreParejaTorneo(t, p.pareja_b, p.pareja_b_label)}`,
        detalle: `Torneo «${t.nombre}»${p.ronda ? ` · ${p.ronda}` : ""}`, torneoId: t.id, estado: p.estado,
      });
    }
    for (const e of t.agenda?.eventos || []) {
      if (!e.cancha || !conocidas.has(e.cancha) || e.fecha !== fecha || !horaValida(e.hora)) continue;
      salida.push({
        id: `evento_${e.id}`, origen: "evento", cancha: e.cancha, inicio: e.hora, fin: sumarMin(e.hora, duracionDeCancha(d, e.cancha, t)),
        titulo: e.titulo, detalle: `Actividad del torneo «${t.nombre}»`, torneoId: t.id,
      });
    }
    const paso = t.agenda?.paso || 60;
    for (const clave of t.agenda?.bloqueos || []) {
      if (clave.slice(0, 10) !== fecha || bloqueosVistos.has(clave)) continue;
      bloqueosVistos.add(clave);
      const inicio = clave.slice(11, 16), cancha = clave.slice(17);
      if (!horaValida(inicio) || !cancha) continue;
      salida.push({ id: `bloqueo_${clave}`, origen: "bloqueo", cancha, inicio, fin: sumarMin(inicio, paso), titulo: "Cancha bloqueada", detalle: `Bloqueada en la agenda del torneo «${t.nombre}»`, torneoId: t.id });
    }
  }
  return salida.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.cancha.localeCompare(b.cancha));
}

const solapan = (aIni: string, aFin: string, bIni: string, bFin: string) => horaAMin(aIni) < horaAMin(bFin) && horaAMin(aFin) > horaAMin(bIni);

/** Devuelve lo que ya ocupa esa cancha en ese horario (o undefined si está libre). */
export function choqueCancha(d: AppData, q: { fecha: string; inicio: string; fin: string; cancha: string }, ignorar: string[] = []): Ocupacion | undefined {
  if (!q.cancha || !q.fecha) return undefined;
  return ocupacionDelDia(d, q.fecha).find((o) => o.cancha === q.cancha && !ignorar.includes(o.id) && solapan(q.inicio, q.fin, o.inicio, o.fin));
}

/** Lo mismo para algo que se repite cada semana (clase o turno fijo): mira las próximas `semanas`. */
export function choqueSemanal(d: AppData, q: { dia: number; desde?: string; inicio: string; fin: string; cancha: string }, ignorar: string[] = [], semanas = 8): { fecha: string; ocupa: Ocupacion } | undefined {
  let f = q.desde || hoyISO();
  for (let i = 0; i < 7 && diaSemana(f) !== q.dia; i++) f = sumarDias(f, 1);
  for (let s = 0; s < semanas; s++, f = sumarDias(f, 7)) {
    const ocupa = choqueCancha(d, { fecha: f, inicio: q.inicio, fin: q.fin, cancha: q.cancha }, ignorar);
    if (ocupa) return { fecha: f, ocupa };
  }
  return undefined;
}

const QUE_ES: Record<OrigenOcupacion, (o: Ocupacion) => string> = {
  reserva: (o) => `un turno (${o.titulo})`,
  fijo: (o) => `un turno fijo (${o.titulo})`,
  clase: (o) => `la clase «${o.titulo}»`,
  partido: (o) => `un partido de torneo (${o.titulo})`,
  evento: (o) => `la actividad «${o.titulo}»`,
  bloqueo: () => "un bloqueo de la agenda",
};

export function mensajeChoque(o: Ocupacion, fecha?: string): string {
  const cuando = fecha ? `el ${new Date(`${fecha}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })} ` : "";
  return `La ${o.cancha.replace(/^Cancha\s*/i, "Cancha ")} ya está ocupada ${cuando}de ${o.inicio} a ${o.fin} por ${QUE_ES[o.origen](o)}.`;
}

/**
 * Chequeo completo para programar un partido de torneo: primero las reglas propias del torneo
 * (misma pareja a la misma hora, cancha bloqueada) y después lo que ya hay en el club.
 */
export function conflictoClub(d: AppData | null | undefined, torneo: Torneo, partido: Partido, horario: string, cancha: string): string | null {
  const propio = conflictoAgenda(torneo, partido, horario, cancha);
  if (propio || !d || !horario || !cancha) return propio;
  const fecha = horario.slice(0, 10), inicio = horario.slice(11, 16);
  if (!horaValida(inicio)) return null;
  const fin = sumarMin(inicio, duracionDeCancha(d, cancha, torneo));
  const choque = choqueCancha(d, { fecha, inicio, fin, cancha }, [`partido_${partido.id}`]);
  return choque ? mensajeChoque(choque, fecha) : null;
}

/* ------------------------------------------------------------------ */
/* Detector de superposiciones que ya existen                           */
/* ------------------------------------------------------------------ */
export interface ChoqueDetectado { fecha: string; cancha: string; a: Ocupacion; b: Ocupacion; }

export function detectarChoques(d: AppData, desde = hoyISO(), dias = 30): ChoqueDetectado[] {
  const salida: ChoqueDetectado[] = [];
  for (let i = 0; i < dias; i++) {
    const fecha = sumarDias(desde, i);
    const porCancha = new Map<string, Ocupacion[]>();
    for (const o of ocupacionDelDia(d, fecha)) porCancha.set(o.cancha, [...(porCancha.get(o.cancha) || []), o]);
    for (const [cancha, lista] of porCancha) {
      for (let x = 0; x < lista.length; x++) for (let y = x + 1; y < lista.length; y++) {
        if (solapan(lista[x].inicio, lista[x].fin, lista[y].inicio, lista[y].fin)) salida.push({ fecha, cancha, a: lista[x], b: lista[y] });
      }
    }
  }
  return salida;
}
