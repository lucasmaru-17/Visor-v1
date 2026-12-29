import type { AppData, CanjesConfig, Jugador, Recompensa } from "./logic";
import { uid } from "./logic";
import { buscarJugador, nombreCompleto } from "./players";

export const RECOMPENSAS_DEFAULT: Recompensa[] = [
  { id: "rew_turno", nombre: "Turno de cancha (1 hora)", descripcion: "Una hora de cancha gratis para reservar cuando quieras.", costo: 300, tipo: "turno", activo: true },
  { id: "rew_desc50", nombre: "Descuento 50% en un turno", descripcion: "Mitad de precio en el próximo turno.", costo: 150, tipo: "descuento", activo: true },
  { id: "rew_grip", nombre: "Grip de regalo", descripcion: "Un grip nuevo colocado en tu pala.", costo: 80, tipo: "producto", activo: true },
  { id: "rew_pelotas", nombre: "Tubo de pelotas", descripcion: "Un tubo de pelotas para tu partido.", costo: 200, tipo: "producto", activo: true },
];

export function getCanjesConfig(data: AppData): CanjesConfig {
  const cfg = data.canjes_config;
  return {
    puntosPorPartido: cfg?.puntosPorPartido ?? 10,
    puntosPorVictoria: cfg?.puntosPorVictoria ?? 25,
    catalogo: cfg?.catalogo?.length ? cfg.catalogo : RECOMPENSAS_DEFAULT,
    cargas: cfg?.cargas || [],
    canjes: cfg?.canjes || [],
  };
}

/** Puntos ganados en cancha: partidos finalizados de todos los torneos + desafíos. */
export function puntosPorJugar(data: AppData): Map<string, { jugados: number; ganados: number; puntos: number }> {
  const cfg = getCanjesConfig(data);
  const mapa = new Map<string, { jugados: number; ganados: number; puntos: number }>();
  const sumar = (nombre: string, gano: boolean) => {
    const jugador = buscarJugador(data.jugadores_catalogo, nombre);
    if (!jugador) return;
    const s = mapa.get(jugador.id) || { jugados: 0, ganados: 0, puntos: 0 };
    s.jugados += 1;
    s.puntos += cfg.puntosPorPartido;
    if (gano) { s.ganados += 1; s.puntos += cfg.puntosPorVictoria; }
    mapa.set(jugador.id, s);
  };
  for (const torneo of data.torneos) {
    const parejas = new Map(torneo.parejas.map((p) => [p.id, p]));
    for (const partido of torneo.partidos.filter((p) => p.estado === "finalizado")) {
      const pa = parejas.get(partido.pareja_a);
      const pb = parejas.get(partido.pareja_b);
      if (!pa || !pb) continue;
      const ganoA = partido.ganador === partido.pareja_a;
      [pa.jugador1, pa.jugador2].forEach((n) => sumar(n, ganoA));
      [pb.jugador1, pb.jugador2].forEach((n) => sumar(n, !ganoA));
    }
  }
  for (const d of (data.desafios || []).filter((x) => x.estado === "finalizado")) {
    const ganoA = d.ganador === d.parejaA;
    (d.jugadoresA || []).forEach((n) => sumar(n, ganoA));
    (d.jugadoresB || []).forEach((n) => sumar(n, !ganoA));
  }
  return mapa;
}

export interface BalanceJugador {
  jugador: Jugador;
  jugados: number;
  ganados: number;
  porPartidos: number;
  manuales: number;
  canjeado: number;
  disponible: number;
  operaciones: number;
}

export function balancesTodos(data: AppData): BalanceJugador[] {
  const cfg = getCanjesConfig(data);
  const porJugar = puntosPorJugar(data);
  return data.jugadores_catalogo
    .map((jugador) => {
      const pj = porJugar.get(jugador.id) || { jugados: 0, ganados: 0, puntos: 0 };
      const manuales = cfg.cargas.filter((c) => c.jugadorId === jugador.id).reduce((n, c) => n + c.puntos, 0);
      const canjeado = cfg.canjes.filter((c) => c.jugadorId === jugador.id && c.estado !== "cancelado").reduce((n, c) => n + c.costo, 0);
      return {
        jugador,
        jugados: pj.jugados,
        ganados: pj.ganados,
        porPartidos: pj.puntos,
        manuales,
        canjeado,
        disponible: Math.max(0, pj.puntos + manuales - canjeado),
        operaciones: cfg.cargas.filter((c) => c.jugadorId === jugador.id).length + cfg.canjes.filter((c) => c.jugadorId === jugador.id).length,
      };
    })
    .sort((a, b) => b.disponible - a.disponible || b.porPartidos - a.porPartidos || nombreCompleto(a.jugador).localeCompare(nombreCompleto(b.jugador)));
}

export interface OperacionHistorial {
  id: string;
  jugadorId: string;
  fecha: string;
  tipo: "carga" | "canje";
  detalle: string;
  puntos: number; // positivo = suma, negativo = resta
  estado?: string;
}

