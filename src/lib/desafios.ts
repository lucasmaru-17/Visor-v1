import type { AppData, Desafio, Jugador, Pareja, Torneo } from "./logic";
import { nombreCompleto, nombreMostrar, nombreTanteadorDeClave, normalizarTexto } from "./players";
import { nombresCanchas } from "./canchas";

export interface ParejaGlobal {
  id: string;
  nombre: string;
  jugadores: string[];
}

export function parejasGlobales(data: AppData): ParejaGlobal[] {
  const mapa = new Map<string, ParejaGlobal>();
  const torneos = [...data.torneos].sort((a, b) => Number(b.activo) - Number(a.activo));
  for (const torneo of torneos) {
    for (const p of torneo.parejas) {
      const clave = [p.jugador1, p.jugador2].map(normalizarTexto).sort().join("__");
      if (!clave || mapa.has(clave)) continue;
      mapa.set(clave, { id: p.id, nombre: p.nombre || `${p.jugador1} / ${p.jugador2}`, jugadores: [p.jugador1, p.jugador2] });
    }
  }
  return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** Canchas para elegir: el listado único del club (Reservas, Agenda y Pedidos usan el mismo). */
export function canchasDisponibles(data: AppData, _torneo?: Torneo): string[] {
  return nombresCanchas(data);
}

export function numeroCancha(cancha: string) {
  const n = Number(cancha.match(/\d+/)?.[0] || 1);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export interface ResultadoTanteador {
  estado: "enviado" | "simulado" | "error";
  mensaje: string;
  url: string;
}

function baseTanteador(url?: string) {
  const limpio = String(url || "http://localhost:8000").trim();
  if (!limpio) return "";
  const conProto = /^https?:\/\//i.test(limpio) ? limpio : `http://${limpio}`;
  return conProto.replace(/\/+$/, "");
}

export async function enviarAlTanteador(baseUrl: string, desafio: Pick<Desafio, "cancha" | "parejaA" | "parejaB" | "invertido"> & Partial<Pick<Desafio, "jugadoresA" | "jugadoresB">>, catalogo: Jugador[] = []): Promise<ResultadoTanteador> {
  const base = baseTanteador(baseUrl);
  if (!base) return { estado: "error", mensaje: "No hay URL del tanteador configurada.", url: "" };
  const court = numeroCancha(desafio.cancha);
  const url = `${base}/api/state`;
  // Solo nombre (o apodo si está activado), nunca nombre + apellido.
  const corto = (clave: string) => nombreTanteadorDeClave(catalogo, clave);
  const a = (desafio.jugadoresA?.length === 2 ? desafio.jugadoresA : desafio.parejaA.split("/").map((x) => x.trim())).map(corto);
  const b = (desafio.jugadoresB?.length === 2 ? desafio.jugadoresB : desafio.parejaB.split("/").map((x) => x.trim())).map(corto);
  const [lado1, lado2] = desafio.invertido ? [b, a] : [a, b];
  const payload = {
    court_id: court,
    "name-t1p1": lado1[0] || "",
    "name-t1p2": lado1[1] || "",
    "name-t2p1": lado2[0] || "",
    "name-t2p2": lado2[1] || "",
    t1: desafio.invertido ? desafio.parejaB : desafio.parejaA,
    t2: desafio.invertido ? desafio.parejaA : desafio.parejaB,
    invertir_tanteador: !!desafio.invertido,
  };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) return { estado: "error", mensaje: `El tanteador respondió HTTP ${response.status}. Se guardó en modo local.`, url };
    const lado = desafio.invertido ? " (lados invertidos)" : "";
    return { estado: "enviado", mensaje: `Tanteador actualizado en Cancha ${court}${lado}: ${payload.t1} vs ${payload.t2}.`, url };
  } catch {
    return { estado: "simulado", mensaje: `No se pudo contactar ${url} (Cancha ${court}). El desafío quedó guardado y listo para reenviar.`, url };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function nombreJugador(j: Jugador) {
  return nombreMostrar(j) || nombreCompleto(j) || j.nombre;
}

export function jugadoresDeDesafio(d: Desafio) {
  return [...(d.jugadoresA || []), ...(d.jugadoresB || [])].filter(Boolean);
}

export interface FrecuenciaJugador { nombre: string; participaciones: number; ganados: number; rendimiento: number; }
export interface BalancePareja { nombre: string; pj: number; pg: number; pp: number; rendimiento: number; }

export function estadisticasDesafios(desafios: Desafio[]) {
  const frecuencia = new Map<string, FrecuenciaJugador>();
  const parejas = new Map<string, BalancePareja>();
  for (const d of desafios.filter((x) => x.estado === "finalizado")) {
    const ganoA = d.ganador === d.parejaA;
    for (const nombre of jugadoresDeDesafio(d)) {
      const f = frecuencia.get(nombre) || { nombre, participaciones: 0, ganados: 0, rendimiento: 0 };
      f.participaciones += 1;
      const gano = d.jugadoresA.includes(nombre) ? ganoA : !ganoA;
      if (gano) f.ganados += 1;
      f.rendimiento = Math.round((f.ganados / f.participaciones) * 100);
      frecuencia.set(nombre, f);
    }
    for (const [nombre, gano] of [[d.parejaA, ganoA], [d.parejaB, !ganoA]] as const) {
      const p = parejas.get(nombre) || { nombre, pj: 0, pg: 0, pp: 0, rendimiento: 0 };
      p.pj += 1;
      if (gano) p.pg += 1; else p.pp += 1;
      p.rendimiento = Math.round((p.pg / p.pj) * 100);
      parejas.set(nombre, p);
    }
  }
  return {
    frecuencia: [...frecuencia.values()].sort((a, b) => b.participaciones - a.participaciones || b.rendimiento - a.rendimiento || a.nombre.localeCompare(b.nombre)),
    parejas: [...parejas.values()].sort((a, b) => b.pg - a.pg || b.rendimiento - a.rendimiento || a.nombre.localeCompare(b.nombre)),
  };
}

export function parejasDesdeJugadores(a: string[], b: string[]) {
  return { parejaA: a.join(" / "), parejaB: b.join(" / ") };
}

export function parejaAId(p: Pareja) { return p.id; }
