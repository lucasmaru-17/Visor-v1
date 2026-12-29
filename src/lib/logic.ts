import type {
  Americano, AnimacionVisor, Cancha, Cartel, CierreCaja, CierreTorneo, CircuitoConfig, Clase,
  ClaseAlumno, ConfigInscripcion, CuotaSocio, CuotasConfig, EscaleraConfig, InscripcionTorneo,
  JugadaPizarron, LogroJugador, MovimientoCaja, MovimientoStock, PagoClase, PedidosConfig, Pedido,
  Profesor, Reserva, Sorteo, SorteoEnVivo, StockItem, TurnoFijo, VideoVisor,
} from "./tipos";

export type Formato = "liga" | "zonas" | "eliminatoria" | "zonas_eliminatoria" | "interclub" | "americano";
export type SistemaPuntos = "3_0" | "3_1" | "2_1" | "1_set" | "2set_3";
export type EstadoPartido = "pendiente" | "en_juego" | "finalizado";

export type CategoriaJugador = "8va" | "7ma" | "6ta" | "5ta" | "4ta" | "3ra" | "2da" | "1ra";
export type GeneroJugador = "Dama" | "Caballero";
export type PosicionJugador = "Drive" | "Revés" | "Ambos";

export interface MovimientoCategoria {
  fecha: string;
  desde: CategoriaJugador;
  hasta: CategoriaJugador;
  motivo: string;
}

export interface Jugador {
  id: string;
  nombre: string;
  apellido?: string;
  apodo?: string;
  /** Si está activo, el apodo reemplaza a nombre y apellido en todo el sistema. */
  usarApodo?: boolean;
  foto?: string | null;
  /** Número de socio que se imprime en el carnet y codifica el QR. */
  numeroSocio?: string;
  carnetNotas?: string;
  categoria?: CategoriaJugador | string;
  genero?: GeneroJugador | string;
  posicion?: PosicionJugador | string; // Drive / Revés / Ambos
  lado_preferido?: string;
  telefono?: string;
  notas?: string;
  historialCategorias?: MovimientoCategoria[];
  color?: string;
  /** PIN de 4 dígitos para entrar a su página en el Portal del jugador (por defecto 1234). */
  pin?: string;
}

export const CATEGORIAS_JUGADOR: CategoriaJugador[] = ["8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra"];
export const GENEROS_JUGADOR: GeneroJugador[] = ["Dama", "Caballero"];
export const POSICIONES_JUGADOR: PosicionJugador[] = ["Drive", "Revés", "Ambos"];

export interface HorarioPareja { dia: string; horas: string[]; }

export interface Pareja {
  id: string;
  jugador1: string;
  jugador2: string;
  nombre: string;
  horarios?: HorarioPareja[];
  // stats calculadas
  puntos: number; pj: number; pg: number; pp: number;
  sets_favor: number; sets_contra: number; games_favor: number; games_contra: number;
  racha?: number;
}

export interface SetScore { set: number; games_a: number; games_b: number; }

export interface Partido {
  id: string;
  pareja_a: string; // id pareja o label
  pareja_b: string;
  pareja_a_label?: string;
  pareja_b_label?: string;
  horario: string; // ISO datetime-local
  cancha: string;
  mejor_de: number;
  sets: SetScore[];
  ganador: string | null;
  estado: EstadoPartido;
  fase?: string; // zona / eliminatoria / liga
  zona?: string;
  ronda?: string;
  cruce_id?: string;
  nota?: string;
  invertir_tanteador?: boolean;
  tanteador_estado?: EstadoTanteador;
  tanteador_mensaje?: string;
  /** Check-in QR: nombre/clave del jugador → hora ISO en que llegó. */
  checkin?: Record<string, string>;
  /** Equipo que no se presentó ("a" o "b"): el partido se da por ausencia. */
  ausencia?: "a" | "b" | null;
}

export interface Zona { id: string; nombre: string; parejas: string[]; cupo?: number; clasifican?: number; }

