import type { AppData } from "./logic";
import { uid } from "./logic";
import type { SetData } from "./club";
import { registrarCaja, registrarMovimientoStock } from "./club";
import type { EstadoPedido, ItemPedido, Pedido } from "./tipos";
import { LUGARES_POR_DEFECTO, pedidosConfig } from "./pedidosConfig";
import { enviarPedidoBackend, type ResultadoEnvio } from "./api";
import { VISOR_CHANNEL_NAME, VISOR_STORAGE_KEY } from "./visor";

export const ESTADOS_PEDIDO: { id: EstadoPedido; label: string; color: string; texto: string }[] = [
  { id: "nuevo", label: "Nuevo", color: "#f59e0b", texto: "#0b1220" },
  { id: "preparando", label: "Preparando", color: "#38bdf8", texto: "#0b1220" },
  { id: "encamino", label: "En camino", color: "#a3e635", texto: "#0b1220" },
  { id: "entregado", label: "Entregado", color: "#1e293b", texto: "#94a3b8" },
  { id: "cancelado", label: "Cancelado", color: "#7f1d1d", texto: "#fca5a5" },
];

export function etiquetaEstado(e: EstadoPedido) {
  return ESTADOS_PEDIDO.find((x) => x.id === e) || ESTADOS_PEDIDO[0];
}

export { LUGARES_POR_DEFECTO, pedidosConfig };

/* ------------------------------------------------------------------ */
/* Destino del pedido: una cancha, o cualquier otro lugar / cliente     */
/* ------------------------------------------------------------------ */
export const esDeCancha = (p: Pick<Pedido, "esCancha">) => p.esCancha !== false;

/** «Cancha 2», «Mostrador», «Mesa 4»… */
export const lugarLargo = (p: Pick<Pedido, "cancha">) => (p.cancha || "").trim() || "Sin lugar";

/** Etiqueta corta para el recuadro de la tarjeta: «2» para Cancha 2, «M4» para Mesa 4, «PL» para Para llevar. */
export function lugarCorto(p: Pick<Pedido, "cancha" | "esCancha">): string {
  const nombre = lugarLargo(p);
  const numero = nombre.match(/\d+/)?.[0];
  if (esDeCancha(p)) return numero || nombre.slice(0, 2).toUpperCase();
  const iniciales = nombre.split(/\s+/).map((w) => w[0] || "").join("").replace(/\d/g, "").slice(0, 2).toUpperCase();
  return numero ? `${iniciales.slice(0, 1)}${numero}`.slice(0, 3) : iniciales || "•";
}

/** Un pedido por cancha: el turno actual define quién es el cliente. */
export function turnoActualDeCancha(data: AppData, cancha: string, hora = new Date()): string {
  const ahora = `${String(hora.getHours()).padStart(2, "0")}:${String(hora.getMinutes()).padStart(2, "0")}`;
  const hoy = `${hora.getFullYear()}-${String(hora.getMonth() + 1).padStart(2, "0")}-${String(hora.getDate()).padStart(2, "0")}`;
  const activa = (data.reservas || [])
    .filter((r) => r.cancha === cancha && r.fecha === hoy && r.estado !== "cancelada" && r.inicio <= ahora && r.fin > ahora)
    .sort((a, b) => b.inicio.localeCompare(a.inicio))[0];
  return activa?.jugadores?.length ? activa.jugadores.join(", ") : "";
}

/* ------------------------------------------------------------------ */
/* Consultas                                                            */
/* ------------------------------------------------------------------ */
/** Pedidos que todavía no fueron entregados ni cancelados (los que hay que atender hoy). */
export function pedidosAbiertos(data: AppData): Pedido[] {
  return (data.pedidos || [])
    .filter((p) => p.estado !== "entregado" && p.estado !== "cancelado")
    .sort((a, b) => (a.estado === "nuevo" ? -1 : 1) - (b.estado === "nuevo" ? -1 : 1) || a.creado.localeCompare(b.creado));
}

