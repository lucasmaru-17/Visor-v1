import type { Dispatch, SetStateAction } from "react";
import type { AppData, Jugador, Recompensa } from "./logic";
import { CATEGORIAS_JUGADOR, POSICIONES_JUGADOR, uid } from "./logic";
import type {
  CierreCaja, Clase, ClaseAlumno, CuotaSocio, CuotasConfig, EstadoReserva, MovimientoCaja,
  MovimientoStock, PagoClase, Reserva, StockItem, TurnoFijo,
} from "./tipos";
import { buscarJugador, nombreCompleto, normalizarCategoria, normalizarGenero, normalizarPosicion, normalizarTexto } from "./players";

export type SetData = Dispatch<SetStateAction<AppData>>;

/* ------------------------------------------------------------------ */
/* Fechas, horas y plata                                                */
/* ------------------------------------------------------------------ */
export const DIAS_SEMANA = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
export const METODOS_PAGO = ["Efectivo", "Transferencia", "Mercado Pago", "Débito", "Crédito", "Cuenta corriente"];

export const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const mesISO = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
export const fechaCorta = (f: string) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-AR", { weekday: "short", day: "2-digit", month: "short" }) : "—");
export const fechaLarga = (f: string) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }) : "—");
export const money = (n: number) => `$${Math.round(Number(n) || 0).toLocaleString("es-AR")}`;
export const horaAMin = (h: string) => { const [a, b] = (h || "0:0").split(":").map(Number); return (a || 0) * 60 + (b || 0); };
export const minAHora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const sumarMin = (hora: string, min: number) => minAHora(horaAMin(hora) + min);
export const diaSemana = (fecha: string) => new Date(`${fecha}T12:00:00`).getDay();
export const hoyLunes = () => {
  const d = new Date();
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const sumarDias = (fecha: string, dias: number) => {
  const d = new Date(`${fecha}T12:00:00`);
  d.setDate(d.getDate() + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const nombreDe = (data: AppData, clave: string) => {
  const j = buscarJugador(data.jugadores_catalogo, clave);
  return j ? nombreCompleto(j) : clave;
};
export const claveDeJugador = (j: Jugador) => nombreCompleto(j) || j.nombre;

/* ------------------------------------------------------------------ */
/* RESERVAS · turnos sueltos y fijos                                    */
/* ------------------------------------------------------------------ */
export interface BloqueAgenda {
  id: string;
  origen: "reserva" | "fijo" | "clase";
  inicio: string;
  fin: string;
  cancha: string;
  titulo: string;
  detalle: string;
  estado?: EstadoReserva;
  tipo?: "suelto" | "fijo" | "clase";
  reserva?: Reserva;
  clase?: Clase;
}

export function reservasDelDia(data: AppData, fecha: string) {
  return (data.reservas || []).filter((r) => r.fecha === fecha).sort((a, b) => a.inicio.localeCompare(b.inicio));
}

export function fijosDelDia(data: AppData, fecha: string) {
  const dia = diaSemana(fecha);
  return (data.turnos_fijos || []).filter((t) => t.activo && t.dia === dia);
}

/** Bloques de la agenda del club para un día: reservas, turnos fijos y clases. */
export function agendaDelDia(data: AppData, fecha: string): BloqueAgenda[] {
  const reservas = reservasDelDia(data, fecha).filter((r) => r.estado !== "cancelada");
  const materializados = new Set(reservas.filter((r) => r.tipo === "fijo").map((r) => `${r.inicio}|${r.cancha}`));
  const bloques: BloqueAgenda[] = reservas.map((r) => ({
    id: r.id, origen: "reserva", inicio: r.inicio, fin: r.fin, cancha: r.cancha, tipo: r.tipo,
    titulo: r.jugadores.length ? r.jugadores.join(" vs ") : r.nota || "Turno reservado",
    detalle: `${r.tipo === "fijo" ? "Turno fijo" : "Turno suelto"} · ${r.jugadores.length ? r.jugadores.join(" / ") : "Sin jugadores"}`,
    estado: r.estado, reserva: r,
  }));
  for (const t of fijosDelDia(data, fecha)) {
    if (materializados.has(`${t.inicio}|${t.cancha}`)) continue;
    bloques.push({
      id: `fijo_${t.id}`, origen: "fijo", inicio: t.inicio, fin: t.fin, cancha: t.cancha, tipo: "fijo",
      titulo: t.jugadores.length ? t.jugadores.join(" vs ") : t.nota || "Turno fijo semanal",
      detalle: `Fijo todos los ${DIAS_SEMANA[t.dia].toLowerCase()} · ${t.jugadores.join(" / ") || "Sin jugadores"}`, estado: "confirmada",
    });
  }
  for (const c of (data.clases || []).filter((x) => x.activo && x.dia === diaSemana(fecha))) {
    const alumnos = (data.clase_alumnos || []).filter((a) => a.claseId === c.id).length;
    bloques.push({
      id: `clase_${c.id}`, origen: "clase", inicio: c.inicio, fin: c.fin, cancha: c.cancha, tipo: "clase",
      titulo: c.nombre, detalle: `${c.profesor} · ${alumnos}/${c.cupo} alumnos · ${c.nivel}`, clase: c,
    });
  }
  return bloques.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.cancha.localeCompare(b.cancha));
}

export function hayConflicto(data: AppData, r: { fecha: string; inicio: string; fin: string; cancha: string }, ignorarId?: string) {
  const ini = horaAMin(r.inicio), fin = horaAMin(r.fin);
  const solapa = (a: string, b: string) => ini < horaAMin(b) && fin > horaAMin(a);
  return agendaDelDia(data, r.fecha).some((b) => b.id !== ignorarId && b.cancha === r.cancha && solapa(b.inicio, b.fin)
    // El turno fijo semanal no choca consigo mismo al materializarse ese día.
    && !(b.origen === "fijo" && b.inicio === r.inicio));
}

export function crearReserva(setData: SetData, r: Omit<Reserva, "id">) {
  const id = uid("res");
  let fijo: TurnoFijo | null = null;
  if (r.tipo === "fijo") {
    fijo = { id: uid("fijo"), dia: diaSemana(r.fecha), inicio: r.inicio, fin: r.fin, cancha: r.cancha, jugadores: r.jugadores, activo: true, nota: r.nota };
  }
  setData((d) => ({
    ...d,
    reservas: [...(d.reservas || []), { ...r, id, fijoId: fijo?.id || null, creada: new Date().toISOString() }],
    turnos_fijos: fijo ? [...(d.turnos_fijos || []), fijo] : d.turnos_fijos || [],
  }));
  if ((r.senia || 0) > 0) {
    registrarCaja(setData, { fecha: r.fecha, tipo: "ingreso", concepto: `Seña turno ${r.cancha} ${r.inicio}`, categoria: "Turnos", monto: r.senia!, metodo: r.metodo || "Efectivo", origen: "reserva", ref: id });
  }
  return id;
}

export function actualizarReserva(setData: SetData, id: string, cambios: Partial<Reserva>) {
  setData((d) => ({ ...d, reservas: (d.reservas || []).map((r) => (r.id === id ? { ...r, ...cambios } : r)) }));
}

/** Marca el turno como jugado y registra el ingreso del turno en Caja. */
export function cobrarReserva(setData: SetData, reserva: Reserva) {
  actualizarReserva(setData, reserva.id, { estado: "jugada" });
  const monto = Math.max(0, Number(reserva.monto) || 0);
  if (monto > 0) {
    registrarCaja(setData, { fecha: reserva.fecha, tipo: "ingreso", concepto: `Turno ${reserva.cancha} ${reserva.inicio}`, categoria: "Turnos", monto, metodo: reserva.metodo || "Efectivo", origen: "reserva", ref: reserva.id });
  }
}

export function crearTurnoFijo(setData: SetData, t: Omit<TurnoFijo, "id">) {
  const id = uid("fijo");
  setData((d) => ({ ...d, turnos_fijos: [...(d.turnos_fijos || []), { ...t, id }] }));
  return id;
}

export function eliminarTurnoFijo(setData: SetData, id: string) {
  setData((d) => ({ ...d, turnos_fijos: (d.turnos_fijos || []).filter((t) => t.id !== id) }));
}

/* ------------------------------------------------------------------ */
/* CLASES · profesores, alumnos, cupos y pagos                          */
/* ------------------------------------------------------------------ */
export function alumnosDeClase(data: AppData, claseId: string): ClaseAlumno[] {
  return (data.clase_alumnos || []).filter((a) => a.claseId === claseId);
}

export function cupoLibre(data: AppData, clase: Clase) {
  return Math.max(0, clase.cupo - alumnosDeClase(data, clase.id).length);
}

export function inscribirAlumno(setData: SetData, claseId: string, jugadorId: string) {
  setData((d) => ({ ...d, clase_alumnos: [...(d.clase_alumnos || []), { id: uid("ca"), claseId, jugadorId, desde: hoyISO() }] }));
}

export function quitarAlumno(setData: SetData, registroId: string) {
  setData((d) => ({ ...d, clase_alumnos: (d.clase_alumnos || []).filter((a) => a.id !== registroId) }));
}

export function pagoDeClase(data: AppData, claseId: string, jugadorId: string, mes: string): PagoClase | undefined {
  return (data.clase_pagos || []).find((p) => p.claseId === claseId && p.jugadorId === jugadorId && p.mes === mes);
}

export function registrarPagoClase(setData: SetData, p: { claseId: string; jugadorId: string; mes: string; monto: number; metodo: string; clase?: string }) {
  const id = uid("pc");
  setData((d) => ({
    ...d,
    clase_pagos: [{ id, claseId: p.claseId, jugadorId: p.jugadorId, mes: p.mes, monto: p.monto, fecha: new Date().toISOString(), metodo: p.metodo }, ...(d.clase_pagos || [])],
  }));
  registrarCaja(setData, { fecha: hoyISO(), tipo: "ingreso", concepto: `Cuota clase ${p.clase || ""} · ${p.mes}`.trim(), categoria: "Clases", monto: p.monto, metodo: p.metodo, origen: "clase", ref: id });
}

/* ------------------------------------------------------------------ */
/* FALTA UN JUGADOR · sugerencias de reemplazo                          */
/* ------------------------------------------------------------------ */
export interface SugerenciaReemplazo {
  jugador: Jugador;
  puntaje: number;
  motivos: string[];
  telefono?: string;
}

/**
 * Sugiere reemplazos por categoría y posición: primero los de la misma categoría
 * y misma posición, después los de categoría cercana o que juegan en "Ambos".
 */
export function sugerirReemplazos(
  data: AppData,
  opts: { categoria?: string; posicion?: string; genero?: string; excluir?: string[]; limite?: number },
): SugerenciaReemplazo[] {
  const catPedida = normalizarCategoria(opts.categoria);
  const posPedida = normalizarPosicion(opts.posicion);
  const genPedido = opts.genero ? normalizarGenero(opts.genero) : null;
  const idxCat = CATEGORIAS_JUGADOR.indexOf(catPedida);
  const excluir = new Set((opts.excluir || []).map((x) => normalizarTexto(x)));
  const excluirIds = new Set((opts.excluir || []).filter((x) => data.jugadores_catalogo.some((j) => j.id === x)));
  const out: SugerenciaReemplazo[] = [];
  for (const j of data.jugadores_catalogo) {
    const claves = [j.id, j.nombre, nombreCompleto(j), j.apodo || ""].map((x) => normalizarTexto(x)).filter(Boolean);
    if (claves.some((c) => excluir.has(c)) || excluirIds.has(j.id)) continue;
    const cat = normalizarCategoria(j.categoria);
    const pos = normalizarPosicion(j.posicion);
    const gen = normalizarGenero(j.genero);
    const dCat = Math.abs(CATEGORIAS_JUGADOR.indexOf(cat) - idxCat);
    let puntaje = 0;
    const motivos: string[] = [];
    if (dCat === 0) { puntaje += 60; motivos.push(`Misma categoría (${cat})`); }
    else if (dCat === 1) { puntaje += 38; motivos.push(`Categoría cercana (${cat})`); }
    else if (dCat === 2) { puntaje += 18; motivos.push(`Categoría ${cat}`); }
    else { puntaje += 4; motivos.push(`Categoría ${cat}, más lejos`); }
    if (pos === posPedida) { puntaje += 32; motivos.push(`Juega de ${pos}`); }
    else if (pos === "Ambos") { puntaje += 20; motivos.push("Juega en ambas posiciones"); }
    else if (posPedida === "Ambos") { puntaje += 14; motivos.push(`Juega de ${pos}`); }
    else motivos.push(`Juega de ${pos}`);
    if (genPedido) { if (gen === genPedido) { puntaje += 12; motivos.push(`Género ${gen}`); } else puntaje += 2; }
    // Los que ya son alumnos de alguna clase suman un poco (están en el club)
    if ((data.clase_alumnos || []).some((a) => a.jugadorId === j.id)) puntaje += 2;
    out.push({ jugador: j, puntaje, motivos, telefono: j.telefono });
  }
  return out.sort((a, b) => b.puntaje - a.puntaje || normalizarTexto(nombreCompleto(a.jugador)).localeCompare(normalizarTexto(nombreCompleto(b.jugador)))).slice(0, opts.limite ?? 6);
}

/** Reemplaza a un jugador por otro dentro de una reserva (mismo turno, mismo lugar). */
export function reemplazarEnReserva(setData: SetData, reservaId: string, nombreViejo: string, nombreNuevo: string) {
  setData((d) => ({
    ...d,
    reservas: (d.reservas || []).map((r) => (r.id === reservaId
      ? { ...r, jugadores: r.jugadores.map((n) => (normalizarTexto(n) === normalizarTexto(nombreViejo) ? nombreNuevo : n)) }
      : r)),
  }));
}

export function reemplazarAlumno(setData: SetData, registroId: string, jugadorNuevoId: string) {
  setData((d) => ({ ...d, clase_alumnos: (d.clase_alumnos || []).map((a) => (a.id === registroId ? { ...a, jugadorId: jugadorNuevoId } : a)) }));
}

/* ------------------------------------------------------------------ */
/* CAJA · ingresos, egresos y cierre diario                             */
/* ------------------------------------------------------------------ */
export const CATEGORIAS_INGRESO = ["Turnos", "Clases", "Cuotas", "Stock", "Canjes", "Grupos", "Torneos", "Otros"];
export const CATEGORIAS_EGRESO = ["Sueldos", "Servicios", "Mantenimiento", "Compras de stock", "Premios", "Impuestos", "Otros"];

export function registrarCaja(setData: SetData, mov: Omit<MovimientoCaja, "id">) {
  const id = uid("caja");
  setData((d) => ({ ...d, caja: [{ ...mov, id }, ...(d.caja || [])] }));
  return id;
}

export function cajaDelDia(data: AppData, fecha: string) {
  return (data.caja || []).filter((m) => m.fecha === fecha).sort((a, b) => b.id.localeCompare(a.id));
}

export function resumenCajaDia(data: AppData, fecha: string) {
  const movs = cajaDelDia(data, fecha);
  const ingresos = movs.filter((m) => m.tipo === "ingreso").reduce((n, m) => n + m.monto, 0);
  const egresos = movs.filter((m) => m.tipo === "egreso").reduce((n, m) => n + m.monto, 0);
  const porMetodo = new Map<string, number>();
  for (const m of movs) {
    const signo = m.tipo === "ingreso" ? 1 : -1;
    porMetodo.set(m.metodo, (porMetodo.get(m.metodo) || 0) + signo * m.monto);
  }
  return { movimientos: movs, ingresos, egresos, neto: ingresos - egresos, porMetodo: [...porMetodo.entries()].map(([metodo, monto]) => ({ metodo, monto })) };
}

export function cierreDeFecha(data: AppData, fecha: string): CierreCaja | undefined {
  return (data.cierres_caja || []).find((c) => c.fecha === fecha);
}

export function guardarCierreCaja(setData: SetData, cierre: Omit<CierreCaja, "id" | "creado">) {
  const id = uid("cierre");
  setData((d) => ({
    ...d,
    cierres_caja: [{ ...cierre, id, creado: new Date().toISOString() }, ...(d.cierres_caja || []).filter((c) => c.fecha !== cierre.fecha)],
  }));
}

/* ------------------------------------------------------------------ */
/* STOCK · faltantes y descuento automático                             */
/* ------------------------------------------------------------------ */
export function itemsStockBajo(data: AppData): StockItem[] {
  return (data.stock || []).filter((i) => i.activo !== false && i.cantidad <= i.minimo).sort((a, b) => a.cantidad - b.cantidad);
}

export function buscarStock(data: AppData, bus: { itemId?: string | null; nombre?: string; productoId?: string | null }): StockItem | undefined {
  const stock = data.stock || [];
  if (bus.itemId) { const porId = stock.find((i) => i.id === bus.itemId); if (porId) return porId; }
  if (bus.productoId) { const porProd = stock.find((i) => i.productoId === bus.productoId); if (porProd) return porProd; }
  if (bus.nombre) {
    const n = normalizarTexto(bus.nombre);
    return stock.find((i) => normalizarTexto(i.nombre) === n)
      || stock.find((i) => n.includes(normalizarTexto(i.nombre)) || normalizarTexto(i.nombre).includes(n));
  }
  return undefined;
}

export function registrarMovimientoStock(setData: SetData, mov: Omit<MovimientoStock, "id" | "fecha"> & { fecha?: string }) {
  const id = uid("st");
  const { cantidad } = mov;
  const delta = mov.tipo === "entrada" ? Math.abs(cantidad) : mov.tipo === "ajuste" ? cantidad : -Math.abs(cantidad);
  setData((d) => ({
    ...d,
    stock_movimientos: [{ ...mov, id, fecha: mov.fecha || new Date().toISOString() }, ...(d.stock_movimientos || [])],
    stock: (d.stock || []).map((i) => (i.id === mov.itemId ? { ...i, cantidad: Math.max(0, i.cantidad + delta) } : i)),
  }));
  return id;
}

/** Descuenta stock por un pedido/venta y registra el ingreso en Caja. */
export function venderStock(setData: SetData, data: AppData, p: { itemId: string; cantidad: number; metodo: string; cliente?: string }): { ok: boolean; mensaje: string } {
  const item = (data.stock || []).find((i) => i.id === p.itemId);
  if (!item) return { ok: false, mensaje: "El producto no está en el stock." };
  if (p.cantidad <= 0) return { ok: false, mensaje: "La cantidad debe ser mayor a cero." };
  if (item.cantidad < p.cantidad) return { ok: false, mensaje: `Stock insuficiente de ${item.nombre}: quedan ${item.cantidad}.` };
  registrarMovimientoStock(setData, { itemId: item.id, tipo: "venta", cantidad: p.cantidad, motivo: `Venta${p.cliente ? ` a ${p.cliente}` : ""}`, ref: item.nombre });
  registrarCaja(setData, { fecha: hoyISO(), tipo: "ingreso", concepto: `${item.nombre} x${p.cantidad}${p.cliente ? ` · ${p.cliente}` : ""}`, categoria: "Stock", monto: item.precio * p.cantidad, metodo: p.metodo, origen: "stock", ref: item.id });
  return { ok: true, mensaje: `Venta registrada: ${item.nombre} x${p.cantidad}. Stock restante: ${item.cantidad - p.cantidad}.` };
}

/** Descuenta el stock asociado a una recompensa cuando se entrega un canje. */
export function descontarStockPorRecompensa(setData: SetData, data: AppData, recompensa: Recompensa | undefined, nombreCanje: string): string | null {
  if (!recompensa) return null;
  const item = buscarStock(data, { itemId: recompensa.stockId, nombre: recompensa.nombre });
  if (!item) return null;
  if (item.cantidad < 1) return `Atención: no hay stock de «${item.nombre}»; el canje quedó registrado igual.`;
  registrarMovimientoStock(setData, { itemId: item.id, tipo: "canje", cantidad: 1, motivo: `Canje de puntos: ${nombreCanje}`, ref: recompensa.id });
  return `Stock descontado: «${item.nombre}» (−1, quedan ${item.cantidad - 1}).`;
}

/* ------------------------------------------------------------------ */
/* CUOTAS DE SOCIOS                                                     */
/* ------------------------------------------------------------------ */
export function cuotasConfig(data: AppData): CuotasConfig {
  return data.cuotas_config || { monto: 15000, diaVencimiento: 10 };
}

/** Genera las cuotas de un mes para todos los jugadores del padrón (sin duplicar). */
export function generarCuotasMes(setData: SetData, mes: string, monto: number, diaVencimiento: number): number {
  let creadas = 0;
  const dd = String(Math.min(28, Math.max(1, diaVencimiento))).padStart(2, "0");
  setData((d) => {
    const existentes = new Set((d.cuotas || []).filter((c) => c.mes === mes).map((c) => c.jugadorId));
    const nuevas: CuotaSocio[] = [];
    for (const j of d.jugadores_catalogo) {
      if (existentes.has(j.id)) continue;
      nuevas.push({ id: uid("cuota"), jugadorId: j.id, mes, monto, vencimiento: `${mes}-${dd}`, estado: "pendiente" });
    }
    creadas = nuevas.length;
    return nuevas.length ? { ...d, cuotas: [...(d.cuotas || []), ...nuevas] } : d;
  });
  return creadas;
}

export interface EstadoSocio {
  estado: "al-dia" | "deudor" | "sin-cuotas";
  deuda: number;
  vencidas: number;
  cuotas: CuotaSocio[];
}

/** Estado de cuenta del socio (para mostrar al escanear el carnet). */
export function estadoSocio(data: AppData, jugadorId: string): EstadoSocio {
  const cuotas = (data.cuotas || []).filter((c) => c.jugadorId === jugadorId).sort((a, b) => b.mes.localeCompare(a.mes));
  const pendientes = cuotas.filter((c) => c.estado === "pendiente");
  const hoy = hoyISO();
  const vencidas = pendientes.filter((c) => c.vencimiento < hoy);
  const deuda = pendientes.reduce((n, c) => n + c.monto, 0);
  if (!cuotas.length) return { estado: "sin-cuotas", deuda: 0, vencidas: 0, cuotas };
  return { estado: deuda > 0 ? "deudor" : "al-dia", deuda, vencidas: vencidas.length, cuotas };
}

export function pagarCuota(setData: SetData, data: AppData, cuotaId: string, metodo = "Efectivo") {
  const cuota = (data.cuotas || []).find((c) => c.id === cuotaId);
  if (!cuota) return;
  setData((d) => ({ ...d, cuotas: (d.cuotas || []).map((c) => (c.id === cuotaId ? { ...c, estado: "pagada", fechaPago: new Date().toISOString(), metodo } : c)) }));
  registrarCaja(setData, { fecha: hoyISO(), tipo: "ingreso", concepto: `Cuota socio ${cuota.mes} · ${nombreDe(data, cuota.jugadorId)}`, categoria: "Cuotas", monto: cuota.monto, metodo, origen: "cuota", ref: cuota.id });
}

/** Deuda por consumos en Grupos de Pádel (cuenta corriente). */
export function deudaGrupos(data: AppData, jugadorId: string): number {
  return (data.movimientos_grupos || [])
    .filter((m) => m.jugadorId === jugadorId)
    .reduce((n, m) => {
      const pagado = (m.pagos || []).reduce((s, p) => s + p.monto, 0);
      return n + Math.max(0, m.total - pagado);
    }, 0);
}

export function deudaTotal(data: AppData, jugadorId: string): number {
  return estadoSocio(data, jugadorId).deuda + deudaGrupos(data, jugadorId);
}

export function deudores(data: AppData) {
  const porJugador = new Map<string, { jugadorId: string; deuda: number; vencidas: number; cuotas: number }>();
  const hoy = hoyISO();
  for (const c of data.cuotas || []) {
    if (c.estado !== "pendiente") continue;
    const reg = porJugador.get(c.jugadorId) || { jugadorId: c.jugadorId, deuda: 0, vencidas: 0, cuotas: 0 };
    reg.deuda += c.monto;
    reg.cuotas += 1;
    if (c.vencimiento < hoy) reg.vencidas += 1;
    porJugador.set(c.jugadorId, reg);
  }
  return [...porJugador.values()].sort((a, b) => b.deuda - a.deuda || b.vencidas - a.vencidas);
}

/* ------------------------------------------------------------------ */
/* REPORTES                                                             */
/* ------------------------------------------------------------------ */
export function ingresosPorMes(data: AppData, meses = 6) {
  const out: { mes: string; etiqueta: string; ingresos: number; egresos: number; neto: number }[] = [];
  const base = new Date();
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(base.getFullYear(), base.getMonth() - i, 1);
    const mes = mesISO(d);
    const movs = (data.caja || []).filter((m) => (m.fecha || "").slice(0, 7) === mes);
    const ingresos = movs.filter((m) => m.tipo === "ingreso").reduce((n, m) => n + m.monto, 0);
    const egresos = movs.filter((m) => m.tipo === "egreso").reduce((n, m) => n + m.monto, 0);
    out.push({ mes, etiqueta: d.toLocaleDateString("es-AR", { month: "short", year: "2-digit" }), ingresos, egresos, neto: ingresos - egresos });
  }
  return out;
}

export function horariosMasPedidos(data: AppData, limite = 8) {
  const cuenta = new Map<string, number>();
  for (const r of data.reservas || []) {
    if (r.estado === "cancelada") continue;
    const h = `${r.inicio.slice(0, 2)}:00`;
    cuenta.set(h, (cuenta.get(h) || 0) + 1);
  }
  return [...cuenta.entries()].map(([hora, cantidad]) => ({ hora, cantidad })).sort((a, b) => b.cantidad - a.cantidad).slice(0, limite);
}

export function productosMasVendidos(data: AppData, limite = 8) {
  const cuenta = new Map<string, { nombre: string; cantidad: number; total: number }>();
  const sumar = (nombre: string, cantidad: number, total: number) => {
    const reg = cuenta.get(normalizarTexto(nombre)) || { nombre, cantidad: 0, total: 0 };
    reg.cantidad += cantidad; reg.total += total;
    cuenta.set(normalizarTexto(nombre), reg);
  };
  for (const mv of data.stock_movimientos || []) {
    if (mv.tipo !== "venta" && mv.tipo !== "canje") continue;
    const item = (data.stock || []).find((i) => i.id === mv.itemId);
    const precio = item?.precio || 0;
    sumar(item?.nombre || "Producto", mv.cantidad, mv.tipo === "venta" ? precio * mv.cantidad : 0);
  }
  for (const m of data.movimientos_grupos || []) sumar(m.concepto, m.cantidad, m.total);
  return [...cuenta.values()].sort((a, b) => b.cantidad - a.cantidad || b.total - a.total).slice(0, limite);
}

export function ocupacionPorCancha(data: AppData, desde: string, dias = 7) {
  const cuenta = new Map<string, number>();
  for (let i = 0; i < dias; i++) {
    const f = sumarDias(desde, i);
    for (const b of agendaDelDia(data, f)) {
      if (!b.cancha) continue;
      cuenta.set(b.cancha, (cuenta.get(b.cancha) || 0) + (horaAMin(b.fin) - horaAMin(b.inicio)));
    }
  }
  return [...cuenta.entries()].map(([cancha, minutos]) => ({ cancha, horas: Math.round((minutos / 60) * 10) / 10 })).sort((a, b) => b.horas - a.horas);
}

export { POSICIONES_JUGADOR };
