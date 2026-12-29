import { useState } from "react";
import { MapPin } from "lucide-react";

/**
 * Elegir qué canchas se ven en Agenda y Reservas: todas, una o varias.
 * Sin ninguna elegida (o si las elegidas ya no existen) se ven todas.
 */
export function useFiltroCanchas(disponibles: string[], estado?: [string[], (c: string[]) => void]) {
  const propio = useState<string[]>([]);
  const [elegidas, setElegidas] = estado || propio;
  const activas = disponibles.filter((c) => elegidas.includes(c));
  const todas = activas.length === 0;
  return {
    todas,
    visibles: todas ? disponibles : activas,
    ver: (cancha: string) => todas || activas.includes(cancha),
    verTodas: () => setElegidas([]),
    alternar: (cancha: string) => {
      const nuevas = activas.includes(cancha) ? activas.filter((c) => c !== cancha) : [...activas, cancha];
      setElegidas(nuevas.length === disponibles.length ? [] : nuevas);
    },
  };
}

const boton = (activo: boolean) => `inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-black transition ${activo ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"}`;

export function BotonesCanchas({ canchas, filtro }: { canchas: string[]; filtro: ReturnType<typeof useFiltroCanchas> }) {
  if (canchas.length < 2) return null;
  return (
    <div role="group" aria-label="Canchas a mostrar" className="flex flex-wrap items-center gap-2">
      <button type="button" aria-pressed={filtro.todas} onClick={filtro.verTodas} className={boton(filtro.todas)}>Todas las canchas</button>
      {canchas.map((c) => {
        const activo = !filtro.todas && filtro.ver(c);
        return <button key={c} type="button" aria-pressed={activo} onClick={() => filtro.alternar(c)} className={boton(activo)}><MapPin size={13} /> {c}</button>;
      })}
    </div>
  );
}