export interface Cruce {
  id: string; ronda: number; orden: number; ronda_nombre: string;
  pareja_a: string | null; pareja_b: string | null;
  ganador: string | null; perdedor?: string | null; bye: boolean; partido_id: string | null;
  origen_a: string; origen_b: string; tercer_puesto?: boolean;
}

export interface CanchaAgenda { nombre: string; duracion: number; }
export interface DiaAgenda { fecha: string; inicio: string; fin: string; }
export interface EventoAgenda { id: string; titulo: string; fecha: string; hora: string; cancha: string; notas?: string; }
export interface AgendaConfig {
  canchas: CanchaAgenda[];
  dias: DiaAgenda[];
  eventos: EventoAgenda[];
  bloqueos: string[];
  notas: Record<string, string>;
  paso: number;
}

export interface Configuracion {
  sistema_puntos: SistemaPuntos;
  mostrar_fotos: boolean;
  mostrar_fotos_encuentro: boolean;
  modo_visor: "rotacion" | "fijo_tabla" | "fijo_resultados";
  segundos_diapositiva: number;
  colores: { primario: string; secundario: string };
  sponsors: string[];
  byes_modo: string;
  tercer_puesto: boolean;
  tanteador_url: string;
  mejor_de?: 1 | 3;
  /** Americano: cantidad de rondas y canchas en paralelo. */
  americano_rondas?: number;
  americano_canchas?: number;
}

export interface Torneo {
  id: string;
  nombre: string;
  activo: boolean;
  formato: Formato;
  zonas: Zona[];
  bracket: { cruces: Cruce[]; tamano: number } | null;
  configuracion: Configuracion;
  logo: string | null;
  jugadores: Jugador[];
  parejas: Pareja[];
  partidos: Partido[];
  fotos_encuentro: string[];
  amistosos?: any[];
  agenda?: AgendaConfig;
  /** Configuración del formulario público de inscripción (enlace para parejas). */
  inscripcion?: ConfigInscripcion;
}

export interface ClubConfig {
  nombre: string;
  logo: string | null;
  ciudad: string;
  titulo?: string;
  subtitulo?: string;
  tanteador_url?: string;
  carnet_design?: CarnetDesign;
  /** Zoom de la interfaz en % (60–200). Se aplica al gestor y al Visor TV. */
  zoom?: number;
}

/* ------------------------------ CANJES ------------------------------ */
export type TipoRecompensa = "turno" | "descuento" | "producto" | "otro";

export interface Recompensa {
  id: string;
  nombre: string;
  descripcion: string;
  costo: number;
  tipo: TipoRecompensa;
  activo: boolean;
  /** Ítem de stock que se descuenta automáticamente al entregar el canje. */
  stockId?: string | null;
}

export interface CargaPuntos {
  id: string;
  jugadorId: string;
  puntos: number;
  motivo: string;
  fecha: string;
}

export type EstadoCanje = "pendiente" | "entregado" | "cancelado";

export interface CanjeRegistro {
  id: string;
  jugadorId: string;
  recompensaId: string | null;
  nombre: string;
  costo: number;
  fecha: string;
  estado: EstadoCanje;
}

export interface CanjesConfig {
  puntosPorPartido: number;
  puntosPorVictoria: number;
  catalogo: Recompensa[];
  cargas: CargaPuntos[];
  canjes: CanjeRegistro[];
}

/* ------------------------------ CARNET ------------------------------ */
export type CampoCarnet =
  | "texto" | "nombre" | "nombreCompleto" | "apodo" | "categoria" | "posicion" | "genero"
  | "numeroSocio" | "club" | "titulo" | "subtitulo" | "validez" | "nota" | "reglamento" | "pie";

export type TipoElementoCarnet = "texto" | "etiqueta" | "foto" | "qr" | "logo" | "barra";