/** Pedidos sin abrir (disparan la campana y el contador). */
export function pedidosSinLeer(data: AppData): Pedido[] {
  return (data.pedidos || []).filter((p) => p.estado === "nuevo").sort((a, b) => b.creado.localeCompare(a.creado));
}

export const totalItems = (items: ItemPedido[]) => items.reduce((n, i) => n + i.precio * i.cantidad, 0);
export const cantidadItems = (items: ItemPedido[]) => items.reduce((n, i) => n + i.cantidad, 0);

/* ------------------------------------------------------------------ */
/* Alta y cambios de estado                                             */
/* ------------------------------------------------------------------ */
export interface EntradaPedido {
  cancha: string;
  esCancha: boolean;
  cliente: string;
  items: ItemPedido[];
  notas?: string;
  origen: "mostrador" | "celular";
  telefono?: string;
  socioId?: string | null;
}

export const codigoPedido = () => `P-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/** Arma el pedido sin guardarlo (el celular lo manda al servidor; el mostrador lo guarda directo). */
export function armarPedido(p: EntradaPedido): Pedido {
  const ahora = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const destino = p.cancha.trim() || (p.esCancha ? "Cancha 1" : "Mostrador");
  return {
    id: uid("ped"),
    codigo: codigoPedido(),
    creado: ahora.toISOString(),
    fecha: `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`,
    hora: `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`,
    cancha: destino,
    esCancha: p.esCancha,
    cliente: p.cliente.trim() || destino,
    telefono: p.telefono?.trim() || undefined,
    socioId: p.socioId ?? null,
    items: p.items.filter((i) => i.cantidad > 0),
    notas: p.notas?.trim() || undefined,
    estado: "nuevo",
    origen: p.origen,
    total: totalItems(p.items),
    historial: [{ estado: "nuevo", fecha: ahora.toISOString() }],
  };
}

export function crearPedido(setData: SetData, entrada: EntradaPedido): Pedido {
  const pedido = armarPedido(entrada);
  setData((d) => ({ ...d, pedidos: [pedido, ...(d.pedidos || [])] }));
  return pedido;
}

export function cambiarEstadoPedido(setData: SetData, id: string, estado: EstadoPedido) {
  setData((d) => ({
    ...d,
    pedidos: (d.pedidos || []).map((p) => (p.id === id ? { ...p, estado, historial: [...p.historial, { estado, fecha: new Date().toISOString() }] } : p)),
  }));
}

export function quitarPedido(setData: SetData, id: string) {
  setData((d) => ({ ...d, pedidos: (d.pedidos || []).filter((p) => p.id !== id) }));
}

/** Guarda un lugar frecuente que no es una cancha (Quincho, Mesa 4…) para elegirlo con un toque. */
export function agregarLugar(setData: SetData, nombre: string) {
  const n = nombre.trim();
  if (!n) return;
  setData((d) => {
    const c = pedidosConfig(d);
    if (c.lugares.some((l) => l.toLowerCase() === n.toLowerCase())) return d;
    return { ...d, pedidos_config: { ...c, lugares: [...c.lugares, n] } };
  });
}

export function quitarLugar(setData: SetData, nombre: string) {
  setData((d) => {
    const c = pedidosConfig(d);
    return { ...d, pedidos_config: { ...c, lugares: c.lugares.filter((l) => l !== nombre) } };
  });
}

/** Cobra el pedido: descuenta stock de cada producto y genera el ingreso en Caja. */
export function cobrarPedido(setData: SetData, data: AppData, id: string, metodo = "Efectivo"): string | null {
  const pedido = (data.pedidos || []).find((p) => p.id === id);
  if (!pedido) return "No encontré el pedido.";
  if (pedido.cobrado) return "Este pedido ya estaba cobrado.";
  const faltantes: string[] = [];
  for (const item of pedido.items) {
    if (item.servicio) continue;
    const enStock = (data.stock || []).find((s) => s.id === item.itemId || s.nombre === item.nombre);
    if (!enStock) { faltantes.push(item.nombre); continue; }
    if (enStock.cantidad < item.cantidad) faltantes.push(`${item.nombre} (quedan ${enStock.cantidad})`);
    registrarMovimientoStock(setData, {
      itemId: enStock.id, tipo: "venta", cantidad: item.cantidad,
      motivo: `Pedido ${pedido.codigo || pedido.id} · ${lugarLargo(pedido)}`, ref: pedido.id,
    });
  }
  const detalle = pedido.items.map((i) => `${i.nombre} x${i.cantidad}`).join(" + ");
  registrarCaja(setData, {
    fecha: pedido.fecha, tipo: "ingreso", concepto: `Pedido ${lugarLargo(pedido)} · ${detalle}`,
    categoria: "Cantina", monto: pedido.total, metodo, origen: "pedido", ref: pedido.id,
  });
  setData((d) => ({ ...d, pedidos: (d.pedidos || []).map((p) => (p.id === id ? { ...p, cobrado: true, metodo, estado: "entregado" } : p)) }));
  return faltantes.length ? `Pedido cobrado. Ojo con el stock de: ${faltantes.join(", ")}.` : null;
}

/* ------------------------------------------------------------------ */
/* Pedir desde el celular                                               */
/* ------------------------------------------------------------------ */
/** URL del menú digital que se codifica en el QR (de una cancha, o general si no se indica). */
export function urlMenuDigital(base: string, cancha?: string) {
  const url = new URL(base || (typeof window !== "undefined" ? window.location.href : "http://localhost"));
  url.search = "";
  url.hash = "";
  url.searchParams.set("pedido", "1");
  if (cancha) url.searchParams.set("cancha", cancha);
  return url.toString();
}

/** Dirección para escribir en el celular cuando el Gestor está abierto como «localhost». */
export function urlLanSugerida(cancha?: string) {
  const host = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const esLocal = host === "localhost" || host === "127.0.0.1";
  const base = esLocal ? "http://IP-DE-LA-PC:3000/" : `${window.location.protocol}//${host}:${window.location.port || "3000"}/`;
  return urlMenuDigital(base, cancha);
}

