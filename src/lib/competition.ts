import type { AgendaConfig, DiaAgenda, HorarioPareja, Pareja, Partido, Torneo, Zona } from "./logic";
import { generarBracket, generarFixture, recalcular, tablaOrdenada, uid } from "./logic";

export const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
export const HORAS = Array.from({ length: 16 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);

export function fechaKey(date: Date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function diaDeFecha(fecha: string) {
  if (!fecha) return "";
  return DIAS[(new Date(`${fecha}T12:00:00`).getDay() + 6) % 7];
}
export function fechaBonita(fecha: string, corta = false) {
  if (!fecha) return "Sin fecha";
  return new Date(`${fecha}T12:00:00`).toLocaleDateString("es-AR", { weekday: corta ? "short" : "long", day: "numeric", month: corta ? "short" : "long" });
}
export function proximaFecha(dia: string) {
  const index = DIAS.indexOf(dia);
  const hoy = new Date();
  const delta = (index - ((hoy.getDay() + 6) % 7) + 7) % 7;
  hoy.setDate(hoy.getDate() + (delta || 7));
  return fechaKey(hoy);
}
export function nombreParejaTorneo(t: Torneo, id: string | null, label?: string) {
  return t.parejas.find((p) => p.id === id)?.nombre || label || (id ? id : "A definir");
}
export function getAgenda(t: Torneo): AgendaConfig {
  if (t.agenda) return t.agenda;
  const canchas = [...new Set(["Cancha 1", ...t.partidos.map((p) => p.cancha).filter(Boolean)])];
  const fechas = [...new Set(t.partidos.map((p) => p.horario.slice(0, 10)).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();
  if (!fechas.length) fechas.push(fechaKey());
  return {
    canchas: canchas.map((nombre) => ({ nombre, duracion: 60 })),
    dias: fechas.map((fecha) => {
      const horas = t.partidos.filter((p) => p.horario.startsWith(fecha)).map((p) => Number(p.horario.slice(11, 13))).filter(Number.isFinite);
      const inicio = horas.length ? Math.max(0, Math.min(...horas) - 1) : 9;
      const fin = horas.length ? Math.min(23, Math.max(21, Math.max(...horas) + 2)) : 23;
      return { fecha, inicio: `${String(inicio).padStart(2, "0")}:00`, fin: `${String(fin).padStart(2, "0")}:00` };
    }),
    eventos: [], bloqueos: [], notas: {}, paso: 60,
  };
}
export function franjas(inicio: string, fin: string, paso: number) {
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  const result: string[] = [];
  for (let m = toMin(inicio); m < toMin(fin); m += paso) result.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  return result;
}
export function slotPara(hora: string, paso: number) {
  const min = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
  return `${String(Math.floor(Math.floor(min / paso) * paso / 60)).padStart(2, "0")}:${String(Math.floor(min / paso) * paso % 60).padStart(2, "0")}`;
}
export function getHorariosComunes(a?: HorarioPareja[], b?: HorarioPareja[]) {
  const result: HorarioPareja[] = [];
  for (const dia of DIAS) {
    const horasA = a?.find((s) => s.dia === dia)?.horas || [];
    const horasB = b?.find((s) => s.dia === dia)?.horas || [];
    const horas = horasA.filter((h) => horasB.includes(h));
    if (horas.length) result.push({ dia, horas });
  }
  return result;
}
export function getDisponibilidad(p: Pareja): HorarioPareja[] {
  return p.horarios || [];
}
export function seEnfrentaron(t: Torneo, a: string, b: string) {
  return t.partidos.some((p) => (p.pareja_a === a && p.pareja_b === b) || (p.pareja_a === b && p.pareja_b === a));
}
export function conflictoAgenda(t: Torneo, partido: Partido, horario: string, cancha: string): string | null {
  if (!horario) return null;
  const agenda = getAgenda(t);
  const fecha = horario.slice(0, 10), hora = horario.slice(11, 16);
  const inicio = Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
  const duracion = agenda.canchas.find((c) => c.nombre === cancha)?.duracion || 60;
  if (agenda.bloqueos.includes(`${fecha}_${slotPara(hora, agenda.paso)}_${cancha}`)) return "Esta cancha está bloqueada en ese horario.";
  for (const otro of t.partidos) {
    if (otro.id === partido.id || !otro.horario || otro.horario.slice(0, 10) !== fecha) continue;
    const otroInicio = Number(otro.horario.slice(11, 13)) * 60 + Number(otro.horario.slice(14, 16));
    const otroDuracion = agenda.canchas.find((c) => c.nombre === otro.cancha)?.duracion || 60;
    if (inicio >= otroInicio + otroDuracion || inicio + duracion <= otroInicio) continue;
    const mismos = [partido.pareja_a, partido.pareja_b].some((id) => id === otro.pareja_a || id === otro.pareja_b);
    if (mismos) return `Conflicto de disponibilidad: ${nombreParejaTorneo(t, otro.pareja_a)} ya tiene un partido a esa hora.`;
    if (cancha && cancha === otro.cancha) return `La cancha ${cancha} está ocupada a esa hora.`;
  }
  return null;
}

export function validarResultado(p: Partido): string | null {
  if (p.estado !== "finalizado") return null;
  if (!p.pareja_a || !p.pareja_b) return "Todavía no están definidas las dos parejas de este cruce.";
  if (!p.sets.length) return "Cargá al menos un set para finalizar el partido.";
  if (p.sets.some((s) => !Number.isInteger(s.games_a) || !Number.isInteger(s.games_b) || s.games_a < 0 || s.games_b < 0 || s.games_a === s.games_b)) return "Los games deben ser números enteros y no pueden quedar empatados.";
  const a = p.sets.filter((s) => s.games_a > s.games_b).length;
  const b = p.sets.filter((s) => s.games_b > s.games_a).length;
  if (a === b) return "El resultado está empatado. Cargá el set decisivo para finalizar.";
  return null;
}

/** Actualiza ganadores y avanza a la siguiente ronda, incluyendo byes y 3er puesto. */
export function propagarCuadro(t: Torneo): Torneo {
  if (!t.bracket) return t;
  const cruces = t.bracket.cruces.map((c) => ({ ...c }));
  const partidos = [...t.partidos];
  for (const c of cruces) {
    const p = partidos.find((x) => x.id === c.partido_id || (x.cruce_id && x.cruce_id === c.id));
    if (p && p.estado === "finalizado") {
      c.ganador = p.ganador;
      c.perdedor = p.ganador === p.pareja_a ? p.pareja_b : p.pareja_a;
    } else if (!c.bye) {
      c.ganador = null; c.perdedor = null;
    }
  }
  for (let pass = 0; pass < cruces.length; pass++) {
    for (const c of cruces.filter((x) => x.ronda > 0)) {
      const resolve = (origin: string) => {
        const match = origin.match(/^(Ganador|Perdedor) (c[\w_]+)/);
        if (!match) return null;
        const ref = cruces.find((x) => x.id === match[2]);
        return (match[1] === "Perdedor" ? ref?.perdedor : ref?.ganador) || null;
      };
      c.pareja_a = resolve(c.origen_a); c.pareja_b = resolve(c.origen_b);
      if (c.pareja_a && c.pareja_b) {
        const idx = partidos.findIndex((p) => p.id === c.partido_id || p.cruce_id === c.id);
        if (idx >= 0) partidos[idx] = { ...partidos[idx], pareja_a: c.pareja_a, pareja_b: c.pareja_b };
        else {
          const p: Partido = { id: uid("partido"), pareja_a: c.pareja_a, pareja_b: c.pareja_b, horario: "", cancha: "", mejor_de: t.configuracion.mejor_de || 3, sets: [], ganador: null, estado: "pendiente", fase: "eliminatoria", ronda: c.ronda_nombre, cruce_id: c.id };
          c.partido_id = p.id; partidos.push(p);
        }
      }
    }
  }
  return { ...t, bracket: { ...t.bracket, cruces }, partidos };
}

export function guardarPartido(t: Torneo, partido: Partido): Torneo {
  const setsA = partido.sets.filter((s) => s.games_a > s.games_b).length;
  const setsB = partido.sets.filter((s) => s.games_b > s.games_a).length;
  const ganador = partido.estado === "finalizado" ? (setsA > setsB ? partido.pareja_a : partido.pareja_b) : null;
  const p = { ...partido, ganador, sets: partido.sets.map((s, i) => ({ ...s, set: i + 1 })) };
  const partidos = t.partidos.some((x) => x.id === p.id) ? t.partidos.map((x) => x.id === p.id ? p : x) : [...t.partidos, p];
  let agenda = getAgenda(t);
  if (p.horario) agenda = asegurarDia(agenda, p.horario.slice(0, 10));
  if (p.cancha && !agenda.canchas.some((c) => c.nombre === p.cancha)) agenda = { ...agenda, canchas: [...agenda.canchas, { nombre: p.cancha, duracion: 60 }] };
  if (p.nota !== undefined) agenda = { ...agenda, notas: { ...agenda.notas, [p.id]: p.nota } };
  return propagarCuadro({ ...t, partidos, agenda });
}

export function crearCuadro(t: Torneo, ids?: (string | null)[], modo: "automatico" | "sorteo" | "manual" = "automatico", mejorDe = 3): Torneo {
  let parejas: (Pareja | null)[] = ids?.length ? ids.map((id) => t.parejas.find((p) => p.id === id) || null) : tablaOrdenada(recalcular(t));
  if (modo === "sorteo" || (modo === "automatico" && t.configuracion.byes_modo === "sorteo")) parejas = [...parejas].sort(() => Math.random() - 0.5);
  if (parejas.filter(Boolean).length < 2) return t;
  const bracket = generarBracket(parejas);
  if (modo === "manual" && ids?.length) {
    for (const c of bracket.cruces.filter((c) => c.ronda === 0)) {
      c.pareja_a = ids[c.orden * 2] || null; c.pareja_b = ids[c.orden * 2 + 1] || null;
      c.bye = !c.pareja_a || !c.pareja_b;
      c.origen_a = c.pareja_a ? `Cruce manual ${c.orden + 1}` : "BYE";
      c.origen_b = c.pareja_b ? `Cruce manual ${c.orden + 1}` : "BYE";
      c.ganador = c.bye ? c.pareja_a || c.pareja_b : null;
    }
  }
  if (t.configuracion.tercer_puesto && bracket.tamano >= 4) {
    const nr = Math.log2(bracket.tamano);
    bracket.cruces.push({ id: "c_tercer", ronda: nr, orden: 0, ronda_nombre: "3er puesto", pareja_a: null, pareja_b: null, ganador: null, perdedor: null, bye: false, partido_id: null, origen_a: `Perdedor c${nr - 2}_0`, origen_b: `Perdedor c${nr - 2}_1`, tercer_puesto: true });
  }
  const partidos = t.partidos.filter((p) => p.fase !== "eliminatoria" && !p.cruce_id);
  const next = propagarCuadro({ ...t, bracket, partidos });
  // Todos los cruces existen desde el inicio; los futuros esperan a sus ganadores.
  for (const c of next.bracket!.cruces) {
    if (c.bye || c.partido_id) continue;
    const p: Partido = { id: uid("partido"), pareja_a: c.pareja_a || "", pareja_b: c.pareja_b || "", pareja_a_label: c.origen_a, pareja_b_label: c.origen_b, horario: "", cancha: "", mejor_de: mejorDe, sets: [], ganador: null, estado: "pendiente", fase: "eliminatoria", ronda: c.ronda_nombre, cruce_id: c.id };
    c.partido_id = p.id; next.partidos.push(p);
  }
  return next;
}

export function fixtureZonas(t: Torneo, mejorDe = 3): Partido[] {
  return t.zonas.flatMap((z) => generarFixture(t.parejas.filter((p) => z.parejas.includes(p.id))).map((p) => ({ ...p, id: uid("partido"), fase: "zona", zona: z.id, ronda: `Zona ${z.nombre}`, horario: "", cancha: "", mejor_de: mejorDe })));
}
export function tablaZona(t: Torneo, z: Zona) {
  return tablaOrdenada(recalcular({ ...t, parejas: t.parejas.filter((p) => z.parejas.includes(p.id)), partidos: t.partidos.filter((p) => p.fase === "zona" && p.zona === z.id) }));
}
export function asignarZonas(zonas: Zona[], ids: string[], modo: "aleatorio" | "serpiente") {
  const copia = zonas.map((z) => ({ ...z, parejas: [] as string[] }));
  const orden = [...ids];
  if (modo === "aleatorio") orden.sort(() => Math.random() - 0.5);
  let i = 0;
  while (i < orden.length) {
    const forward = Math.floor(i / copia.length) % 2 === 0;
    const slot = forward ? i % copia.length : copia.length - 1 - i % copia.length;
    if (copia[slot].parejas.length < (copia[slot].cupo || 99)) copia[slot].parejas.push(orden[i]);
    else { const libre = copia.find((z) => z.parejas.length < (z.cupo || 99)); if (libre) libre.parejas.push(orden[i]); }
    i++;
  }
  return copia;
}
export function asegurarDia(agenda: AgendaConfig, fecha: string): AgendaConfig {
  if (agenda.dias.some((d) => d.fecha === fecha)) return agenda;
  return { ...agenda, dias: [...agenda.dias, { fecha, inicio: "09:00", fin: "23:00" }].sort((a, b) => a.fecha.localeCompare(b.fecha)) };
}
export function rangoDia(d: DiaAgenda, paso: number) { return franjas(d.inicio, d.fin, paso); }
