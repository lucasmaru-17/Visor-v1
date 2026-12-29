import type { AppData, GrupoPadel, Jugador, MovimientoGrupo, PagoGrupo, Producto } from "./logic";
import { uid } from "./logic";
import { nombreCompleto } from "./players";

export const fmtARS = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n || 0);

export function pagosDe(m: MovimientoGrupo) {
  return (m.pagos || []).reduce((n, p) => n + (p.monto || 0), 0);
}

export function saldoMovimiento(m: MovimientoGrupo) {
  return Math.max(0, (m.total || 0) - pagosDe(m));
}

export function estadoCalculado(m: MovimientoGrupo): MovimientoGrupo["estado"] {
  const saldo = saldoMovimiento(m);
  if (saldo <= 0) return "pagado";
  return pagosDe(m) > 0 ? "parcial" : "pendiente";
}

export function normalizarMovimiento(m: MovimientoGrupo): MovimientoGrupo {
  const pagos = m.pagos || [];
  return { ...m, pagos, estado: estadoCalculado({ ...m, pagos }) };
}

export function movimientosDelGrupo(data: AppData, grupoId: string) {
  return (data.movimientos_grupos || []).filter((m) => m.grupoId === grupoId).map(normalizarMovimiento).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function saldoJugador(data: AppData, grupoId: string, jugadorId: string) {
  return movimientosDelGrupo(data, grupoId)
    .filter((m) => m.jugadorId === jugadorId)
    .reduce((n, m) => n + saldoMovimiento(m), 0);
}

export function saldoGrupo(data: AppData, grupoId: string) {
  return movimientosDelGrupo(data, grupoId).reduce((n, m) => n + saldoMovimiento(m), 0);
}

export function totalPagadoGrupo(data: AppData, grupoId: string) {
  return movimientosDelGrupo(data, grupoId).reduce((n, m) => n + pagosDe(m), 0);
}

export function totalCargadoGrupo(data: AppData, grupoId: string) {
  return movimientosDelGrupo(data, grupoId).reduce((n, m) => n + (m.total || 0), 0);
}

export function nombreJugadorGrupo(data: AppData, jugadorId: string) {
  const j = data.jugadores_catalogo.find((x) => x.id === jugadorId);
  return j ? nombreCompleto(j) || j.nombre : jugadorId;
}

export function crearMovimiento(input: {
  grupoId: string; jugadorId: string; fecha: string; concepto: string; productoId?: string | null;
  cantidad: number; precioUnitario: number; entrega?: number; estado?: "pendiente" | "pagado"; notas?: string;
}): MovimientoGrupo {
  const total = Math.max(0, Math.round(input.cantidad * input.precioUnitario));
  const entrega = input.estado === "pagado" ? total : Math.min(total, Math.max(0, Math.round(input.entrega || 0)));
  const pagos: PagoGrupo[] = entrega > 0 ? [{ id: uid("pago"), fecha: input.fecha, monto: entrega, metodo: "Entrega", nota: "Entrega inicial registrada al cargar el pedido." }] : [];
  const movimiento: MovimientoGrupo = {
    id: uid("mov"), grupoId: input.grupoId, jugadorId: input.jugadorId, fecha: input.fecha,
    concepto: input.concepto.trim(), productoId: input.productoId || null, cantidad: input.cantidad,
    precioUnitario: input.precioUnitario, total, estado: "pendiente", pagos, notas: input.notas || "",
  };
  return normalizarMovimiento(movimiento);
}

export function registrarPago(m: MovimientoGrupo, pago: Omit<PagoGrupo, "id">): MovimientoGrupo {
  const siguiente = { ...m, pagos: [...(m.pagos || []), { ...pago, id: uid("pago") }] };
  return normalizarMovimiento(siguiente);
}

export function liquidarMovimiento(m: MovimientoGrupo, fecha: string, metodo = "Transferencia"): MovimientoGrupo {
  const saldo = saldoMovimiento(m);
  if (saldo <= 0) return normalizarMovimiento(m);
  return registrarPago(m, { fecha, monto: saldo, metodo, nota: "Liquidación del saldo pendiente." });
}

export function grupoConMiembro(g: GrupoPadel, jugadorId: string): GrupoPadel {
  return g.miembros.includes(jugadorId) ? g : { ...g, miembros: [...g.miembros, jugadorId] };
}

export function productoPorId(data: AppData, id?: string | null): Producto | undefined {
  return (data.productos || []).find((p) => p.id === id);
}

export function jugadorPorId(data: AppData, id: string): Jugador | undefined {
  return data.jugadores_catalogo.find((j) => j.id === id);
}
