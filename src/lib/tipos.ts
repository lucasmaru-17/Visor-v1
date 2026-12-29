/**
 * Tipos de los módulos de gestión del club: Reservas, Clases, Caja, Stock,
 * Cuotas, Inscripciones, Americano, Circuito, Escalera, Cierre y Cartelera.
 * (Solo tipos: se importan con `import type`, no generan código en runtime.)
 */

/* ------------------------------ RESERVAS ------------------------------ */
export type EstadoReserva = "pendiente" | "confirmada" | "jugada" | "cancelada";

export interface Reserva {
  id: string;
  fecha: string; // YYYY-MM-DD
  inicio: string; // HH:mm
  fin: string; // HH:mm
  cancha: string;
  tipo: "suelto" | "fijo";
  jugadores: string[];
  telefono?: string;
  nota?: string;
  estado: EstadoReserva;
  monto?: number;
  senia?: number;
  metodo?: string;
  fijoId?: string | null;
  creada?: string;
}

export interface TurnoFijo {
  id: string;
  /** Día de la semana: 0 = domingo … 6 = sábado. */
  dia: number;
  inicio: string;
  fin: string;
  cancha: string;
  jugadores: string[];
  activo: boolean;
  nota?: string;
}

/* ------------------------------ CLASES ------------------------------ */
export interface Profesor {
  id: string;
  nombre: string;
  telefono?: string;
  /** Niveles o categorías que enseña (8va…1ra, Iniciación, Libre…). */
  niveles?: string[];
  /** Precio de la hora de clase particular / a cargo del profe. */
  precioHora: number;
  /** Porcentaje de la clase que se lleva el profe (opcional, informativo). */
  porcentaje?: number;
  activo: boolean;
  notas?: string;
}

export interface Clase {
  id: string;
  nombre: string;
  profesor: string;
  /** Profesor del plantel (si la clase la dicta un profe cargado en Profesores). */
  profesorId?: string | null;
  nivel: string;
  dia: number;
  inicio: string;
  fin: string;
  cancha: string;
  cupo: number;
  precio: number;
  activo: boolean;
  notas?: string;
}

export interface ClaseAlumno {
  id: string;
  claseId: string;
  jugadorId: string;
  desde?: string;
}

export interface PagoClase {
  id: string;
  claseId: string;
  jugadorId: string;
  mes: string; // YYYY-MM
  monto: number;
  fecha: string; // ISO
  metodo?: string;
}

/* ------------------------------ CAJA ------------------------------ */
export interface MovimientoCaja {
  id: string;
  fecha: string; // YYYY-MM-DD
  tipo: "ingreso" | "egreso";
  concepto: string;
  categoria: string;
  monto: number;
  metodo: string;
  origen?: string;
  ref?: string;
}

export interface CierreCaja {
  id: string;
  fecha: string;
  saldoInicial: number;
  ingresos: number;
  egresos: number;
  esperado: number;
  contado: number;
  diferencia: number;
  notas?: string;
  creado: string;
}

export interface StockItem {
  id: string;
  nombre: string;
  categoria: string;
  cantidad: number;
  minimo: number;
  /** Precio de venta al público. */
  precio: number;
  /** Precio de costo (opcional): sirve para calcular el margen de cada venta. */
  costo?: number;
  /** Foto del producto (URL o imagen cargada): se muestra en Caja y en Pedidos. */
  foto?: string | null;
  productoId?: string | null;
  activo?: boolean;
}

export interface MovimientoStock {
  id: string;
  itemId: string;
  fecha: string; // ISO
  tipo: "entrada" | "salida" | "venta" | "canje" | "ajuste";
  cantidad: number;
  motivo: string;
  ref?: string;
}

export interface CuotaSocio {
  id: string;
  jugadorId: string;
  mes: string; // YYYY-MM
  monto: number;
  vencimiento: string; // YYYY-MM-DD
  estado: "pendiente" | "pagada";
  fechaPago?: string;
  metodo?: string;
  nota?: string;
}

export interface CuotasConfig {
  monto: number;
  diaVencimiento: number;
}