/**
 * Manda el pedido adonde lo va a ver el mostrador:
 *  · si hay servidor del club (Python en la red): lo agrega allá sin pisar nada más;
 *  · si no, lo guarda en ESTE equipo (sirve cuando el menú se abre en la tablet/PC del mostrador,
 *    que comparte el navegador con el Gestor) y avisa a las otras pestañas.
 */
export async function enviarPedidoCompartido(pedido: Pedido, base: AppData): Promise<ResultadoEnvio | "rechazado"> {
  const remoto = await enviarPedidoBackend(pedido);
  if (remoto === true) return "servidor";
  if (remoto === false) return "rechazado";
  try {
    const crudo = localStorage.getItem(VISOR_STORAGE_KEY);
    const actual: AppData = crudo ? JSON.parse(crudo) : base;
    const nuevo: AppData = { ...actual, pedidos: (actual.pedidos || []).some((p) => p.id === pedido.id) ? actual.pedidos : [pedido, ...(actual.pedidos || [])] };
    localStorage.setItem(VISOR_STORAGE_KEY, JSON.stringify(nuevo));
    if (typeof BroadcastChannel !== "undefined") { const bc = new BroadcastChannel(VISOR_CHANNEL_NAME); bc.postMessage({ tipo: "sync", payload: nuevo }); bc.close(); }
    return "este-equipo";
  } catch {
    return "rechazado";
  }
}

/** Estado del pedido leído de este equipo (seguimiento cuando no hay servidor). */
export function estadoPedidoLocal(id: string): { estado: string; cobrado: boolean } | null {
  try {
    const crudo = localStorage.getItem(VISOR_STORAGE_KEY);
    const p = (crudo ? (JSON.parse(crudo) as AppData).pedidos : [])?.find((x) => x.id === id);
    return p ? { estado: p.estado, cobrado: !!p.cobrado } : null;
  } catch {
    return null;
  }
}