export interface ElementoCarnet {
  id: string;
  tipo: TipoElementoCarnet;
  campo?: CampoCarnet;
  texto?: string;
  /** Posición y tamaño en porcentaje de la tarjeta (0–100). */
  x: number; y: number; w: number; h: number;
  /** Tamaño de letra en % de la altura de la tarjeta. */
  tamano?: number;
  color?: string;
  fondo?: string;
  negrita?: boolean;
  cursiva?: boolean;
  alineacion?: "left" | "center" | "right";
  mayusculas?: boolean;
  radio?: number;
  visible?: boolean;
}

export interface CaraCarnet {
  elementos: ElementoCarnet[];
}

export interface CarnetDesign {
  colorPrimario: string;
  colorSecundario: string;
  imagenFondo: string | null;
  mostrarLogo: boolean;
  mostrarQR: boolean;
  mostrarFoto: boolean;
  mostrarCategoria: boolean;
  mostrarNumero: boolean;
  validez: string;
  reglamento: string;
  pieReverso: string;
  /** Nombre de la plantilla activa. */
  plantilla?: string;
  /** Caras editables: frente y reverso. */
  caras?: { frente: CaraCarnet; reverso: CaraCarnet };
}

export interface CarnetPlantilla {
  id: string;
  nombre: string;
  creada: string;
  design: CarnetDesign;
}

export type VisorSlideTipo =
  | "portada"
  | "tabla"
  | "resultados"
  | "proximos"
  | "parejas"
  | "zonas"
  | "bracket"
  | "desafios"
  | "ranking"
  | "envivo"
  | "cartelera"
  | "videos"
  | "sorteo";

export interface FondoDiapositiva {
  imagen?: string | null;
  color?: string;
  oscurecer?: number;
}

export interface VisorConfig {
  alcance: "activo" | "seleccionados" | "todos";
  torneosSeleccionados: string[];
  diapositivas: VisorSlideTipo[];
  categoriasRanking: CategoriaJugador[];
  /** Ramas del ranking que rotan en la TV: caballeros, damas o ambas (cada una con su propia tabla). */
  generosRanking?: GeneroJugador[];
  segundos: number;
  mostrarFotos: boolean;
  mostrarSponsors: boolean;
  mostrarReloj: boolean;
  rotacionAutomatica: boolean;
  /** Muestra los partidos en juego con la pantalla de pelea y el tanteador en vivo. */
  mostrarEnVivo?: boolean;
  /** Fondo personalizado por tipo de diapositiva. */
  fondos?: Partial<Record<VisorSlideTipo, FondoDiapositiva>>;
  /** Animación de transición entre diapositivas (10 opciones). */
  animacion?: AnimacionVisor;
  /** Animación/estilo de la pantalla de pelea del partido en vivo (10 opciones). */
  animacionPelea?: string;
  /** Cartelera: promos, avisos y sponsors (logo o video). */
  cartelera?: Cartel[];
  /** Videos del club: clips y grabaciones de la cancha que rotan como diapositiva. */
  videos?: VideoVisor[];
}

export interface AjusteRanking {
  id: string;
  jugadorId: string;
  puntos: number;
  motivo: string;
  fecha: string;
}

export type EstadoDesafio = "programado" | "en_juego" | "finalizado" | "cancelado";
export type EstadoTanteador = "sin-enviar" | "enviado" | "simulado" | "error";

export interface Desafio {
  id: string;
  fecha: string;
  hora: string;
  cancha: string;
  nivel: string;
  modo: "parejas" | "individuales";
  parejaA: string;
  parejaB: string;
  jugadoresA: string[];
  jugadoresB: string[];
  estado: EstadoDesafio;
  sets: SetScore[];
  ganador: string | null;
  mostrarTV: boolean;
  invertido: boolean;
  tanteadorEstado: EstadoTanteador;
  tanteadorMensaje: string;
  ultimoEnvio: string | null;
  notas?: string;
  /** Los desafíos archivados quedan ocultos y fuera del Visor TV. */
  archivado?: boolean;
}

export interface Producto {
  id: string;
  nombre: string;
  precio: number;
}

export interface GrupoPadel {
  id: string;
  nombre: string;
  miembros: string[];
  creado: string;
}

