import type { AppData, Jugador, Partido, Torneo } from "./logic";
import { recalcular, tablaOrdenada, uid } from "./logic";
import { buscarJugador, nombreCompleto, nombreMostrar, normalizarTexto } from "./players";
import type {
  Americano, AmericanoPartido, AmericanoRonda, CierreTorneo, CircuitoConfig, ConfigInscripcion,
  EscaleraConfig, InscripcionTorneo, RetoEscalera,
} from "./tipos";
import { estadoSocio, type SetData } from "./club";
import { guardarPartido } from "./competition";

/* ------------------------------------------------------------------ */
/* Claves de jugadores                                                  */
/* ------------------------------------------------------------------ */
export function clavesDeJugador(j: Jugador): Set<string> {
  return new Set([j.id, j.nombre, nombreCompleto(j), j.apodo || ""].map((x) => normalizarTexto(x)).filter(Boolean));
}

/** ¿La clave usada en una pareja corresponde a este jugador del catálogo? */
export function claveEsJugador(data: AppData, clave: string, jugadorId: string): boolean {
  const j = data.jugadores_catalogo.find((x) => x.id === jugadorId);
  if (!j || !clave) return false;
  if (clavesDeJugador(j).has(normalizarTexto(clave))) return true;
  const porBusqueda = buscarJugador(data.jugadores_catalogo, clave);
  return !!porBusqueda && porBusqueda.id === jugadorId;
}

export function etiquetaJugador(data: AppData, clave: string): string {
  const j = buscarJugador(data.jugadores_catalogo, clave);
  return j ? nombreMostrar(j) : clave;
}

export function nombresDePareja(t: Torneo, parejaId: string, label?: string): string[] {
  const p = t.parejas.find((x) => x.id === parejaId);
  if (p) return [p.jugador1, p.jugador2].filter(Boolean);
  if (label) return label.split("/").map((s) => s.trim()).filter(Boolean);
  return parejaId ? [parejaId] : [];
}

/* ------------------------------------------------------------------ */
/* INSCRIPCIONES                                                        */
/* ------------------------------------------------------------------ */
export function configInscripcion(t: Torneo): ConfigInscripcion {
  return t.inscripcion || { abierta: false, cupo: 16, senia: 5000, horarios: ["18:00", "19:00", "20:00", "21:00"], categoria: "Libre" };
}