/* ------------------------------ INSCRIPCIONES ------------------------------ */
export interface ConfigInscripcion {
  abierta: boolean;
  cupo: number;
  senia: number;
  horarios: string[];
  categoria: string;
  contacto?: string;
  instrucciones?: string;
}

export interface InscripcionTorneo {
  id: string;
  torneoId: string;
  pareja: string;
  jugador1: string;
  jugador2: string;
  telefono: string;
  categoria?: string;
  horarioPreferido?: string;
  senia: number;
  pagoSenia: boolean;
  estado: "pendiente" | "confirmada" | "lista_espera" | "rechazada";
  fecha: string;
  nota?: string;
}

/* ------------------------------ AMERICANO ------------------------------ */
export interface AmericanoPartido {
  id: string;
  cancha: string;
  a: [string, string];
  b: [string, string];
  puntosA: number | null;
  puntosB: number | null;
}

export interface AmericanoRonda {
  n: number;
  partidos: AmericanoPartido[];
}

export interface Americano {
  id: string;
  nombre: string;
  fecha: string;
  jugadores: string[];
  rondas: AmericanoRonda[];
  creado: string;
  finalizado?: boolean;
  notas?: string;
}

/* ------------------------------ CIRCUITO ------------------------------ */
export interface CircuitoConfig {
  nombre: string;
  temporada: number;
  torneoIds: string[];
  puntosPorPuesto: number[];
  clasificadosMaster: number;
  notas?: string;
}

/* ------------------------------ ESCALERA ------------------------------ */
export interface RetoEscalera {
  id: string;
  retador: string;
  retado: string;
  fecha: string;
  estado: "pendiente" | "jugado" | "cancelado";
  ganador?: string | null;
  marcador?: string;
  nota?: string;
}

export interface EscaleraConfig {
  orden: string[];
  maxSalto: number;
  retos: RetoEscalera[];
}

/* ------------------------------ CIERRE DE TORNEO ------------------------------ */
export interface PremioCierre {
  puesto: string;
  descripcion: string;
  monto?: string;
}

export interface CierreTorneo {
  id: string;
  torneoId: string;
  campeon?: string;
  subcampeon?: string;
  tercero?: string;
  premios: PremioCierre[];
  fotos: string[];
  notas?: string;
  publicado: boolean;
  fecha: string;
}

/* ------------------------------ CARTELERA / VISOR ------------------------------ */
export type TipoCartel = "promo" | "aviso" | "sponsor";

export interface Cartel {
  id: string;
  tipo: TipoCartel;
  titulo: string;
  texto: string;
  imagen?: string | null;
  video?: string | null;
  activo: boolean;
  desde?: string;
  hasta?: string;
}

/* ------------------------------------------------------------------ */
/* PEDIDOS DE CANCHA (cantina / kiosco)                                */
/* ------------------------------------------------------------------ */

export type EstadoPedido = "nuevo" | "preparando" | "encamino" | "entregado" | "cancelado";

export interface ItemPedido {
  /** id del ítem de stock o del producto de servicio. */
  itemId: string;
  nombre: string;
  precio: number;
  cantidad: number;
  nota?: string;
  /** true si viene del catálogo de servicios y no descuenta stock. */
  servicio?: boolean;
}

export interface Pedido {
  id: string;
  /** ISO de creación. */
  creado: string;
  /** YYYY-MM-DD para filtrar por día. */
  fecha: string;
  hora: string;
  /** Destino del pedido: el nombre de una cancha o, si `esCancha` es false, un lugar/cliente (Mostrador, Mesa 4…). */
  cancha: string;
  /** false cuando el pedido no es de una cancha. Si falta, se asume que sí (pedidos viejos). */
  esCancha?: boolean;
  cliente: string;
  telefono?: string;
  socioId?: string | null;
  items: ItemPedido[];
  notas?: string;
  estado: EstadoPedido;
  /** Cómo llegó el pedido: mostrador (mostrador/kiosco) o desde el celular del cliente. */
  origen: "mostrador" | "celular";
  total: number;
  cobrado?: boolean;
  metodo?: string;
  /** Código corto para que el cliente lo diga en el mostrador (ej: P-1042). */
  codigo?: string;
  historial: { estado: EstadoPedido; fecha: string }[];
}

