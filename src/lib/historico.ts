import type { AppData, Jugador } from "./logic";
import { buscarJugador, nombreCompleto, normalizarTexto } from "./players";

export interface PartidoHistorico {
  fecha: string;
  fuente: string; // nombre del torneo o "Desafío"
  gano: boolean | null; // desde el punto de vista de la dupla
}

export interface DuplaHistorica {
  clave: string;
  nombres: [string, string];
  jugadores: [Jugador | null, Jugador | null];
  veces: number;
  finalizados: number;
  ganados: number;
  perdidos: number;
  rendimiento: number;
  torneos: string[];
  primera: string;
  ultima: string;
  partidos: PartidoHistorico[];
}

function claveDupla(a: string, b: string) {
  return [normalizarTexto(a), normalizarTexto(b)].sort().join("__");
}

/** Análisis de TODAS las duplas que se formaron alguna vez (fijas o no), en torneos y desafíos. */
export function analisisDuplas(data: AppData): DuplaHistorica[] {
  const mapa = new Map<string, DuplaHistorica>();
  const registrar = (n1: string, n2: string, fecha: string, fuente: string, gano: boolean | null, finalizado: boolean) => {
    if (!n1 || !n2 || normalizarTexto(n1) === normalizarTexto(n2)) return;
    const clave = claveDupla(n1, n2);
    const [primero] = clave.split("__");
    const nombres: [string, string] = normalizarTexto(n1) === primero ? [n1, n2] : [n2, n1];
    let dupla = mapa.get(clave);
    if (!dupla) {
      dupla = {
        clave,
        nombres,
        jugadores: [buscarJugador(data.jugadores_catalogo, nombres[0]) || null, buscarJugador(data.jugadores_catalogo, nombres[1]) || null],
        veces: 0,
        finalizados: 0,
        ganados: 0,
        perdidos: 0,
        rendimiento: 0,
        torneos: [],
        primera: fecha || "9999",
        ultima: "",
        partidos: [],
      };
      mapa.set(clave, dupla);
    }
    dupla.veces += 1;
    if (finalizado) {
      dupla.finalizados += 1;
      if (gano === true) dupla.ganados += 1;
      if (gano === false) dupla.perdidos += 1;
    }
    if (fuente && !dupla.torneos.includes(fuente)) dupla.torneos.push(fuente);
    if (fecha) {
      if (fecha < dupla.primera) dupla.primera = fecha;
      if (fecha > dupla.ultima) dupla.ultima = fecha;
    }
    dupla.partidos.push({ fecha, fuente, gano: finalizado ? gano : null });
  };

  for (const torneo of data.torneos) {
    const parejas = new Map(torneo.parejas.map((p) => [p.id, p]));
    for (const partido of torneo.partidos) {
      if (partido.estado === "pendiente") continue;
      const pa = parejas.get(partido.pareja_a);
      const pb = parejas.get(partido.pareja_b);
      if (!pa || !pb) continue;
      const finalizado = partido.estado === "finalizado";
      const ganoA = finalizado ? partido.ganador === partido.pareja_a : null;
      const fecha = (partido.horario || "").slice(0, 10);
      registrar(pa.jugador1, pa.jugador2, fecha, torneo.nombre, ganoA, finalizado);
      registrar(pb.jugador1, pb.jugador2, fecha, torneo.nombre, ganoA === null ? null : !ganoA, finalizado);
    }
  }
  for (const d of data.desafios || []) {
    if (d.estado === "programado" || d.estado === "cancelado") continue;
    const finalizado = d.estado === "finalizado";
    const ganoA = finalizado ? d.ganador === d.parejaA : null;
    const a = d.jugadoresA?.length === 2 ? d.jugadoresA : d.parejaA.split("/").map((x) => x.trim());
    const b = d.jugadoresB?.length === 2 ? d.jugadoresB : d.parejaB.split("/").map((x) => x.trim());
    registrar(a[0], a[1], d.fecha, "Desafíos", ganoA, finalizado);
    registrar(b[0], b[1], d.fecha, "Desafíos", ganoA === null ? null : !ganoA, finalizado);
  }

  const lista = [...mapa.values()];
  for (const d of lista) {
    d.rendimiento = d.finalizados ? Math.round((d.ganados / d.finalizados) * 100) : 0;
    if (d.primera === "9999") d.primera = "";
    d.partidos.sort((a, b) => b.fecha.localeCompare(a.fecha));
  }
  return lista.sort((a, b) => b.veces - a.veces || b.ganados - a.ganados || a.nombres[0].localeCompare(b.nombres[0]));
}