export interface PagoGrupo {
  id: string;
  fecha: string;
  monto: number;
  metodo: string;
  nota?: string;
}

export type EstadoMovimientoGrupo = "pendiente" | "parcial" | "pagado";

export interface MovimientoGrupo {
  id: string;
  grupoId: string;
  jugadorId: string;
  fecha: string;
  concepto: string;
  productoId?: string | null;
  cantidad: number;
  precioUnitario: number;
  total: number;
  estado: EstadoMovimientoGrupo;
  pagos: PagoGrupo[];
  notas?: string;
}

export interface AppData {
  torneos: Torneo[];
  clubes: string[];
  jugadores_catalogo: Jugador[];
  club: ClubConfig;
  estadisticas: Record<string, { partidos_jugados: number; partidos_ganados: number; partidos_perdidos: number; sets_favor: number; sets_contra: number; games_favor: number; games_contra: number; racha_actual: number; mejor_racha: number; torneos_participados: string[] }>;
  ajustes_ranking?: AjusteRanking[];
  desafios?: Desafio[];
  grupos?: GrupoPadel[];
  productos?: Producto[];
  movimientos_grupos?: MovimientoGrupo[];
  visor_config?: VisorConfig;
  canjes_config?: CanjesConfig;
  /** Plantillas de carnet guardadas por el club. */
  carnet_plantillas?: CarnetPlantilla[];
  /* ---- Reservas, clases y reemplazos ---- */
  reservas?: Reserva[];
  turnos_fijos?: TurnoFijo[];
  clases?: Clase[];
  clase_alumnos?: ClaseAlumno[];
  clase_pagos?: PagoClase[];
  profesores?: Profesor[];
  /* ---- Caja, stock y cuotas ---- */
  caja?: MovimientoCaja[];
  cierres_caja?: CierreCaja[];
  stock?: StockItem[];
  stock_movimientos?: MovimientoStock[];
  cuotas?: CuotaSocio[];
  cuotas_config?: CuotasConfig;
  /* ---- Torneos y competencia ---- */
  inscripciones?: InscripcionTorneo[];
  americanos?: Americano[];
  circuito?: CircuitoConfig;
  escalera?: EscaleraConfig;
  /** Escalera de parejas: mismo formato que la individual pero con parejas en vez de jugadores. */
  escalera_parejas?: EscaleraConfig;
  cierres_torneo?: CierreTorneo[];
  /** Copas, medallas y menciones otorgadas por los administradores (se ven en el Portal del jugador). */
  logros?: LogroJugador[];
  /** Jugadas guardadas del pizarrón táctico del Portal del jugador. */
  jugadas_pizarron?: JugadaPizarron[];
  /** Sorteos del club (ruleta con animaciones, también en el Visor TV). */
  sorteos?: Sorteo[];
  /** Sorteo corriéndose en vivo ahora mismo (lo replica el Visor TV). */
  sorteo_en_vivo?: SorteoEnVivo | null;
  /* ---- Pedidos de cancha (cantina / kiosco) ---- */
  pedidos?: Pedido[];
  pedidos_config?: PedidosConfig;
  /* ---- Canchas del club: una sola lista para Reservas, Clases, Agenda de torneos y Pedidos ---- */
  canchas?: Cancha[];
}

export const FORMATOS_LABEL: Record<Formato, string> = {
  liga: "Liga (todos contra todos)",
  zonas: "Zonas",
  eliminatoria: "Eliminatoria directa",
  zonas_eliminatoria: "Zonas + Eliminatoria",
  interclub: "Interclub",
  americano: "Americano (parejas rotativas)",
};

export const SISTEMA_LABEL: Record<SistemaPuntos, string> = {
  "3_0": "3 pts victoria · 0 derrota",
  "3_1": "3 pts victoria · 1 derrota",
  "2_1": "2 pts victoria · 1 derrota",
  "1_set": "1 pt por set ganado",
  "2set_3": "3 pts si gana 2-0 · 2-1 si gana 2-1",
};

