import { normalizarDisenoCarnet } from "./carnet";
import { sincronizarCanchas } from "./canchas";
import { pedidosConfig } from "./pedidosConfig";
import {
  CATEGORIAS_JUGADOR,
  GENEROS_JUGADOR,
  type AppData,
  type CategoriaJugador,
  type GeneroJugador,
  type Jugador,
  type MovimientoCategoria,
  type PosicionJugador,
  type Torneo,
} from "./logic";

export const MIN_PARTIDOS_RANKING = 3;

export interface EstadisticaJugador {
  pj: number;
  pg: number;
  pp: number;
  setsFavor: number;
  setsContra: number;
  gamesFavor: number;
  gamesContra: number;
  puntos: number;
  puntosBase: number;
  puntosAjustes: number;
  cantidadAjustes: number;
  rendimiento: number;
  torneos: number;
}

export interface FilaRanking extends EstadisticaJugador {
  jugador: Jugador;
  posicion: number;
  elegible: boolean;
  estado: "ascenso" | "descenso" | "mantiene" | "sin-datos";
  destino?: CategoriaJugador;
  motivo: string;
}

export interface MovimientoSugerido {
  jugador: Jugador;
  genero: GeneroJugador;
  desde: CategoriaJugador;
  hasta: CategoriaJugador;
  tipo: "ascenso" | "descenso";
  motivo: string;
  fila: FilaRanking;
}