/** Resumen en texto plano (para copiar o pasar a otro sistema). */
export function textoPedido(pedido: Pedido, club: string) {
  const lineas = pedido.items.map((i) => `• ${i.cantidad} x ${i.nombre} — $${(i.precio * i.cantidad).toLocaleString("es-AR")}`);
  return [
    `Pedido ${pedido.codigo || ""} · ${lugarLargo(pedido)}`.trim(),
    pedido.cliente && pedido.cliente !== lugarLargo(pedido) ? `Cliente: ${pedido.cliente}` : "",
    "", ...lineas,
    pedido.notas ? `\nNotas: ${pedido.notas}` : "",
    "", `Total: $${pedido.total.toLocaleString("es-AR")}`, `${club}`,
  ].filter((x) => x !== "").join("\n");
}

/** Campana generada con Web Audio: no necesita archivos ni internet. */
export function sonarCampana(veces = 2, audioPersonalizado?: string | null) {
  if (audioPersonalizado) {
    try {
      for (let i = 0; i < veces; i++) {
        const el = new Audio(audioPersonalizado);
        el.volume = 1;
        void el.play().catch(() => undefined);
        if (i < veces - 1) {
          /* pequeña pausa entre repeticiones sin bloquear */
          const espera = new Promise((r) => window.setTimeout(r, 900));
          void espera;
          break;
        }
      }
      return;
    } catch {
      /* si falla el audio personalizado, cae a la campana incluida */
    }
  }
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    const inicio = ctx.currentTime;
    for (let i = 0; i < veces; i++) {
      const t = inicio + i * 0.28;
      [880, 1320].forEach((f, k) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(k === 0 ? 0.32 : 0.12, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 0.55);
      });
    }
    window.setTimeout(() => void ctx.close(), 1400);
  } catch {
    /* si el navegador bloquea el audio, la notificación visual queda igual */
  }
}

/** Suena el aviso de pedidos respetando la configuración del club (campana incluida o audio personalizado). */
export function sonarPedido(data: AppData, veces = 2) {
  try {
    const s = (data.pedidos_config as { sonido?: { modo?: string; audio?: string | null } } | undefined)?.sonido;
    const custom = s?.modo === "custom" && s.audio ? s.audio : null;
    sonarCampana(veces, custom);
  } catch {
    sonarCampana(veces);
  }
}

/* ------------------------------------------------------------------ */
/* Reportes                                                             */
/* ------------------------------------------------------------------ */
export const pedidosPorDia = (data: AppData, fecha: string) => (data.pedidos || []).filter((p) => p.fecha === fecha);

export function productosMasPedidos(data: AppData, limite = 10) {
  const mapa = new Map<string, { nombre: string; cantidad: number; monto: number }>();
  for (const p of data.pedidos || []) {
    if (p.estado === "cancelado") continue;
    for (const i of p.items) {
      const prev = mapa.get(i.nombre) || { nombre: i.nombre, cantidad: 0, monto: 0 };
      mapa.set(i.nombre, { nombre: i.nombre, cantidad: prev.cantidad + i.cantidad, monto: prev.monto + i.precio * i.cantidad });
    }
  }
  return [...mapa.values()].sort((a, b) => b.cantidad - a.cantidad).slice(0, limite);
}

export function lugaresQueMasPiden(data: AppData, limite = 6) {
  const mapa = new Map<string, { lugar: string; pedidos: number; monto: number }>();
  for (const p of data.pedidos || []) {
    if (p.estado === "cancelado") continue;
    const k = lugarLargo(p);
    const prev = mapa.get(k) || { lugar: k, pedidos: 0, monto: 0 };
    mapa.set(k, { lugar: k, pedidos: prev.pedidos + 1, monto: prev.monto + p.total });
  }
  return [...mapa.values()].sort((a, b) => b.monto - a.monto).slice(0, limite);
}

export const recaudacionPedidos = (data: AppData, fecha: string) =>
  pedidosPorDia(data, fecha).filter((p) => p.estado !== "cancelado").reduce((n, p) => n + p.total, 0);
