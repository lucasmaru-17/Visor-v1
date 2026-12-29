import { useEffect, useState } from "react";
import type { AppData } from "./logic";
import { pedidosConfig } from "./pedidosConfig";

export interface InfoRed { ip: string; puerto: string; url: string }

/** Cachea la IP de red detectada del servidor para no pedirla en cada render. */
let cacheRed: InfoRed | null = null;
let pedidoRed: Promise<InfoRed | null> | null = null;

async function detectarRed(): Promise<InfoRed | null> {
  if (cacheRed) return cacheRed;
  if (!pedidoRed) {
    pedidoRed = fetch("/api/red", { headers: { Accept: "application/json" }, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j && j.ip) {
          cacheRed = { ip: String(j.ip), puerto: String(j.puerto || "3000"), url: String(j.url || `http://${j.ip}:${j.puerto || 3000}`) };
        }
        return cacheRed;
      })
      .catch(() => null);
  }
  return pedidoRed;
}

export function esHostLocal(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "0.0.0.0" || hostname === "";
}

/**
 * Base para los links/QR que se abren en otros equipos (celulares, TV).
 * Prioridad: 1) dirección configurada a mano (Pedidos → Página del cliente),
 * 2) el origen actual si ya es una IP/dominio real, 3) la IP de red detectada del servidor.
 */
export function useUrlRed(data: AppData): { base: string; esLocal: boolean; ip: string | null } {
  const config = pedidosConfig(data);
  const origen = typeof window !== "undefined" ? window.location : ({ hostname: "", origin: "http://localhost:3000", href: "http://localhost:3000/" } as Location);
  const manual = (config.urlRed || "").trim();
  const manualBase = manual ? (/^https?:\/\//i.test(manual) ? manual : `http://${manual}`) : "";
  const [detectada, setDetectada] = useState<InfoRed | null>(cacheRed);

  useEffect(() => {
    let vivo = true;
    if (!manualBase && esHostLocal(origen.hostname)) {
      void detectarRed().then((r) => { if (vivo && r) setDetectada(r); });
    }
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualBase, origen.hostname]);

  if (manualBase) return { base: manualBase, esLocal: esHostLocal(new URL(manualBase).hostname), ip: null };
  if (!esHostLocal(origen.hostname)) return { base: origen.origin, esLocal: false, ip: origen.hostname };
  if (detectada) return { base: detectada.url, esLocal: false, ip: detectada.ip };
  return { base: origen.origin, esLocal: true, ip: null };
}
