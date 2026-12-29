import type { Jugador, Pareja, Torneo } from "../lib/logic";
import { buscarJugador, nombreDeClave } from "../lib/players";
import { Avatar } from "./ui";

/** Lista de jugadores para resolver fotos y nombres (catálogo global + jugadores del torneo). */
export function jugadoresDe(torneo?: Torneo, catalogo?: Jugador[]): Jugador[] {
  const vistos = new Set<string>();
  const lista: Jugador[] = [];
  for (const j of [...(catalogo || []), ...(torneo?.jugadores || [])]) {
    if (!j || vistos.has(j.id)) continue;
    vistos.add(j.id);
    lista.push(j);
  }
  return lista;
}

export function JugadorFoto({ jugadores, clave, size = 36, ring }: { jugadores: Jugador[]; clave: string; size?: number; ring?: string }) {
  const j = buscarJugador(jugadores, clave);
  const nombre = nombreDeClave(jugadores, clave);
  return (
    <span className="inline-flex shrink-0 rounded-full" style={ring ? { boxShadow: `0 0 0 2px ${ring}` } : undefined} title={nombre}>
      <Avatar nombre={nombre} foto={j?.foto || null} size={size} />
    </span>
  );
}

export function ParejaFotos({ jugadores, pareja, size = 34, overlap = true }: { jugadores: Jugador[]; pareja: Pick<Pareja, "jugador1" | "jugador2">; size?: number; overlap?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 items-center ${overlap ? "-space-x-2.5" : "gap-1.5"}`}>
      <JugadorFoto jugadores={jugadores} clave={pareja.jugador1} size={size} ring="#0b1220" />
      <JugadorFoto jugadores={jugadores} clave={pareja.jugador2} size={size} ring="#0b1220" />
    </span>
  );
}