export function uid(prefix = "id") {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function nombrePareja(j1: string, j2: string) { return `${j1} / ${j2}`; }

export function clavePareja(p: Pick<Pareja, "jugador1" | "jugador2">) {
  const a = p.jugador1.toLowerCase().trim(), b = p.jugador2.toLowerCase().trim();
  return [a, b].sort().join("__");
}

/** Equivalente a recalcular_estadisticas() de estadisticas.py */
export function recalcular(torneo: Torneo): Pareja[] {
  const sistema = torneo.configuracion.sistema_puntos;
  const map = new Map<string, Pareja>();
  torneo.parejas.forEach((p) => map.set(p.id, { ...p, puntos: 0, pj: 0, pg: 0, pp: 0, sets_favor: 0, sets_contra: 0, games_favor: 0, games_contra: 0, racha: 0 }));

  // orden cronologico para racha
  const ordenados = [...torneo.partidos].filter((x) => x.estado === "finalizado").sort((a, b) => (a.horario || "").localeCompare(b.horario || ""));

  for (const partido of ordenados) {
    const pa = map.get(partido.pareja_a); const pb = map.get(partido.pareja_b);
    if (!pa || !pb) continue;
    pa.pj++; pb.pj++;
    const setsA = partido.sets.filter((s) => s.games_a > s.games_b).length;
    const setsB = partido.sets.filter((s) => s.games_b > s.games_a).length;
    const gamesA = partido.sets.reduce((s, x) => s + x.games_a, 0);
    const gamesB = partido.sets.reduce((s, x) => s + x.games_b, 0);
    pa.sets_favor += setsA; pa.sets_contra += setsB; pb.sets_favor += setsB; pb.sets_contra += setsA;
    pa.games_favor += gamesA; pa.games_contra += gamesB; pb.games_favor += gamesB; pb.games_contra += gamesA;

    const ganoA = partido.ganador === partido.pareja_a;
    const ganador = ganoA ? pa : pb; const perdedor = ganoA ? pb : pa;
    const setsGanador = ganoA ? setsA : setsB; const setsPerdedor = ganoA ? setsB : setsA;
    ganador.pg++; perdedor.pp++;
    ganador.racha = (ganador.racha || 0) + 1; perdedor.racha = 0;

    if (sistema === "3_0") ganador.puntos += 3;
    else if (sistema === "3_1") { ganador.puntos += 3; perdedor.puntos += 1; }
    else if (sistema === "2_1") { ganador.puntos += 2; perdedor.puntos += 1; }
    else if (sistema === "1_set") { ganador.puntos += setsGanador; perdedor.puntos += setsPerdedor; }
    else if (sistema === "2set_3") { if (setsGanador === 2) ganador.puntos += 3; else { ganador.puntos += 2; perdedor.puntos += 1; } }
  }
  return [...map.values()];
}

export function tablaOrdenada(parejas: Pareja[]) {
  return [...parejas].sort((a, b) => {
    if (b.puntos !== a.puntos) return b.puntos - a.puntos;
    const diffSets = (b.sets_favor - b.sets_contra) - (a.sets_favor - a.sets_contra);
    if (diffSets !== 0) return diffSets;
    return (b.games_favor - b.games_contra) - (a.games_favor - a.games_contra);
  });
}

/** Round-robin circle method — genera fixture todos contra todos */
export function generarFixture(parejas: Pareja[]): Omit<Partido, "id">[] {
  const ids = parejas.map((p) => p.id);
  const n = ids.length;
  if (n < 2) return [];
  const equipos = [...ids];
  if (n % 2 === 1) equipos.push("BYE");
  const m = equipos.length;
  const partidos: Omit<Partido, "id">[] = [];
  let fecha = new Date(); fecha.setDate(fecha.getDate() + 1); fecha.setHours(18, 0, 0, 0);
  for (let ronda = 0; ronda < m - 1; ronda++) {
    for (let i = 0; i < m / 2; i++) {
      const a = equipos[i], b = equipos[m - 1 - i];
      if (a === "BYE" || b === "BYE") continue;
      const d = new Date(fecha); d.setDate(d.getDate() + ronda * 2); d.setHours(18 + (i % 3), i % 2 === 0 ? 0 : 30, 0, 0);
      partidos.push({
        pareja_a: ronda % 2 === 0 ? a : b, pareja_b: ronda % 2 === 0 ? b : a,
        horario: d.toISOString().slice(0, 16), cancha: String((i % 3) + 1), mejor_de: 3, sets: [], ganador: null, estado: "pendiente", fase: "liga", ronda: `Fecha ${ronda + 1}`,
      });
    }
    equipos.splice(1, 0, equipos.pop()!);
  }
  return partidos;
}

/** Equivalente a _seed_positions + _construir_cruces de bracket.py */
export function generarBracket(parejasOrdenadas: (Pareja | null)[]): { cruces: Cruce[]; tamano: number } {
  const n = parejasOrdenadas.length;
  let tamano = 2; while (tamano < n) tamano *= 2;
  // posiciones de siembra (1 vs tamano, etc.)
  let rounds: number[] = [1, 2];
  while (rounds.length < tamano) {
    const mm = rounds.length * 2 + 1; const nxt: number[] = [];
    for (const s of rounds) { nxt.push(s); nxt.push(mm - s); }
    rounds = nxt;
  }
  const nombres: Record<number, string[]> = { 2: ["Final"], 4: ["Semifinal", "Final"], 8: ["Cuartos", "Semifinal", "Final"], 16: ["Octavos", "Cuartos", "Semifinal", "Final"] };
  const rn = nombres[tamano] || Array.from({ length: Math.log2(tamano) }, (_, i) => `Ronda ${i + 1}`);
  const cruces: Cruce[] = [];
  const nr = Math.log2(tamano);
  for (let r = 0; r < nr; r++) {
    const cnt = tamano / 2 ** (r + 1);
    for (let o = 0; o < cnt; o++) {
      const c: Cruce = { id: `c${r}_${o}`, ronda: r, orden: o, ronda_nombre: rn[r], pareja_a: null, pareja_b: null, ganador: null, bye: false, partido_id: null, origen_a: "", origen_b: "" };
      if (r === 0) {
        const seedA = rounds[o * 2]; const seedB = rounds[o * 2 + 1];
        const pa = parejasOrdenadas[seedA - 1]?.id || null;
        const pb = parejasOrdenadas[seedB - 1]?.id || null;
        c.pareja_a = pa; c.pareja_b = pb; c.bye = !pa || !pb;
        c.origen_a = pa ? `Cabeza de serie ${seedA}` : "BYE"; c.origen_b = pb ? `Cabeza de serie ${seedB}` : "BYE";
        if (c.bye && (pa || pb)) c.ganador = pa || pb;
      } else {
        c.origen_a = `Ganador c${r - 1}_${2 * o}`; c.origen_b = `Ganador c${r - 1}_${2 * o + 1}`;
      }
      cruces.push(c);
    }
  }
  return { cruces, tamano };
}

export function fmtFecha(iso: string) {
  if (!iso) return "Sin horario";
  try { const d = new Date(iso); return d.toLocaleString("es-AR", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); } catch { return iso; }
}
export function fmtHora(iso: string) {
  if (!iso) return "--:--";
  try { return new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }); } catch { return ""; }
}
export function fmtDia(iso: string) {
  if (!iso) return "Sin fecha";
  try { return new Date(iso).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); } catch { return ""; }
}

export const AVATAR_COLORS = ["#a3e635", "#fbbf24", "#38bdf8", "#fb7185", "#34d399", "#f472b6", "#a78bfa", "#f97316", "#2dd4bf", "#e879f9"];
export function colorPara(nombre: string) {
  let h = 0; for (let i = 0; i < nombre.length; i++) h = (h * 31 + nombre.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
export function iniciales(nombre: string) {
  return nombre.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}