/** Sonido de aviso cuando llega un pedido nuevo. */
export interface SonidoPedido {
  /** "default" = campana incluida · "custom" = audio cargado por el club. */
  modo: "default" | "custom";
  /** Audio personalizado (URL o audio cargado desde el equipo). */
  audio?: string | null;
  /** Nombre descriptivo del audio personalizado. */
  nombre?: string;
}

export interface PedidosConfig {
  /** Lugares frecuentes que no son una cancha (Mostrador, Para llevar, Mesa 4, Quincho…). */
  lugares: string[];
  /** Minutos para volver a sonar la campana si un pedido nuevo sigue sin atenderse (0 = nunca). */
  recordatorio: number;
  /** Dirección del servidor del club en la red (ej: http://192.168.1.20:3000) para que el QR funcione en los celulares. */
  urlRed?: string;
  /** Sonido que suena cuando llega un pedido (por defecto o personalizado). */
  sonido?: SonidoPedido;
}

/* ------------------------------------------------------------------ */
/* VIDEOS DEL VISOR TV · clips y grabaciones de la cancha              */
/* ------------------------------------------------------------------ */
export interface VideoVisor {
  id: string;
  titulo: string;
  /** URL del video (.mp4/.webm) o video cargado desde el equipo (sin límite de tamaño). */
  video: string;
  activo: boolean;
  creado?: string;
}

/* ------------------------------------------------------------------ */
/* PORTAL DEL JUGADOR · logros (copas y medallas) y pizarrón táctico   */
/* ------------------------------------------------------------------ */
export type TipoLogro = "copa" | "medalla" | "mencion";

export interface LogroJugador {
  id: string;
  jugadorId: string;
  tipo: TipoLogro;
  titulo: string;
  /** Por qué se le otorgó (torneo ganado, fair play, etc.). */
  motivo: string;
  fecha: string;
}

export type TipoPiezaPizarron = "equipoA" | "equipoB" | "pelota" | "cono";

export interface PiezaPizarron {
  id: string;
  tipo: TipoPiezaPizarron;
  /** Posición en porcentaje dentro de la cancha (0-100). */
  x: number;
  y: number;
  etiqueta?: string;
}

export interface JugadaPizarron {
  id: string;
  nombre: string;
  piezas: PiezaPizarron[];
  actualizada: string;
}

/* ------------------------------------------------------------------ */
/* SORTEOS · ruleta del club (también en el Visor TV)                  */
/* ------------------------------------------------------------------ */
export type AnimacionSorteo = "ruleta" | "tragamonedas" | "bombo" | "confeti";

export interface GanadorSorteo {
  nombre: string;
  fecha: string;
}

export interface Sorteo {
  id: string;
  nombre: string;
  /** Participantes: nombres sueltos, jugadores del padrón o números generados. */
  participantes: string[];
  ganadores: GanadorSorteo[];
  /** Si se muestra en el Visor TV. */
  mostrarTV: boolean;
  animacion: AnimacionSorteo;
  creado: string;
}

/** Sorteo corriéndose en vivo: el Visor TV replica la animación con estos datos. */
export interface SorteoEnVivo {
  sorteoId: string;
  nombre: string;
  animacion: AnimacionSorteo;
  participantes: string[];
  ganador: string;
  /** Momento de inicio (cambia en cada repetición para reiniciar la animación en la TV). */
  iniciado: number;
}

/* ------------------------------------------------------------------ */
/* CANCHAS · un único listado para todo el club                        */
/* ------------------------------------------------------------------ */
export interface Cancha {
  id: string;
  nombre: string;
  /** Minutos que dura un turno en esta cancha (lo usan la Agenda de torneos y los partidos). */
  duracion: number;
  /** Las inactivas no aparecen para reservar ni asignar, pero conservan su historia. */
  activa: boolean;
  nota?: string;
}

/** Animaciones de transición entre diapositivas del Visor TV. */
export type AnimacionVisor =
  | "fundido"
  | "deslizar"
  | "zoom"
  | "cubrir"
  | "voltear"
  | "desenfoque"
  | "barrido"
  | "elevar"
  | "rotar"
  | "rebote";