export interface JugadorHistorico {
  jugador: Jugador | null;
  nombre: string;
  partidos: number;
  finalizados: number;
  ganados: number;
  perdidos: number;
  rendimiento: number;
  desafios: number;
  torneos: string[];
  mejorDupla: { nombre: string; veces: number; ganados: number } | null;
  duplaFrecuente: { nombre: string; veces: number } | null;
}

/** Análisis individual: cuántas veces jugó cada jugador, con quién rinde más y cuántos desafíos sumó. */
export function analisisJugadores(data: AppData): JugadorHistorico[] {
  const duplas = analisisDuplas(data);
  const mapa = new Map<string, JugadorHistorico>();
  const obtener = (nombre: string): JugadorHistorico => {
    const clave = normalizarTexto(nombre);
    let h = mapa.get(clave);
    if (!h) {
      const encontrado = buscarJugador(data.jugadores_catalogo, nombre) || null;
      h = {
        jugador: encontrado,
        nombre: encontrado ? nombreCompleto(encontrado) : nombre,
        partidos: 0,
        finalizados: 0,
        ganados: 0,
        perdidos: 0,
        rendimiento: 0,
        desafios: 0,
        torneos: [],
        mejorDupla: null,
        duplaFrecuente: null,
      };
      mapa.set(clave, h);
    }
    return h;
  };

  const contarPartido = (n1: string, gano: boolean | null, fuente: string, esDesafio: boolean) => {
    const h = obtener(n1);
    h.partidos += 1;
    if (gano !== null) {
      h.finalizados += 1;
      if (gano) h.ganados += 1; else h.perdidos += 1;
    }
    if (esDesafio) h.desafios += 1;
    if (fuente && fuente !== "Desafíos" && !h.torneos.includes(fuente)) h.torneos.push(fuente);
  };

  for (const torneo of data.torneos) {
    const parejas = new Map(torneo.parejas.map((p) => [p.id, p]));
    for (const partido of torneo.partidos) {
      if (partido.estado === "pendiente") continue;
      const pa = parejas.get(partido.pareja_a);
      const pb = parejas.get(partido.pareja_b);
      if (!pa || !pb) continue;
      const ganoA = partido.estado === "finalizado" ? partido.ganador === partido.pareja_a : null;
      [pa.jugador1, pa.jugador2].forEach((n) => contarPartido(n, ganoA, torneo.nombre, false));
      [pb.jugador1, pb.jugador2].forEach((n) => contarPartido(n, ganoA === null ? null : !ganoA, torneo.nombre, false));
    }
  }
  for (const d of data.desafios || []) {
    if (d.estado === "programado" || d.estado === "cancelado") continue;
    const ganoA = d.estado === "finalizado" ? d.ganador === d.parejaA : null;
    const a = d.jugadoresA?.length === 2 ? d.jugadoresA : d.parejaA.split("/").map((x) => x.trim());
    const b = d.jugadoresB?.length === 2 ? d.jugadoresB : d.parejaB.split("/").map((x) => x.trim());
    [...a, ...b].forEach((n, i) => contarPartido(n, i < 2 ? ganoA : ganoA === null ? null : !ganoA, "Desafíos", true));
  }

  // Mejor dupla y dupla más frecuente por jugador
  for (const dupla of duplas) {
    for (const [i, nombre] of dupla.nombres.entries()) {
      const h = mapa.get(normalizarTexto(nombre));
      if (!h) continue;
      const otro = dupla.nombres[1 - i];
      if (!h.duplaFrecuente || dupla.veces > h.duplaFrecuente.veces) h.duplaFrecuente = { nombre: otro, veces: dupla.veces };
      if (dupla.ganados > 0 && (!h.mejorDupla || dupla.ganados > h.mejorDupla.ganados)) h.mejorDupla = { nombre: otro, veces: dupla.veces, ganados: dupla.ganados };
    }
  }

  const lista = [...mapa.values()];
  for (const h of lista) h.rendimiento = h.finalizados ? Math.round((h.ganados / h.finalizados) * 100) : 0;
  return lista.sort((a, b) => b.partidos - a.partidos || b.ganados - a.ganados || a.nombre.localeCompare(b.nombre));
}