export function historialOperaciones(data: AppData, jugadorId?: string): OperacionHistorial[] {
  const cfg = getCanjesConfig(data);
  const ops: OperacionHistorial[] = [
    ...cfg.cargas.map((c) => ({ id: c.id, jugadorId: c.jugadorId, fecha: c.fecha, tipo: "carga" as const, detalle: c.motivo || "Carga de puntos", puntos: c.puntos })),
    ...cfg.canjes.map((c) => ({ id: c.id, jugadorId: c.jugadorId, fecha: c.fecha, tipo: "canje" as const, detalle: c.nombre, puntos: c.estado === "cancelado" ? 0 : -c.costo, estado: c.estado })),
  ];
  return (jugadorId ? ops.filter((o) => o.jugadorId === jugadorId) : ops).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/* ------------------------------ QR ------------------------------ */
export const QR_PREFIJO = "PADCLUB";

export function qrTexto(jugador: Pick<Jugador, "id">): string {
  return `${QR_PREFIJO}:${jugador.id}`;
}

/** Resuelve un código QR (escaneado o tipeado) al jugador correspondiente. */
export function resolverCodigoQR(data: AppData, codigo: string): Jugador | null {
  const limpio = codigo.trim().toUpperCase();
  if (!limpio) return null;
  const sinPrefijo = limpio.startsWith(`${QR_PREFIJO}:`) ? limpio.slice(QR_PREFIJO.length + 1) : limpio;
  return (
    data.jugadores_catalogo.find((j) => j.id.toUpperCase() === sinPrefijo) ||
    data.jugadores_catalogo.find((j) => (j.numeroSocio || "").padStart(4, "0") === sinPrefijo.padStart(4, "0")) ||
    null
  );
}

export function siguienteNumeroSocio(data: AppData): string {
  const usados = data.jugadores_catalogo.map((j) => Number(j.numeroSocio) || 0);
  return String((usados.length ? Math.max(...usados) : 0) + 1).padStart(4, "0");
}

export function nuevaRecompensa(parcial?: Partial<Recompensa>): Recompensa {
  return { id: uid("rew"), nombre: "", descripcion: "", costo: 100, tipo: "turno", activo: true, ...parcial };
}

/* ------------------------------ Canje desde el Portal ------------------------------ */
export interface EntradaCanje {
  jugadorId: string;
  recompensaId: string | null;
  nombre: string;
  costo: number;
  /** PIN de 4 dígitos del jugador (lo valida el servidor). */
  pin?: string;
}

/** URL de la página del jugador (la que abre con el QR): `?portal=1` o de un jugador `?portal=1&jugador=ID`. */
export function urlPortalJugador(base: string, jugadorId?: string) {
  const url = new URL(base || (typeof window !== "undefined" ? window.location.href : "http://localhost"));
  url.search = "";
  url.hash = "";
  url.searchParams.set("portal", "1");
  if (jugadorId) url.searchParams.set("jugador", jugadorId);
  return url.toString();
}

/**
 * Pide un canje desde la página pública del jugador (igual que un pedido del celular):
 *  1. `POST /api/canjes` (el servidor valida el saldo y lo deja pendiente sin pisar nada más);
 *  2. Si no hay servidor con ese endpoint: lo suma al estado local y avisa a las otras pestañas.
 * Devuelve `"servidor" | "este-equipo" | "rechazado"`.
 */
export async function enviarCanjeCompartido(entrada: EntradaCanje, base: AppData): Promise<"servidor" | "este-equipo" | "rechazado"> {
  let sinServidor = false;
  try {
    const r = await fetch("/api/canjes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(entrada),
    });
    if (r.ok) return "servidor";
    if (r.status !== 404 && r.status !== 405) return "rechazado"; // el servidor lo rechazó (saldo insuficiente, premio inválido)
    sinServidor = r.status === 404 || r.status === 405;
  } catch {
    sinServidor = true; // no hay servidor: se guarda en este equipo como los pedidos del celular
  }
  if (!sinServidor) return "rechazado";
  try {
    const { VISOR_STORAGE_KEY, VISOR_CHANNEL_NAME } = await import("./visor");
    const crudo = localStorage.getItem(VISOR_STORAGE_KEY);
    const actual: AppData = crudo ? JSON.parse(crudo) : base;
    const cfg = getCanjesConfig(actual);
    const nuevo = {
      ...actual,
      canjes_config: {
        ...cfg,
        canjes: [{
          id: uid("canje"), jugadorId: entrada.jugadorId, recompensaId: entrada.recompensaId,
          nombre: `${entrada.nombre} (pedido desde el Portal)`, costo: entrada.costo,
          fecha: new Date().toISOString(), estado: "pendiente" as const,
        }, ...cfg.canjes],
      },
    };
    localStorage.setItem(VISOR_STORAGE_KEY, JSON.stringify(nuevo));
    if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel(VISOR_CHANNEL_NAME);
      bc.postMessage({ tipo: "sync", payload: nuevo });
      bc.close();
    }
    return "este-equipo";
  } catch {
    return "rechazado";
  }
}
