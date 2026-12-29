import type { AppData, EstadoTanteador, Jugador, Partido, SetScore, Torneo } from "./logic";
import { guardarPartido } from "./competition";
import { nombreTanteadorDeClave } from "./players";

export interface ResultadoSyncTanteador {
  estado: EstadoTanteador;
  mensaje: string;
  court: number | null;
  url: string;
}

export function obtenerUrlTanteador(data?: Pick<AppData, "club">, torneo?: Pick<Torneo, "configuracion">): string {
  return String(data?.club?.tanteador_url ?? torneo?.configuracion?.tanteador_url ?? "http://localhost:8000");
}

/** Actualiza la URL del tanteador de forma global para todo el sistema (club, todos los torneos y desafíos). */
export function actualizarUrlTanteadorGlobal(
  setData: React.Dispatch<React.SetStateAction<AppData>>,
  url: string
) {
  setData((d) => ({
    ...d,
    club: { ...d.club, tanteador_url: url },
    torneos: d.torneos.map((t) => ({
      ...t,
      configuracion: { ...t.configuracion, tanteador_url: url },
    })),
  }));
}

export function extraerNumeroCancha(cancha?: string): number | null {
  const m = String(cancha || "").match(/\d+/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}

export function normalizarUrlTanteador(url?: string): string {
  const limpio = String(url || "").trim();
  if (!limpio) return "";
  const conProto = /^https?:\/\//i.test(limpio) ? limpio : `http://${limpio}`;
  return conProto.replace(/\/+$/, "");
}

function dividirPareja(texto: string): [string, string] {
  const partes = texto.split("/").map((x) => x.trim()).filter(Boolean);
  return [partes[0] || texto, partes[1] || ""];
}

export function construirPayloadTanteador(torneo: Torneo, partido: Partido, catalogo?: Jugador[]) {
  const pa = torneo.parejas.find((p) => p.id === partido.pareja_a);
  const pb = torneo.parejas.find((p) => p.id === partido.pareja_b);
  const jugadores = catalogo && catalogo.length ? catalogo : torneo.jugadores || [];
  // Al tanteador solo se envía el nombre (o el apodo si está activado), nunca "nombre apellido".
  const corto = (clave: string) => nombreTanteadorDeClave(jugadores, clave);
  const [a1, a2] = (pa ? [pa.jugador1 || "", pa.jugador2 || ""] : dividirPareja(partido.pareja_a_label || partido.pareja_a || "")).map(corto);
  const [b1, b2] = (pb ? [pb.jugador1 || "", pb.jugador2 || ""] : dividirPareja(partido.pareja_b_label || partido.pareja_b || "")).map(corto);
  const invertido = !!partido.invertir_tanteador;
  const t1: [string, string] = invertido ? [b1, b2] : [a1, a2];
  const t2: [string, string] = invertido ? [a1, a2] : [b1, b2];
  return {
    "name-t1p1": t1[0],
    "name-t1p2": t1[1],
    "name-t2p1": t2[0],
    "name-t2p2": t2[1],
    t1: pa ? pa.nombre : partido.pareja_a_label || partido.pareja_a,
    t2: pb ? pb.nombre : partido.pareja_b_label || partido.pareja_b,
    invertir_tanteador: invertido,
  };
}

export function debeSincronizarTanteador(anterior: Partido | undefined, siguiente: Partido): boolean {
  if (siguiente.estado !== "en_juego") return false;
  if (!anterior) return true;
  return (
    anterior.estado !== "en_juego" ||
    anterior.cancha !== siguiente.cancha ||
    !!anterior.invertir_tanteador !== !!siguiente.invertir_tanteador
  );
}

/** Equivalente a sincronizar_nombres_tanteador() en Servidor.py (POST /api/state) */
export async function sincronizarPartidoTanteador(
  torneo: Torneo,
  partido: Partido,
  urlOverride?: string
): Promise<ResultadoSyncTanteador> {
  const baseUrl = normalizarUrlTanteador(urlOverride ?? torneo.configuracion.tanteador_url ?? "http://localhost:8000");
  if (!baseUrl) {
    return {
      estado: "sin-enviar",
      mensaje: "No hay URL de tanteador configurada. Configurala en Configuración.",
      court: null,
      url: "",
    };
  }
  const court = extraerNumeroCancha(partido.cancha);
  if (court === null) {
    return {
      estado: "error",
      mensaje: `La cancha "${partido.cancha || "sin asignar"}" no tiene número (1 a 10). Asigná una cancha numerada para enviar al tanteador.`,
      court: null,
      url: `${baseUrl}/api/state`,
    };
  }
  const nombres = construirPayloadTanteador(torneo, partido);
  const url = `${baseUrl}/api/state`;
  const payload = { ...nombres, court_id: court };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!resp.ok) {
      return {
        estado: "error",
        mensaje: `El tanteador respondió HTTP ${resp.status} en Cancha ${court}. El partido quedó en juego en modo local.`,
        court,
        url,
      };
    }
    const lado = partido.invertir_tanteador ? " (lados invertidos)" : "";
    return {
      estado: "enviado",
      mensaje: `Tanteador sincronizado en Cancha ${court}${lado}: ${nombres["name-t1p1"]}/${nombres["name-t1p2"]} vs ${nombres["name-t2p1"]}/${nombres["name-t2p2"]}.`,
      court,
      url,
    };
  } catch {
    return {
      estado: "simulado",
      mensaje: `No se pudo contactar ${url} (Cancha ${court}). Partido puesto en juego en modo local.`,
      court,
      url,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Lee los sets actuales del tanteador para cualquier cancha (Partidos o Desafíos) */
export async function leerResultadoTanteadorCancha(
  urlRaw: string,
  cancha: string,
  invertido: boolean
): Promise<{ ok: true; sets: SetScore[]; matchOver: boolean; court: number } | { ok: false; mensaje: string }> {
  const baseUrl = normalizarUrlTanteador(urlRaw || "http://localhost:8000");
  if (!baseUrl) return { ok: false, mensaje: "No hay URL del tanteador configurada." };
  const court = extraerNumeroCancha(cancha);
  if (!court) return { ok: false, mensaje: "El partido no tiene una cancha con número (1 a 10)." };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const resp = await fetch(`${baseUrl}/api/state?court=${court}`, { signal: controller.signal });
    if (!resp.ok) return { ok: false, mensaje: `El tanteador respondió HTTP ${resp.status}.` };
    const st = await resp.json();
    const ladoA = invertido ? st.t2 : st.t1;
    const ladoB = invertido ? st.t1 : st.t2;
    const cur = Number(st.currentSet || 0);
    const over = st.matchOver === true;
    const hasta = over ? cur + 1 : cur;
    const sets: SetScore[] = [];
    for (let i = 0; i < hasta; i++) {
      const ga = Number(ladoA?.sets?.[i] || 0);
      const gb = Number(ladoB?.sets?.[i] || 0);
      if (ga > 0 || gb > 0) sets.push({ set: sets.length + 1, games_a: ga, games_b: gb });
    }
    if (!over) {
      const ga = Number(ladoA?.sets?.[cur] || 0);
      const gb = Number(ladoB?.sets?.[cur] || 0);
      if (ga > 0 || gb > 0) sets.push({ set: sets.length + 1, games_a: ga, games_b: gb });
    }
    if (!sets.length) return { ok: false, mensaje: "El tanteador todavía no tiene sets cargados." };
    return { ok: true, sets, matchOver: over, court };
  } catch {
    return { ok: false, mensaje: `No se pudo leer el tanteador en ${baseUrl}/api/state?court=${court}.` };
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Equivalente a resultadoAutomatico() en tabs/partidos.html */
export async function leerResultadoTanteador(
  torneo: Torneo,
  partido: Partido,
  urlOverride?: string
) {
  return leerResultadoTanteadorCancha(
    urlOverride ?? torneo.configuracion.tanteador_url ?? "http://localhost:8000",
    partido.cancha,
    !!partido.invertir_tanteador
  );
}

/** Reinicia el tanteador de cualquier cancha a 0 (POST /api/press con la tecla de reset) */
export async function reiniciarTanteadorPorCancha(
  urlRaw: string,
  cancha: string
): Promise<{ ok: boolean; mensaje: string }> {
  const baseUrl = normalizarUrlTanteador(urlRaw || "http://localhost:8000");
  if (!baseUrl) return { ok: false, mensaje: "No hay URL del tanteador configurada." };
  const court = extraerNumeroCancha(cancha);
  if (!court) return { ok: false, mensaje: "El partido no tiene una cancha con número (1 a 10)." };
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 2500);
  try {
    const stResp = await fetch(`${baseUrl}/api/state?court=${court}`, { signal: controller.signal });
    const st = stResp.ok ? await stResp.json() : {};
    const key = st?.keys?.res || "r";
    const pressResp = await fetch(`${baseUrl}/api/press`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ court_id: court, key }),
      signal: controller.signal,
    });
    if (!pressResp.ok) return { ok: false, mensaje: `El tanteador respondió HTTP ${pressResp.status} al reiniciar.` };
    return { ok: true, mensaje: `Tanteador de la cancha ${court} reiniciado a 0.` };
  } catch {
    return { ok: false, mensaje: `No se pudo contactar ${baseUrl} para reiniciar la cancha ${court}.` };
  } finally {
    window.clearTimeout(timeout);
  }
}