export function inscripcionesDe(data: AppData, torneoId: string): InscripcionTorneo[] {
  return (data.inscripciones || []).filter((i) => i.torneoId === torneoId).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function cupoOcupado(data: AppData, torneoId: string): number {
  return (data.inscripciones || []).filter((i) => i.torneoId === torneoId && (i.estado === "confirmada" || i.estado === "pendiente")).length;
}

export function resumenInscripciones(data: AppData, torneoId: string) {
  const lista = inscripcionesDe(data, torneoId);
  const t = data.torneos.find((x) => x.id === torneoId);
  const cupo = t ? configInscripcion(t).cupo : 0;
  return {
    total: lista.length,
    confirmadas: lista.filter((i) => i.estado === "confirmada").length,
    pendientes: lista.filter((i) => i.estado === "pendiente").length,
    espera: lista.filter((i) => i.estado === "lista_espera").length,
    rechazadas: lista.filter((i) => i.estado === "rechazada").length,
    cupo,
    ocupado: cupoOcupado(data, torneoId),
  };
}

export function agregarInscripcion(setData: SetData, data: AppData, ins: Omit<InscripcionTorneo, "id" | "fecha" | "estado"> & { estado?: InscripcionTorneo["estado"] }) {
  const t = data.torneos.find((x) => x.id === ins.torneoId);
  const cupo = t ? configInscripcion(t).cupo : 0;
  const lleno = cupoOcupado(data, ins.torneoId) >= cupo;
  const estado: InscripcionTorneo["estado"] = ins.estado || (lleno ? "lista_espera" : "pendiente");
  setData((d) => ({
    ...d,
    inscripciones: [...(d.inscripciones || []), { ...ins, estado, id: uid("ins"), fecha: new Date().toISOString() }],
  }));
  return estado;
}

export function cambiarEstadoInscripcion(setData: SetData, id: string, estado: InscripcionTorneo["estado"]) {
  setData((d) => ({ ...d, inscripciones: (d.inscripciones || []).map((i) => (i.id === id ? { ...i, estado } : i)) }));
}

export function eliminarInscripcion(setData: SetData, id: string) {
  setData((d) => ({ ...d, inscripciones: (d.inscripciones || []).filter((i) => i.id !== id) }));
}

/** Al liberarse un lugar, asciende el primero de la lista de espera. */
export function promoverListaEspera(setData: SetData, data: AppData, torneoId: string) {
  const t = data.torneos.find((x) => x.id === torneoId);
  if (!t) return null;
  const cupo = configInscripcion(t).cupo;
  if (cupoOcupado(data, torneoId) >= cupo) return null;
  const primero = inscripcionesDe(data, torneoId).find((i) => i.estado === "lista_espera");
  if (!primero) return null;
  cambiarEstadoInscripcion(setData, primero.id, "pendiente");
  return primero;
}

/** Enlace público para que las parejas se anoten solas. */
export function enlaceInscripcion(torneoId: string): string {
  try {
    const url = new URL(window.location.href);
    url.search = `?inscripcion=1&torneo=${encodeURIComponent(torneoId)}`;
    url.hash = "";
    return url.toString();
  } catch { return `?inscripcion=1&torneo=${encodeURIComponent(torneoId)}`; }
}

/* ------------------------------------------------------------------ */
/* CHECK-IN CON QR                                                      */
/* ------------------------------------------------------------------ */
export function checkinCodigo(torneoId: string, partidoId: string, nombre: string) {
  return `CHECKIN|${torneoId}|${partidoId}|${encodeURIComponent(nombre)}`;
}

export function parseCheckinCodigo(texto: string): { torneoId: string; partidoId: string; nombre: string } | null {
  const partes = (texto || "").trim().split("|");
  if (partes.length < 4 || partes[0].toUpperCase() !== "CHECKIN") return null;
  return { torneoId: partes[1], partidoId: partes[2], nombre: decodeURIComponent(partes.slice(3).join("|")) };
}

export function checkinDe(partido: { checkin?: Record<string, string> }, nombre: string): string | null {
  const reg = partido.checkin || {};
  const clave = Object.keys(reg).find((k) => normalizarTexto(k) === normalizarTexto(nombre));
  return clave ? reg[clave] : null;
}

export function marcarLlegada(setData: SetData, torneoId: string, partidoId: string, nombre: string) {
  setData((d) => ({
    ...d,
    torneos: d.torneos.map((t) => (t.id !== torneoId ? t : {
      ...t,
      partidos: t.partidos.map((p) => {
        if (p.id !== partidoId) return p;
        const checkin = { ...(p.checkin || {}) };
        const existente = Object.keys(checkin).find((k) => normalizarTexto(k) === normalizarTexto(nombre));
        checkin[existente || nombre] = new Date().toISOString();
        return { ...p, checkin };
      }),
    })),
  }));
}

export function quitarLlegada(setData: SetData, torneoId: string, partidoId: string, nombre: string) {
  setData((d) => ({
    ...d,
    torneos: d.torneos.map((t) => (t.id !== torneoId ? t : {
      ...t,
      partidos: t.partidos.map((p) => {
        if (p.id !== partidoId) return p;
        const checkin = { ...(p.checkin || {}) };
        for (const k of Object.keys(checkin)) if (normalizarTexto(k) === normalizarTexto(nombre)) delete checkin[k];
        return { ...p, checkin };
      }),
    })),
  }));
}

/** Da el partido por ganado al equipo contrario de la ausencia. */
export function darPorAusencia(setData: SetData, data: AppData, torneoId: string, partidoId: string, ladoAusente: "a" | "b"): string | null {
  const torneo = data.torneos.find((t) => t.id === torneoId);
  const partido = torneo?.partidos.find((p) => p.id === partidoId);
  if (!torneo || !partido) return "No se encontró el partido.";
  const ganador = ladoAusente === "a" ? partido.pareja_b : partido.pareja_a;
  const nombreGanador = ladoAusente === "a" ? (partido.pareja_b_label || torneo.parejas.find((x) => x.id === partido.pareja_b)?.nombre || partido.pareja_b) : (partido.pareja_a_label || torneo.parejas.find((x) => x.id === partido.pareja_a)?.nombre || partido.pareja_a);
  // Resultado por ausencia: set 6-0 para el equipo presente (así el cuadro y la tabla lo toman como victoria).
  const sets = ladoAusente === "a" ? [{ set: 1, games_a: 0, games_b: 6 }] : [{ set: 1, games_a: 6, games_b: 0 }];
  const actualizado = { ...partido, estado: "finalizado" as const, sets, ganador, ausencia: ladoAusente, nota: `Ganado por ausencia del equipo ${ladoAusente === "a" ? "A" : "B"} (6-0)` };
  setData((d) => ({ ...d, torneos: d.torneos.map((t) => (t.id === torneoId ? guardarPartido(t, actualizado) : t)) }));
  return `Partido dado por ganado a ${nombreGanador} por ausencia.`;
}

/* ------------------------------------------------------------------ */
/* AMERICANO · parejas rotativas y puntaje individual                  */
/* ------------------------------------------------------------------ */
function barajar<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

export function generarRondasAmericano(jugadores: string[], rondas: number, canchas?: number): AmericanoRonda[] {
  const n = jugadores.length;
  if (n < 4) return [];
  const maxCanchas = Math.max(1, Math.min(canchas && canchas > 0 ? canchas : Math.floor(n / 4), Math.floor(n / 4)));
  const porRonda = maxCanchas * 4;
  const parejasVistas = new Map<string, number>();
  const rivalesVistos = new Map<string, number>();
  const k = (a: string, b: string) => [a, b].sort().join("|");
  const out: AmericanoRonda[] = [];
  let pool = [...jugadores];
  for (let r = 0; r < Math.max(1, rondas); r++) {
    const disponibles = pool.slice(0, porRonda);
    let mejor: string[] | null = null;
    let mejorScore = Infinity;
    for (let intento = 0; intento < 80; intento++) {
      const cand = barajar(disponibles);
      let score = 0;
      for (let c = 0; c < maxCanchas; c++) {
        const [a, b, x, y] = cand.slice(c * 4, c * 4 + 4);
        score += (parejasVistas.get(k(a, b)) || 0) + (parejasVistas.get(k(x, y)) || 0);
        for (const p1 of [a, b]) for (const p2 of [x, y]) score += (rivalesVistos.get(k(p1, p2)) || 0) * 0.3;
      }
      if (score < mejorScore) { mejorScore = score; mejor = cand; }
      if (score === 0) break;
    }
    const orden = mejor || disponibles;
    const partidos: AmericanoPartido[] = [];
    for (let c = 0; c < maxCanchas; c++) {
      const [a, b, x, y] = orden.slice(c * 4, c * 4 + 4);
      if (!a || !b || !x || !y) continue;
      for (const p of [a, b]) for (const q of [x, y]) rivalesVistos.set(k(p, q), (rivalesVistos.get(k(p, q)) || 0) + 1);
      parejasVistas.set(k(a, b), (parejasVistas.get(k(a, b)) || 0) + 1);
      parejasVistas.set(k(x, y), (parejasVistas.get(k(x, y)) || 0) + 1);
      partidos.push({ id: uid("am"), cancha: `Cancha ${c + 1}`, a: [a, b], b: [x, y], puntosA: null, puntosB: null });
    }
    out.push({ n: r + 1, partidos });
    pool = [...pool.slice(1), pool[0]];
  }
  return out;
}

export interface FilaAmericano { jugador: string; pj: number; ganados: number; favor: number; contra: number; diferencia: number }

export function tablaAmericano(americano: Americano): FilaAmericano[] {
  const mapa = new Map<string, FilaAmericano>();
  const get = (j: string) => {
    let f = mapa.get(j);
    if (!f) { f = { jugador: j, pj: 0, ganados: 0, favor: 0, contra: 0, diferencia: 0 }; mapa.set(j, f); }
    return f;
  };
  for (const j of americano.jugadores) get(j);
  for (const r of americano.rondas) for (const p of r.partidos) {
    if (p.puntosA === null || p.puntosB === null) continue;
    for (const j of p.a) { const f = get(j); f.pj++; f.favor += p.puntosA; f.contra += p.puntosB; if (p.puntosA > p.puntosB) f.ganados++; }
    for (const j of p.b) { const f = get(j); f.pj++; f.favor += p.puntosB; f.contra += p.puntosA; if (p.puntosB > p.puntosA) f.ganados++; }
  }
  return [...mapa.values()].map((f) => ({ ...f, diferencia: f.favor - f.contra })).sort((a, b) => b.ganados - a.ganados || b.diferencia - a.diferencia || b.favor - a.favor);
}

/* ---------- Americano como FORMATO de torneo ---------- */

/** Jugadores del torneo (nombres) para armar las rondas del americano. */
export function jugadoresDeTorneo(torneo: Torneo): string[] {
  const out: string[] = [];
  const agregar = (n: string) => { const v = (n || "").trim(); if (v && !out.some((x) => normalizarTexto(x) === normalizarTexto(v))) out.push(v); };
  for (const j of torneo.jugadores || []) agregar(j.apodo && j.usarApodo ? j.apodo : j.nombre);
  if (out.length < 4) for (const p of torneo.parejas || []) { agregar(p.jugador1); agregar(p.jugador2); }
  return out;
}

/**
 * Genera las rondas del americano dentro del torneo: cada partido guarda las parejas
 * rotativas en `pareja_a_label` / `pareja_b_label` (fase "americano"), así se juegan,
 * se cargan resultados y se ven quiénes juegan en cada ronda desde Partidos/Resultados.
 */
export function generarAmericanoTorneo(torneo: Torneo, rondas: number, canchas?: number): { torneo: Torneo; partidos: Partido[]; jugadores: string[] } {
  const jugadores = jugadoresDeTorneo(torneo);
  const total = Math.max(1, Math.min(30, Number(rondas) || 5));
  const generadas = generarRondasAmericano(jugadores, total, canchas);
  const fechaBase = new Date(); fechaBase.setHours(18, 0, 0, 0);
  const partidos: Partido[] = [];
  generadas.forEach((r, idx) => {
    const hora = new Date(fechaBase); hora.setDate(fechaBase.getDate() + Math.floor(idx / 3)); hora.setMinutes(idx % 3 === 0 ? 0 : 0);
    const fechaHora = `${hora.getFullYear()}-${String(hora.getMonth() + 1).padStart(2, "0")}-${String(hora.getDate()).padStart(2, "0")}T${String(18 + (idx % 3)).padStart(2, "0")}:00`;
    r.partidos.forEach((p) => {
      const la = p.a.join(" / "); const lb = p.b.join(" / ");
      partidos.push({ id: p.id, pareja_a: la, pareja_b: lb, pareja_a_label: la, pareja_b_label: lb, horario: fechaHora, cancha: p.cancha, mejor_de: 1, sets: [], ganador: null, estado: "pendiente", fase: "americano", ronda: `Ronda ${r.n}`, nota: "" });
    });
  });
  const limpio = { ...torneo, formato: "americano" as const, partidos: [...torneo.partidos.filter((p) => p.fase !== "americano"), ...partidos] };
  return { torneo: limpio, partidos, jugadores };
}

/** Partidos del americano agrupados por ronda, con los jugadores de cada partido. */
export function rondasAmericanoTorneo(torneo: Torneo): { ronda: string; n: number; partidos: Partido[] }[] {
  const partidos = torneo.partidos.filter((p) => p.fase === "americano");
  const mapa = new Map<string, Partido[]>();
  for (const p of partidos) {
    const r = p.ronda || "Ronda";
    if (!mapa.has(r)) mapa.set(r, []);
    mapa.get(r)!.push(p);
  }
  return [...mapa.entries()].map(([ronda, lista], i) => ({ ronda, n: Number((ronda.match(/(\d+)/) || [])[1]) || i + 1, partidos: lista.sort((a, b) => (a.cancha || "").localeCompare(b.cancha || "")) })).sort((a, b) => a.n - b.n);
}

/** Tabla individual del americano del torneo: puntos/games a favor, ganados y diferencia. */
export function tablaAmericanoTorneo(torneo: Torneo): FilaAmericano[] {
  const mapa = new Map<string, FilaAmericano>();
  const get = (j: string) => {
    let f = mapa.get(j);
    if (!f) { f = { jugador: j, pj: 0, ganados: 0, favor: 0, contra: 0, diferencia: 0 }; mapa.set(j, f); }
    return f;
  };
  for (const j of jugadoresDeTorneo(torneo)) get(j);
  const nombres = (p: Partido, lado: "a" | "b") => String((lado === "a" ? (p.pareja_a_label || p.pareja_a) : (p.pareja_b_label || p.pareja_b)) || "").split("/").map((x) => x.trim()).filter(Boolean);
  for (const p of torneo.partidos) {
    if (p.fase !== "americano" || p.estado !== "finalizado" || !p.sets?.length) continue;
    const ptsA = p.sets.reduce((n, s) => n + (Number(s.games_a) || 0), 0);
    const ptsB = p.sets.reduce((n, s) => n + (Number(s.games_b) || 0), 0);
    for (const j of nombres(p, "a")) { const f = get(j); f.pj++; f.favor += ptsA; f.contra += ptsB; if (ptsA > ptsB) f.ganados++; }
    for (const j of nombres(p, "b")) { const f = get(j); f.pj++; f.favor += ptsB; f.contra += ptsA; if (ptsB > ptsA) f.ganados++; }
  }
  return [...mapa.values()].map((f) => ({ ...f, diferencia: f.favor - f.contra })).sort((a, b) => b.ganados - a.ganados || b.diferencia - a.diferencia || b.favor - a.favor);
}

export function proximaRondaAmericano(americano: Americano) {
  const r = americano.rondas.find((x) => x.partidos.some((p) => p.puntosA === null || p.puntosB === null));
  return r?.n ?? null;
}

/* ------------------------------------------------------------------ */
/* CIRCUITO ANUAL                                                       */
/* ------------------------------------------------------------------ */
/** Orden final de las parejas de un torneo (para repartir puntos del circuito). */
export function puestosDeTorneo(torneo: Torneo): string[] {
  const b = torneo.bracket;
  if (b && b.cruces.length) {
    const maxR = Math.max(...b.cruces.map((c) => c.ronda));
    const orden: string[] = [];
    const final = b.cruces.find((c) => c.ronda === maxR && !c.tercer_puesto);
    if (!final || !final.ganador) return tablaOrdenada(recalcular(torneo)).map((p) => p.id);
    orden.push(final.ganador);
    const perdedorFinal = final.ganador === final.pareja_a ? final.pareja_b : final.pareja_a;
    if (perdedorFinal) orden.push(perdedorFinal);
    for (let r = maxR - 1; r >= 0; r--) {
      for (const c of b.cruces.filter((x) => x.ronda === r && !x.tercer_puesto)) {
        if (!c.ganador) continue;
        const perdedor = c.ganador === c.pareja_a ? c.pareja_b : c.pareja_a;
        if (perdedor) orden.push(perdedor);
      }
    }
    const resto = tablaOrdenada(recalcular(torneo)).map((p) => p.id).filter((id) => !orden.includes(id));
    return [...orden, ...resto];
  }
  return tablaOrdenada(recalcular(torneo)).map((p) => p.id);
}

export interface FilaCircuito {
  clave: string;
  jugador: Jugador | null;
  nombre: string;
  puntos: number;
  posicion: number;
  torneos: { torneo: string; puesto: number; puntos: number }[];
  clasificado: boolean;
}

export function circuitoConfig(data: AppData): CircuitoConfig {
  return data.circuito || {
    nombre: "Circuito Anual",
    temporada: new Date().getFullYear(),
    torneoIds: data.torneos.map((t) => t.id),
    puntosPorPuesto: [100, 70, 50, 35, 25, 18, 12, 8, 5, 3],
    clasificadosMaster: 8,
  };
}

/** Suma los puntos de todos los torneos del circuito y marca los clasificados al Master. */
export function tablaCircuito(data: AppData, cfg: CircuitoConfig): FilaCircuito[] {
  const acum = new Map<string, { jugador: Jugador | null; nombre: string; puntos: number; torneos: { torneo: string; puesto: number; puntos: number }[] }>();
  for (const torneoId of cfg.torneoIds) {
    const torneo = data.torneos.find((t) => t.id === torneoId);
    if (!torneo) continue;
    const orden = puestosDeTorneo(torneo);
    const mejorPorJugador = new Map<string, { puesto: number; puntos: number }>();
    orden.forEach((parejaId, idx) => {
      const pts = cfg.puntosPorPuesto[idx] ?? 0;
      if (pts <= 0) return;
      const nombres = nombresDePareja(torneo, parejaId);
      for (const clave of nombres) {
        const jugador = buscarJugador(data.jugadores_catalogo, clave) || null;
        const key = jugador ? jugador.id : normalizarTexto(clave);
        const actual = mejorPorJugador.get(key);
        if (!actual || pts > actual.puntos) mejorPorJugador.set(key, { puesto: idx + 1, puntos: pts });
      }
    });
    for (const [key, val] of mejorPorJugador) {
      const reg = acum.get(key) || { jugador: data.jugadores_catalogo.find((j) => j.id === key) || null, nombre: key, puntos: 0, torneos: [] };
      if (reg.jugador) reg.nombre = nombreMostrar(reg.jugador);
      reg.puntos += val.puntos;
      reg.torneos.push({ torneo: torneo.nombre, puesto: val.puesto, puntos: val.puntos });
      acum.set(key, reg);
    }
  }
  const filas = [...acum.entries()].map(([clave, r]) => ({ clave, jugador: r.jugador, nombre: r.nombre, puntos: r.puntos, torneos: r.torneos, posicion: 0, clasificado: false }));
  filas.sort((a, b) => b.puntos - a.puntos || a.nombre.localeCompare(b.nombre));
  filas.forEach((f, i) => { f.posicion = i + 1; f.clasificado = i < cfg.clasificadosMaster && f.puntos > 0; });
  return filas;
}

/* ------------------------------------------------------------------ */
/* ESCALERA                                                             */
/* ------------------------------------------------------------------ */
export function escaleraDe(data: AppData): EscaleraConfig {
  return data.escalera || { orden: [], maxSalto: 2, retos: [] };
}

/** Escalera de parejas: misma estructura que la individual pero con parejas en el orden. */
export function escaleraParejasDe(data: AppData): EscaleraConfig {
  return data.escalera_parejas || { orden: [], maxSalto: 2, retos: [] };
}

/** Todas las parejas del club (de todos los torneos), sin repetir por nombre. */
export function parejasDelClub(data: AppData): { id: string; nombre: string; torneo: string }[] {
  const vistas = new Set<string>();
  const lista: { id: string; nombre: string; torneo: string }[] = [];
  for (const t of data.torneos) {
    for (const p of t.parejas || []) {
      const clave = (p.nombre || "").trim().toLowerCase();
      if (!clave || vistas.has(clave)) continue;
      vistas.add(clave);
      lista.push({ id: p.id, nombre: p.nombre, torneo: t.nombre });
    }
  }
  return lista.sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** Nombre visible de una clave de escalera de parejas (id de pareja o texto libre). */
export function etiquetaParejaEscalera(data: AppData, clave: string): string {
  const p = parejasDelClub(data).find((x) => x.id === clave);
  return p ? p.nombre : clave;
}

export function puedeRetar(cfg: EscaleraConfig, retador: string, retado: string): boolean {
  const iRetador = cfg.orden.indexOf(retador);
  const iRetado = cfg.orden.indexOf(retado);
  if (iRetador < 0 || iRetado < 0 || iRetador === iRetado) return false;
  return iRetado < iRetador && iRetador - iRetado <= Math.max(1, cfg.maxSalto);
}

/** Si el retador gana, toma el lugar del retado y el retado baja un puesto. */
export function resolverReto(cfg: EscaleraConfig, reto: RetoEscalera, ganador: string): { cfg: EscaleraConfig; mensaje: string } {
  const orden = [...cfg.orden];
  const retos = cfg.retos.map((r) => (r.id === reto.id ? { ...r, estado: "jugado" as const, ganador } : r));
  let mensaje = "Resultado guardado: la escalera no cambia.";
  if (ganador === reto.retador) {
    const iRetador = orden.indexOf(reto.retador);
    const iRetado = orden.indexOf(reto.retado);
    if (iRetador >= 0 && iRetado >= 0 && iRetador > iRetado) {
      orden.splice(iRetador, 1);
      orden.splice(iRetado, 0, reto.retador);
      mensaje = `${reto.retador} le ganó a ${reto.retado} y toma su lugar (puesto ${iRetado + 1}).`;
    }
  }
  return { cfg: { ...cfg, orden, retos }, mensaje };
}

/* ------------------------------------------------------------------ */
/* CIERRE DE TORNEO · podio                                             */
/* ------------------------------------------------------------------ */
export interface PuestoPodio { parejaId: string | null; nombre: string; jugadores: string[] }

export function podioTorneo(torneo: Torneo): { campeon: PuestoPodio | null; subcampeon: PuestoPodio | null; tercero: PuestoPodio | null } {
  const armar = (parejaId: string | null): PuestoPodio | null => {
    if (!parejaId) return null;
    const p = torneo.parejas.find((x) => x.id === parejaId);
    return { parejaId, nombre: p?.nombre || parejaId, jugadores: p ? [p.jugador1, p.jugador2].filter(Boolean) : [parejaId] };
  };
  const b = torneo.bracket;
  if (b && b.cruces.length) {
    const maxR = Math.max(...b.cruces.map((c) => c.ronda));
    const final = b.cruces.find((c) => c.ronda === maxR && !c.tercer_puesto);
    if (final?.ganador) {
      const sub = final.ganador === final.pareja_a ? final.pareja_b : final.pareja_a;
      const bronce = b.cruces.find((c) => c.tercer_puesto && c.ganador);
      let tercero: PuestoPodio | null = bronce ? armar(bronce.ganador) : null;
      if (!tercero) {
        const semis = b.cruces.filter((c) => c.ronda === maxR - 1 && !c.tercer_puesto && c.ganador);
        const perdedores = semis.map((c) => (c.ganador === c.pareja_a ? c.pareja_b : c.pareja_a)).filter(Boolean) as string[];
        tercero = perdedores.length ? armar(perdedores[0]) : null;
      }
      return { campeon: armar(final.ganador), subcampeon: armar(sub), tercero };
    }
  }
  const tabla = tablaOrdenada(recalcular(torneo));
  const conPartidos = tabla.filter((p) => p.pj > 0);
  const orden = (conPartidos.length ? conPartidos : tabla).slice(0, 3);
  return { campeon: armar(orden[0]?.id || null), subcampeon: armar(orden[1]?.id || null), tercero: armar(orden[2]?.id || null) };
}

export function cierreDeTorneo(data: AppData, torneoId: string): CierreTorneo | undefined {
  return (data.cierres_torneo || []).find((c) => c.torneoId === torneoId);
}

export function guardarCierreTorneo(setData: SetData, cierre: CierreTorneo) {
  setData((d) => ({
    ...d,
    cierres_torneo: [...(d.cierres_torneo || []).filter((c) => c.torneoId !== cierre.torneoId), cierre],
  }));
}

/** Genera y descarga una imagen PNG del cierre del torneo para compartir. */
export async function descargarCierrePNG(cierre: CierreTorneo, torneo: Torneo, tituloClub: string, primario = "#a3e635", secundario = "#38bdf8") {
  const W = 1080, H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#070b14"); grad.addColorStop(0.55, "#0f172a"); grad.addColorStop(1, "#1e1b4b");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = primario; ctx.fillRect(0, 0, W, 18);
  ctx.textAlign = "center";
  ctx.fillStyle = "#94a3b8"; ctx.font = "700 30px Arial";
  ctx.fillText(tituloClub.toUpperCase(), W / 2, 100);
  ctx.fillStyle = "#ffffff"; ctx.font = "900 64px Arial";
  const lineas = (texto: string, max: number) => {
    const palabras = texto.split(" ");
    const res: string[] = []; let actual = "";
    for (const p of palabras) { if ((actual + " " + p).trim().length > max) { res.push(actual.trim()); actual = p; } else actual += " " + p; }
    if (actual.trim()) res.push(actual.trim());
    return res;
  };
  let y = 190;
  for (const l of lineas(torneo.nombre.toUpperCase(), 22)) { ctx.fillText(l, W / 2, y); y += 68; }
  ctx.fillStyle = secundario; ctx.font = "900 40px Arial";
  ctx.fillText("🏆 CIERRE DEL TORNEO", W / 2, y + 20);
  const podios: [string, string | undefined, string][] = [["CAMPEÓN", cierre.campeon, "#fbbf24"], ["SUBCAMPEÓN", cierre.subcampeon, "#cbd5e1"], ["TERCER PUESTO", cierre.tercero, "#f97316"]];
  let py = y + 100;
  for (const [titulo, nombre, color] of podios) {
    if (!nombre) continue;
    ctx.fillStyle = "rgba(255,255,255,.06)"; ctx.beginPath(); ctx.roundRect(90, py, W - 180, 140, 26); ctx.fill();
    ctx.fillStyle = color; ctx.font = "900 26px Arial"; ctx.fillText(titulo, W / 2, py + 46);
    ctx.fillStyle = "#ffffff"; ctx.font = "900 46px Arial"; ctx.fillText(nombre.toUpperCase(), W / 2, py + 104);
    py += 164;
  }
  if (cierre.premios?.length) {
    ctx.fillStyle = "#a3e635"; ctx.font = "900 26px Arial"; ctx.fillText("PREMIOS", W / 2, py + 30);
    ctx.fillStyle = "#e2e8f0"; ctx.font = "600 28px Arial";
    py += 72;
    for (const pr of cierre.premios.slice(0, 6)) {
      ctx.fillText(`${pr.puesto}: ${pr.descripcion}${pr.monto ? ` (${pr.monto})` : ""}`.slice(0, 54), W / 2, py);
      py += 42;
    }
  }
  if (cierre.notas?.trim()) {
    ctx.fillStyle = "#cbd5e1"; ctx.font = "italic 26px Arial";
    for (const l of lineas(cierre.notas.trim(), 52).slice(0, 3)) { py += 14; ctx.fillText(l, W / 2, py + 26); }
  }
  ctx.fillStyle = "#64748b"; ctx.font = "600 24px Arial";
  ctx.fillText(new Date().toLocaleDateString("es-AR"), W / 2, H - 50);
  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url; a.download = `cierre-${torneo.nombre.replace(/\s+/g, "-").toLowerCase()}.png`; a.click();
}

/* ------------------------------------------------------------------ */
/* LOGROS                                                               */
/* ------------------------------------------------------------------ */
export interface Logro { id: string; nombre: string; descripcion: string; emoji: string; logrado: boolean; progreso: string }

export function logrosJugador(data: AppData, jugadorId: string): Logro[] {
  const jugador = data.jugadores_catalogo.find((j) => j.id === jugadorId);
  if (!jugador) return [];
  let partidos = 0, ganados = 0;
  let racha = 0, mejorRacha = 0;
  const torneosJugados = new Set<string>();
  let campeon = 0, finalista = 0;
  for (const t of data.torneos) {
    const ordenados = [...t.partidos].filter((p) => p.estado === "finalizado").sort((a, b) => (a.horario || "").localeCompare(b.horario || ""));
    for (const p of ordenados) {
      const a = nombresDePareja(t, p.pareja_a, p.pareja_a_label);
      const b = nombresDePareja(t, p.pareja_b, p.pareja_b_label);
      const enA = a.some((c) => claveEsJugador(data, c, jugadorId));
      const enB = b.some((c) => claveEsJugador(data, c, jugadorId));
      if (!enA && !enB) continue;
      torneosJugados.add(t.id);
      partidos++;
      const gano = (enA && p.ganador === p.pareja_a) || (enB && p.ganador === p.pareja_b);
      if (gano) { ganados++; racha++; mejorRacha = Math.max(mejorRacha, racha); } else racha = 0;
    }
    const podio = podioTorneo(t);
    const suyo = (p: PuestoPodio | null) => !!p && p.jugadores.some((c) => claveEsJugador(data, c, jugadorId));
    if (suyo(podio.campeon)) campeon++;
    if (suyo(podio.subcampeon)) finalista++;
  }
  const est = data.estadisticas?.[jugadorId];
  if (est) mejorRacha = Math.max(mejorRacha, est.mejor_racha || 0);
  const ascensos = (jugador.historialCategorias || []).filter((m) => {
    const orden = ["8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra"];
    return orden.indexOf(String(m.hasta)) > orden.indexOf(String(m.desde));
  }).length;
  const estado = estadoSocio(data, jugadorId);
  const categoria = String(jugador.categoria || "");
  return [
    { id: "primer-partido", nombre: "Primer partido", descripcion: "Jugaste tu primer partido oficial en el club.", emoji: "🎾", logrado: partidos >= 1, progreso: `${Math.min(partidos, 1)}/1` },
    { id: "diez-partidos", nombre: "10 partidos", descripcion: "Diez partidos finalizados en torneos.", emoji: "🔟", logrado: partidos >= 10, progreso: `${Math.min(partidos, 10)}/10` },
    { id: "cincuenta-partidos", nombre: "50 partidos", descripcion: "Medio centenar de partidos jugados.", emoji: "🏅", logrado: partidos >= 50, progreso: `${Math.min(partidos, 50)}/50` },
    { id: "racha-5", nombre: "Racha de 5", descripcion: "Cinco victorias consecutivas.", emoji: "🔥", logrado: mejorRacha >= 5, progreso: `${Math.min(mejorRacha, 5)}/5` },
    { id: "finalista", nombre: "Finalista", descripcion: "Llegaste a una final de torneo.", emoji: "🥈", logrado: finalista >= 1, progreso: `${Math.min(finalista, 1)}/1` },
    { id: "campeon", nombre: "Campeón", descripcion: "Ganaste un torneo del club.", emoji: "🏆", logrado: campeon >= 1, progreso: `${Math.min(campeon, 1)}/1` },
    { id: "ascenso", nombre: "Ascenso", descripcion: "Subiste de categoría en el ranking del club.", emoji: "📈", logrado: ascensos >= 1, progreso: `${Math.min(ascensos, 1)}/1` },
    { id: "top", nombre: "Primera línea", descripcion: "Jugás en 1ra o 2da categoría.", emoji: "⭐", logrado: categoria === "1ra" || categoria === "2da", progreso: categoria || "—" },
    { id: "fiel", nombre: "Habitual del club", descripcion: "Jugaste en dos o más torneos.", emoji: "🤝", logrado: torneosJugados.size >= 2, progreso: `${Math.min(torneosJugados.size, 2)}/2` },
    { id: "al-dia", nombre: "Socio al día", descripcion: "No tenés cuotas pendientes.", emoji: "✅", logrado: estado.estado !== "deudor", progreso: estado.estado === "deudor" ? `${estado.cuotas.filter((c) => c.estado === "pendiente").length} pendiente(s)` : "Al día" },
  ];
}

/* ------------------------------------------------------------------ */
/* CARA A CARA                                                          */
/* ------------------------------------------------------------------ */
export interface Cruzado { fecha: string; fuente: string; a: string[]; b: string[]; ganador: "a" | "b" | null; marcador: string }

export function partidosCruzados(data: AppData): Cruzado[] {
  const out: Cruzado[] = [];
  for (const t of data.torneos) {
    for (const p of t.partidos) {
      if (p.estado !== "finalizado") continue;
      out.push({
        fecha: (p.horario || "").slice(0, 10), fuente: t.nombre,
        a: nombresDePareja(t, p.pareja_a, p.pareja_a_label), b: nombresDePareja(t, p.pareja_b, p.pareja_b_label),
        ganador: p.ganador === p.pareja_a ? "a" : p.ganador === p.pareja_b ? "b" : null,
        marcador: (p.sets || []).map((s) => `${s.games_a}-${s.games_b}`).join(" · "),
      });
    }
  }
  for (const d of data.desafios || []) {
    if (d.estado !== "finalizado") continue;
    out.push({
      fecha: d.fecha, fuente: "Desafío",
      a: d.jugadoresA?.length ? d.jugadoresA : String(d.parejaA).split("/").map((s) => s.trim()).filter(Boolean),
      b: d.jugadoresB?.length ? d.jugadoresB : String(d.parejaB).split("/").map((s) => s.trim()).filter(Boolean),
      ganador: d.ganador === d.parejaA ? "a" : d.ganador === d.parejaB ? "b" : null,
      marcador: (d.sets || []).map((s) => `${s.games_a}-${s.games_b}`).join(" · "),
    });
  }
  return out.sort((x, y) => y.fecha.localeCompare(x.fecha));
}

function ladoTiene(data: AppData, lado: string[], nombres: string[]): boolean {
  const usados = new Set<number>();
  return nombres.every((n) => {
    const i = lado.findIndex((c, idx) => !usados.has(idx) && (normalizarTexto(c) === normalizarTexto(n) || claveEsJugador(data, c, buscarJugador(data.jugadores_catalogo, n)?.id || "__none__")));
    if (i < 0) return false;
    usados.add(i);
    return true;
  });
}

export interface CaraACara {
  rivales: { pj: number; victoriasA: number; victoriasB: number; sinResultado: number };
  companeros: { pj: number; ganados: number; perdidos: number } | null;
  partidos: Cruzado[];
}

/** Compara dos jugadores o dos parejas (array de 1 o 2 nombres cada lado). */
export function caraACara(data: AppData, a: string[], b: string[]): CaraACara {
  const todos = partidosCruzados(data);
  const rivales = { pj: 0, victoriasA: 0, victoriasB: 0, sinResultado: 0 };
  const comp = { pj: 0, ganados: 0, perdidos: 0 };
  const listado: Cruzado[] = [];
  for (const p of todos) {
    const aEnA = ladoTiene(data, p.a, a), aEnB = ladoTiene(data, p.b, a);
    const bEnA = ladoTiene(data, p.a, b), bEnB = ladoTiene(data, p.b, b);
    if ((aEnA && bEnB) || (aEnB && bEnA)) {
      rivales.pj++;
      const ganoA = (aEnA && p.ganador === "a") || (aEnB && p.ganador === "b");
      const ganoB = (bEnB && p.ganador === "b") || (bEnA && p.ganador === "a");
      if (ganoA) rivales.victoriasA++; else if (ganoB) rivales.victoriasB++; else rivales.sinResultado++;
      listado.push(p);
    } else if (a.length === 2 && b.length === 2) {
      const juntosA = aEnA && bEnA, juntosB = aEnB && bEnB;
      if (juntosA || juntosB) {
        comp.pj++;
        const gano = (juntosA && p.ganador === "a") || (juntosB && p.ganador === "b");
        if (gano) comp.ganados++; else comp.perdidos++;
      }
    }
  }
  return { rivales, companeros: a.length === 2 && b.length === 2 ? comp : null, partidos: listado };
}
