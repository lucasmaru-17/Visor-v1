import type { AppData } from "./logic";
import type { PedidosConfig, SonidoPedido } from "./tipos";

/** Módulo liviano (sin dependencias del resto) para poder usarlo al normalizar los datos. */
export const LUGARES_POR_DEFECTO = ["Mostrador", "Para llevar", "Cantina"];

export const SONIDO_POR_DEFECTO: SonidoPedido = { modo: "default", audio: null, nombre: "" };

export function sonidoPedido(data: AppData): SonidoPedido {
  const c = data.pedidos_config as Partial<PedidosConfig> | undefined;
  const s = c?.sonido;
  if (!s || (s.modo !== "default" && s.modo !== "custom")) return { ...SONIDO_POR_DEFECTO };
  if (s.modo === "custom" && !s.audio) return { ...SONIDO_POR_DEFECTO };
  return { modo: s.modo, audio: s.audio || null, nombre: s.nombre || "" };
}

export function pedidosConfig(data: AppData): PedidosConfig {
  const c = data.pedidos_config as Partial<PedidosConfig> | undefined;
  const lugares = (c?.lugares || []).map((l) => String(l).trim()).filter(Boolean);
  return {
    lugares: lugares.length ? lugares : LUGARES_POR_DEFECTO,
    recordatorio: Math.max(0, Number(c?.recordatorio) || 0),
    urlRed: String(c?.urlRed || "").trim(),
    sonido: c?.sonido && typeof c.sonido === "object" ? c.sonido : { ...SONIDO_POR_DEFECTO },
  };
}