/** Equivalente a reiniciarTanteador() en tabs/partidos.html */
export async function reiniciarTanteadorCancha(
  torneo: Torneo,
  partido: Partido,
  urlOverride?: string
): Promise<{ ok: boolean; mensaje: string }> {
  return reiniciarTanteadorPorCancha(
    urlOverride ?? torneo.configuracion.tanteador_url ?? "http://localhost:8000",
    partido.cancha
  );
}

/** Guarda un partido y, si pasa a en_juego o cambia cancha/invertir mientras está en juego, sincroniza con el tanteador. */
export async function guardarPartidoConTanteador(
  setData: React.Dispatch<React.SetStateAction<AppData>>,
  torneo: Torneo,
  anterior: Partido | undefined,
  siguiente: Partido,
  onSync?: (res: ResultadoSyncTanteador) => void,
  urlOverride?: string
) {
  setData((d) => ({
    ...d,
    torneos: d.torneos.map((t) => (t.id === torneo.id ? guardarPartido(t, siguiente) : t)),
  }));
  if (debeSincronizarTanteador(anterior, siguiente)) {
    const url = urlOverride ?? torneo.configuracion.tanteador_url ?? "http://localhost:8000";
    // Al ponerse en juego, el tanteador de la cancha se reinicia a 0 automáticamente.
    const entraEnJuego = !anterior || anterior.estado !== "en_juego" || anterior.cancha !== siguiente.cancha;
    let prefijo = "";
    if (entraEnJuego) {
      const reset = await reiniciarTanteadorPorCancha(url, siguiente.cancha);
      if (reset.ok) prefijo = "Marcador reiniciado a 0. ";
    }
    const sync = await sincronizarPartidoTanteador(torneo, siguiente, urlOverride);
    const res = { ...sync, mensaje: `${prefijo}${sync.mensaje}` };
    setData((d) => ({
      ...d,
      torneos: d.torneos.map((t) =>
        t.id === torneo.id
          ? {
              ...t,
              partidos: t.partidos.map((p) =>
                p.id === siguiente.id
                  ? { ...p, tanteador_estado: res.estado, tanteador_mensaje: res.mensaje }
                  : p
              ),
            }
          : t
      ),
    }));
    onSync?.(res);
  }
}