export function normalizarTexto(v = "") {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

export function normalizarCategoria(v?: string): CategoriaJugador {
  const t = normalizarTexto(v || "");
  const n = t.match(/[1-8]/)?.[0];
  const mapa: Record<string, CategoriaJugador> = { "1": "1ra", "2": "2da", "3": "3ra", "4": "4ta", "5": "5ta", "6": "6ta", "7": "7ma", "8": "8va" };
  return n ? mapa[n] : "8va";
}

export function normalizarGenero(v?: string): GeneroJugador {
  const t = normalizarTexto(v || "");
  return t === "m" || t.startsWith("caballero") || t.startsWith("masculino") || t.startsWith("hombre") ? "Caballero" : "Dama";
}

/** «Caballero» → «Caballeros», «Dama» → «Damas» (para títulos y botones). */
export function etiquetaGenero(g: GeneroJugador | string) {
  return normalizarGenero(g) === "Caballero" ? "Caballeros" : "Damas";
}

export function normalizarPosicion(v?: string): PosicionJugador {
  const t = normalizarTexto(v || "");
  if (t.includes("amb")) return "Ambos";
  if (t.includes("reves") || t.includes("izquierda") || t.includes("izquierdo")) return "Revés";
  return "Drive";
}

export function nombreCompleto(j: Pick<Jugador, "nombre" | "apellido">) {
  return `${j.nombre || ""} ${j.apellido || ""}`.trim();
}

export function nombreVisible(j: Jugador) {
  return j.apodo?.trim() ? `${nombreCompleto(j)} · “${j.apodo.trim()}”` : nombreCompleto(j);
}

/** Nombre que se muestra en todo el sistema: el apodo si está activado, si no nombre y apellido. */
export function nombreMostrar(j: Pick<Jugador, "nombre" | "apellido" | "apodo" | "usarApodo">) {
  const apodo = (j.apodo || "").trim();
  if (j.usarApodo && apodo) return apodo;
  return nombreCompleto(j) || j.nombre || "";
}

/** Nombre corto para el tanteador: solo el nombre, o el apodo si está activado. */
export function nombreTanteadorJugador(j: Pick<Jugador, "nombre" | "apodo" | "usarApodo">) {
  const apodo = (j.apodo || "").trim();
  if (j.usarApodo && apodo) return apodo;
  return (j.nombre || "").trim();
}

/** Resuelve una clave de pareja (nombre, nombre completo o apodo) al nombre a mostrar. */
export function nombreDeClave(catalogo: Jugador[], clave: string) {
  const j = buscarJugador(catalogo, clave);
  return j ? nombreMostrar(j) : clave;
}

/** Resuelve una clave de pareja al nombre corto del tanteador (si no existe, usa la primera palabra). */
export function nombreTanteadorDeClave(catalogo: Jugador[], clave: string) {
  const j = buscarJugador(catalogo, clave);
  if (j) return nombreTanteadorJugador(j);
  return String(clave || "").trim().split(/\s+/)[0] || "";
}

export function fotoDeClave(catalogo: Jugador[], clave: string) {
  return buscarJugador(catalogo, clave)?.foto || null;
}

/** Recalcula el nombre visible de cada pareja según el catálogo (respeta el apodo activado). */
export function actualizarNombresParejas(data: AppData): AppData {
  const catalogo = data.jugadores_catalogo;
  return {
    ...data,
    torneos: data.torneos.map((t) => ({
      ...t,
      parejas: t.parejas.map((p) => ({
        ...p,
        nombre: `${nombreDeClave(catalogo, p.jugador1)} / ${nombreDeClave(catalogo, p.jugador2)}`,
      })),
    })),
  };
}

export function categoriaAscenso(c: CategoriaJugador): CategoriaJugador | null {
  const i = CATEGORIAS_JUGADOR.indexOf(c);
  return i < CATEGORIAS_JUGADOR.length - 1 ? CATEGORIAS_JUGADOR[i + 1] : null;
}

export function categoriaDescenso(c: CategoriaJugador): CategoriaJugador | null {
  const i = CATEGORIAS_JUGADOR.indexOf(c);
  return i > 0 ? CATEGORIAS_JUGADOR[i - 1] : null;
}

export function normalizarJugador(j: Jugador): Jugador {
  return {
    ...j,
    nombre: (j.nombre || "").trim(),
    apellido: (j.apellido || "").trim(),
    apodo: (j.apodo || "").trim(),
    usarApodo: !!j.usarApodo && !!(j.apodo || "").trim(),
    telefono: (j.telefono || "").trim(),
    notas: j.notas || "",
    categoria: normalizarCategoria(j.categoria),
    genero: normalizarGenero(j.genero),
    posicion: normalizarPosicion(j.posicion || j.lado_preferido),
    historialCategorias: j.historialCategorias || [],
    pin: /^\d{4}$/.test(String(j.pin || "")) ? String(j.pin) : "1234",
  };
}

export function normalizarDatos(data: AppData): AppData {
  // Número de socio correlativo para el carnet (0001, 0002, …)
  let siguienteSocio = Math.max(0, ...data.jugadores_catalogo.map((j) => Number(j.numeroSocio) || 0));
  const catalogo = data.jugadores_catalogo.map(normalizarJugador).map((j) => {
    if (!j.numeroSocio) {
      siguienteSocio += 1;
      return { ...j, numeroSocio: String(siguienteSocio).padStart(4, "0") };
    }
    return j;
  });
  const porId = new Map(catalogo.map((j) => [j.id, j]));
  const torneoActivo = data.torneos.find((t) => t.activo) || data.torneos[0];
  const visorBase = data.visor_config;
  const tanteadorGlobal =
    data.club?.tanteador_url ??
    torneoActivo?.configuracion?.tanteador_url ??
    data.torneos.find((t) => t.configuracion?.tanteador_url)?.configuracion.tanteador_url ??
    "http://localhost:8000";
  return sincronizarCanchas(actualizarNombresParejas({
    ...data,
    reservas: data.reservas || [],
    turnos_fijos: data.turnos_fijos || [],
    clases: data.clases || [],
    clase_alumnos: data.clase_alumnos || [],
    clase_pagos: data.clase_pagos || [],
    profesores: data.profesores || [],
    caja: data.caja || [],
    cierres_caja: data.cierres_caja || [],
    stock: data.stock || [],
    stock_movimientos: data.stock_movimientos || [],
    cuotas: data.cuotas || [],
    cuotas_config: data.cuotas_config || { monto: 15000, diaVencimiento: 10 },
    inscripciones: data.inscripciones || [],
    americanos: data.americanos || [],
    escalera: data.escalera || { orden: [], maxSalto: 2, retos: [] },
    sorteos: data.sorteos || [],
    sorteo_en_vivo: data.sorteo_en_vivo || null,
    escalera_parejas: data.escalera_parejas || { orden: [], maxSalto: 2, retos: [] },
    logros: data.logros || [],
    jugadas_pizarron: data.jugadas_pizarron || [],
    cierres_torneo: data.cierres_torneo || [],
    pedidos: data.pedidos || [],
    pedidos_config: pedidosConfig(data),
    club: {
      nombre: data.club?.nombre || "Mi Club de Pádel",
      ciudad: data.club?.ciudad || "Maipu Padel",
      logo: data.club?.logo ?? null,
      titulo: data.club?.titulo ?? "VISOR",
      subtitulo: data.club?.subtitulo ?? "Torneos de Pádel",
      tanteador_url: tanteadorGlobal,
      carnet_design: normalizarDisenoCarnet(data.club?.carnet_design),
      zoom: Math.min(200, Math.max(60, Number(data.club?.zoom) || 100)),
    },
    jugadores_catalogo: catalogo,
    torneos: data.torneos.map((t) => ({
      ...t,
      configuracion: {
        ...t.configuracion,
        tanteador_url: tanteadorGlobal,
      },
      jugadores: t.jugadores.map((j) => porId.get(j.id) || normalizarJugador(j)),
    })),
    ajustes_ranking: data.ajustes_ranking || [],
    desafios: data.desafios || [],
    grupos: data.grupos || [],
    productos: data.productos || [
      { id: "prod_grip", nombre: "Grip (unidad)", precio: 2000 },
      { id: "prod_pelotas", nombre: "Tubo de pelotas", precio: 5000 },
      { id: "prod_pala", nombre: "Alquiler de pala", precio: 3000 },
      { id: "prod_cancha", nombre: "Hora de cancha (extra)", precio: 10000 },
    ],
    movimientos_grupos: data.movimientos_grupos || [],
    carnet_plantillas: data.carnet_plantillas || [],
    canjes_config: {
      puntosPorPartido: data.canjes_config?.puntosPorPartido ?? 10,
      puntosPorVictoria: data.canjes_config?.puntosPorVictoria ?? 25,
      catalogo: data.canjes_config?.catalogo?.length
        ? data.canjes_config.catalogo
        : [
            { id: "rew_turno", nombre: "Turno de cancha (1 hora)", descripcion: "Una hora de cancha gratis para reservar cuando quieras.", costo: 300, tipo: "turno", activo: true },
            { id: "rew_desc50", nombre: "Descuento 50% en un turno", descripcion: "Mitad de precio en el próximo turno.", costo: 150, tipo: "descuento", activo: true },
            { id: "rew_grip", nombre: "Grip de regalo", descripcion: "Un grip nuevo colocado en tu pala.", costo: 80, tipo: "producto", activo: true },
            { id: "rew_pelotas", nombre: "Tubo de pelotas", descripcion: "Un tubo de pelotas para tu partido.", costo: 200, tipo: "producto", activo: true },
          ],
      cargas: data.canjes_config?.cargas || [],
      canjes: data.canjes_config?.canjes || [],
    },
    visor_config: {
      alcance: visorBase?.alcance || "activo",
      torneosSeleccionados: visorBase?.torneosSeleccionados || (torneoActivo ? [torneoActivo.id] : []),
      diapositivas: visorBase?.diapositivas || ["portada", "desafios", "tabla", "resultados", "proximos", "parejas"],
      categoriasRanking: visorBase?.categoriasRanking || ["3ra", "4ta"],
      generosRanking: visorBase?.generosRanking?.length ? visorBase.generosRanking : ["Caballero", "Dama"],
      segundos: visorBase?.segundos || torneoActivo?.configuracion?.segundos_diapositiva || 6,
      mostrarFotos: visorBase?.mostrarFotos ?? torneoActivo?.configuracion?.mostrar_fotos ?? true,
      mostrarSponsors: visorBase?.mostrarSponsors ?? true,
      mostrarReloj: visorBase?.mostrarReloj ?? true,
      rotacionAutomatica: visorBase?.rotacionAutomatica ?? true,
      mostrarEnVivo: visorBase?.mostrarEnVivo ?? true,
      fondos: visorBase?.fondos || {},
      animacion: visorBase?.animacion || "fundido",
      animacionPelea: visorBase?.animacionPelea || "clasica",
      cartelera: visorBase?.cartelera || [],
      videos: visorBase?.videos || [],
    },
  }));
}

function clavesJugador(j: Jugador) {
  return [nombreCompleto(j), j.nombre, j.apodo || ""].map(normalizarTexto).filter(Boolean);
}

export function buscarJugador(catalogo: Jugador[], nombre: string) {
  const clave = normalizarTexto(nombre);
  return catalogo.find((j) => clavesJugador(j).includes(clave));
}

function vacia(): EstadisticaJugador & { torneosSet: Set<string> } {
  return { pj: 0, pg: 0, pp: 0, setsFavor: 0, setsContra: 0, gamesFavor: 0, gamesContra: 0, puntos: 0, puntosBase: 0, puntosAjustes: 0, cantidadAjustes: 0, rendimiento: 0, torneos: 0, torneosSet: new Set<string>() };
}

/** Estadísticas individuales calculadas desde todos los partidos finalizados de todos los torneos. */
export function estadisticasJugadores(data: AppData) {
  const mapa = new Map<string, ReturnType<typeof vacia>>();
  data.jugadores_catalogo.forEach((j) => mapa.set(j.id, vacia()));

  const sumar = (torneo: Torneo, nombre: string, gano: boolean, sf: number, sc: number, gf: number, gc: number) => {
    const jugador = buscarJugador(data.jugadores_catalogo, nombre);
    if (!jugador) return;
    const s = mapa.get(jugador.id) || vacia();
    s.pj += 1;
    if (gano) s.pg += 1; else s.pp += 1;
    s.setsFavor += sf; s.setsContra += sc;
    s.gamesFavor += gf; s.gamesContra += gc;
    s.torneosSet.add(torneo.id);
    mapa.set(jugador.id, s);
  };

  for (const torneo of data.torneos) {
    for (const partido of torneo.partidos.filter((p) => p.estado === "finalizado")) {
      const pa = torneo.parejas.find((p) => p.id === partido.pareja_a);
      const pb = torneo.parejas.find((p) => p.id === partido.pareja_b);
      if (!pa || !pb) continue;
      const setsA = partido.sets.filter((s) => s.games_a > s.games_b).length;
      const setsB = partido.sets.filter((s) => s.games_b > s.games_a).length;
      const gamesA = partido.sets.reduce((n, s) => n + s.games_a, 0);
      const gamesB = partido.sets.reduce((n, s) => n + s.games_b, 0);
      const ganoA = partido.ganador === partido.pareja_a;
      [pa.jugador1, pa.jugador2].forEach((n) => sumar(torneo, n, ganoA, setsA, setsB, gamesA, gamesB));
      [pb.jugador1, pb.jugador2].forEach((n) => sumar(torneo, n, !ganoA, setsB, setsA, gamesB, gamesA));
    }
  }

  const ajustesPorJugador = new Map<string, { puntos: number; cantidad: number }>();
  (data.ajustes_ranking || []).forEach((a) => {
    const actual = ajustesPorJugador.get(a.jugadorId) || { puntos: 0, cantidad: 0 };
    actual.puntos += a.puntos || 0;
    actual.cantidad += 1;
    ajustesPorJugador.set(a.jugadorId, actual);
  });

  const resultado = new Map<string, EstadisticaJugador>();
  mapa.forEach((s, id) => {
    const puntosBase = Math.max(0, Math.round(s.pg * 100 + s.pj * 10 + (s.setsFavor - s.setsContra) * 25 + (s.gamesFavor - s.gamesContra) * 2));
    const ajuste = ajustesPorJugador.get(id) || { puntos: 0, cantidad: 0 };
    const puntos = Math.max(0, puntosBase + ajuste.puntos);
    resultado.set(id, { ...s, puntos, puntosBase, puntosAjustes: ajuste.puntos, cantidadAjustes: ajuste.cantidad, rendimiento: s.pj ? Math.round((s.pg / s.pj) * 100) : 0, torneos: s.torneosSet.size });
  });
  return resultado;
}

/**
 * Ranking de una categoría. Caballeros y damas compiten por separado: cada rama tiene su propia tabla
 * y sus propios ascensos y descensos. Sin `genero` se mezclan (solo para datos viejos o usos puntuales).
 */
export function rankingCategoria(data: AppData, categoria: CategoriaJugador, genero?: GeneroJugador): FilaRanking[] {
  const stats = estadisticasJugadores(data);
  const base = data.jugadores_catalogo
    .filter((j) => normalizarCategoria(j.categoria) === categoria && (!genero || normalizarGenero(j.genero) === genero))
    .map((j) => ({ jugador: normalizarJugador(j), ...(stats.get(j.id) || { pj: 0, pg: 0, pp: 0, setsFavor: 0, setsContra: 0, gamesFavor: 0, gamesContra: 0, puntos: 0, puntosBase: 0, puntosAjustes: 0, cantidadAjustes: 0, rendimiento: 0, torneos: 0 }) }))
    .sort((a, b) => b.puntos - a.puntos || b.rendimiento - a.rendimiento || (b.gamesFavor - b.gamesContra) - (a.gamesFavor - a.gamesContra) || nombreCompleto(a.jugador).localeCompare(nombreCompleto(b.jugador)));

  const elegibles = base.filter((f) => f.pj >= MIN_PARTIDOS_RANKING);
  const cupos = elegibles.length >= 8 ? 2 : elegibles.length >= 4 ? 1 : 0;
  const promedio = elegibles.length ? elegibles.reduce((n, f) => n + f.puntos, 0) / elegibles.length : 0;
  const rankElegible = new Map(elegibles.map((f, i) => [f.jugador.id, i + 1]));

  return base.map((f, i) => {
    const rank = rankElegible.get(f.jugador.id);
    const elegible = !!rank;
    let estado: FilaRanking["estado"] = elegible ? "mantiene" : "sin-datos";
    let destino: CategoriaJugador | undefined;
    let motivo = elegible ? "Mantiene la categoría: no está en zona de ascenso ni de descenso." : `Sin datos suficientes: necesita ${MIN_PARTIDOS_RANKING} partidos finalizados.`;

    if (elegible && cupos && rank! <= cupos) {
      const sube = f.rendimiento >= 55 || f.puntos >= promedio * 1.15;
      const destinoAsc = categoriaAscenso(categoria);
      if (sube && destinoAsc) {
        estado = "ascenso"; destino = destinoAsc;
        motivo = `Ascenso sugerido: ${rank}° entre elegibles, ${f.rendimiento}% de victorias y ${f.puntos} pts.`;
      } else if (!destinoAsc) motivo = "Está en 1ra, la categoría máxima: no puede ascender más.";
      else motivo = "Está arriba en el ranking, pero todavía no alcanza el rendimiento mínimo de ascenso (55%).";
    }
    if (elegible && cupos && rank! > elegibles.length - cupos) {
      const baja = f.rendimiento <= 45 || f.puntos <= promedio * 0.85;
      const destinoDesc = categoriaDescenso(categoria);
      if (baja && destinoDesc) {
        estado = "descenso"; destino = destinoDesc;
        motivo = `Descenso sugerido: ${rank}° entre elegibles, ${f.rendimiento}% de victorias y ${f.puntos} pts.`;
      } else if (!destinoDesc) motivo = "Está en 8va, la categoría inicial: no puede descender más.";
      else motivo = "Está abajo en el ranking, pero su rendimiento todavía no cae al mínimo de descenso (45%).";
    }
    return { ...f, posicion: i + 1, elegible, estado, destino, motivo };
  });
}

export function movimientosSugeridos(data: AppData): MovimientoSugerido[] {
  return GENEROS_JUGADOR.flatMap((genero) =>
    CATEGORIAS_JUGADOR.flatMap((categoria) =>
      rankingCategoria(data, categoria, genero)
        .filter((f) => (f.estado === "ascenso" || f.estado === "descenso") && f.destino)
        .map((f) => ({ jugador: f.jugador, genero, desde: categoria, hasta: f.destino!, tipo: f.estado as "ascenso" | "descenso", motivo: f.motivo, fila: f }))
    )
  );
}

export function aplicarMovimientos(data: AppData, movimientos: MovimientoSugerido[], motivoManual?: string): AppData {
  const cambios = new Map(movimientos.map((m) => [m.jugador.id, m]));
  const fecha = new Date().toISOString();
  const mover = (j: Jugador): Jugador => {
    const m = cambios.get(j.id);
    if (!m) return j;
    const movimiento: MovimientoCategoria = { fecha, desde: m.desde, hasta: m.hasta, motivo: motivoManual || m.motivo };
    return { ...j, categoria: m.hasta, historialCategorias: [...(j.historialCategorias || []), movimiento] };
  };
  return {
    ...data,
    jugadores_catalogo: data.jugadores_catalogo.map(mover),
    torneos: data.torneos.map((t) => ({ ...t, jugadores: t.jugadores.map(mover) })),
  };
}
