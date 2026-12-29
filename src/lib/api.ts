import type { AppData } from "./logic";

/**
 * Puente opcional con el backend Python (FastAPI).
 *
 * - Si la app se sirve desde `python/main.py` (o hay un backend en el mismo
 *   origen), `GET /api/state` devuelve el estado completo y cada cambio se
 *   guarda con `PUT /api/state`.
 * - Si no hay backend, la app sigue funcionando en modo local con localStorage.
 */
const API_STATE = "/api/state";

export type ModoBackend = "checking" | "python" | "local";

export async function obtenerEstadoBackend(): Promise<AppData | null> {
  try {
    const respuesta = await fetch(API_STATE, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!respuesta.ok) return null;
    const tipo = respuesta.headers.get("content-type") || "";
    if (!tipo.includes("application/json")) return null;
    const datos = await respuesta.json();
    if (!datos || typeof datos !== "object" || !Array.isArray((datos as AppData).torneos)) return null;
    return datos as AppData;
  } catch {
    return null;
  }
}

export async function guardarEstadoBackend(data: AppData): Promise<boolean> {
  try {
    const respuesta = await fetch(API_STATE, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(data),
    });
    return respuesta.ok;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Pedidos desde el celular del cliente                                 */
/* ------------------------------------------------------------------ */
export type ResultadoEnvio = "servidor" | "este-equipo";

/**
 * Manda un pedido al servidor del club SIN reescribir el estado completo:
 *  1. `POST /api/pedidos` (el servidor lo agrega de forma atómica y recalcula precios con su stock).
 *  2. Si el servidor es una versión anterior sin ese endpoint: lee el estado, suma el pedido y lo guarda.
 * Devuelve `null` si no hay servidor (el llamador lo guarda en este equipo).
 */
export async function enviarPedidoBackend(pedido: unknown): Promise<boolean | null> {
  try {
    const r = await fetch("/api/pedidos", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(pedido) });
    if (r.ok) return true;
    if (r.status !== 404 && r.status !== 405) return false; // el servidor lo rechazó (p. ej. productos inválidos)
  } catch { return null; }
  const estado = await obtenerEstadoBackend();
  if (!estado) return null;
  const p = pedido as { id: string };
  const yaEsta = (estado.pedidos || []).some((x) => x.id === p.id);
  const nuevo = { ...estado, pedidos: yaEsta ? estado.pedidos : [pedido as NonNullable<AppData["pedidos"]>[number], ...(estado.pedidos || [])] };
  return guardarEstadoBackend(nuevo as AppData);
}

/** Estado de un pedido para el seguimiento en el celular. */
export async function consultarPedidoBackend(id: string): Promise<{ estado: string; cobrado: boolean } | null> {
  try {
    const r = await fetch(`/api/pedidos/${encodeURIComponent(id)}`, { headers: { Accept: "application/json" }, cache: "no-store" });
    if (r.ok) { const j = await r.json(); return { estado: String(j.estado), cobrado: !!j.cobrado }; }
    if (r.status !== 404 && r.status !== 405) return null;
  } catch { return null; }
  const estado = await obtenerEstadoBackend();
  const p = estado?.pedidos?.find((x) => x.id === id);
  return p ? { estado: p.estado, cobrado: !!p.cobrado } : null;
}
