import { useMemo, useState } from "react";
import { Swords, Users, Handshake, ArrowRightLeft } from "lucide-react";
import type { AppData } from "../lib/logic";
import { nombreCompleto } from "../lib/players";
import { Avatar, Card, Empty, inputCls } from "./ui";
import { Pill } from "./comunes";
import * as comp from "../lib/competicion";

/** Comparador cara a cara entre dos jugadores o dos parejas (solapa del Histórico). */
export default function CaraACaraPanel({ data }: { data: AppData }) {
  const [modo, setModo] = useState<"jugadores" | "parejas">("jugadores");
  const [a1, setA1] = useState("");
  const [a2, setA2] = useState("");
  const [b1, setB1] = useState("");
  const [b2, setB2] = useState("");
  const catalogo = useMemo(() => [...data.jugadores_catalogo].sort((x, y) => nombreCompleto(x).localeCompare(nombreCompleto(y))), [data.jugadores_catalogo]);
  const nombres = catalogo.map((j) => nombreCompleto(j));

  const ladoA = modo === "jugadores" ? [a1].filter(Boolean) : [a1, a2].filter(Boolean);
  const ladoB = modo === "jugadores" ? [b1].filter(Boolean) : [b1, b2].filter(Boolean);
  const completo = (modo === "jugadores" && a1 && b1 && a1 !== b1) || (modo === "parejas" && a1 && a2 && b1 && b2 && a1 !== a2 && b1 !== b2 && new Set([a1, a2]).size === 2 && (a1 !== b1 || a2 !== b2));
  const resultado = useMemo(() => (completo ? comp.caraACara(data, ladoA, ladoB) : null), [data, completo, a1, a2, b1, b2, modo]);
  const pct = resultado && resultado.rivales.pj ? Math.round((resultado.rivales.victoriasA / resultado.rivales.pj) * 100) : 50;

  const selector = (valor: string, set: (v: string) => void, etiqueta: string, excluir: string[] = []) => (
    <select aria-label={etiqueta} value={valor} onChange={(e) => set(e.target.value)} className={inputCls}>
      <option value="">{etiqueta}…</option>
      {nombres.filter((n) => !excluir.includes(n)).map((n) => <option key={n} value={n}>{n}</option>)}
    </select>
  );

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><ArrowRightLeft size={18} className="text-lime-400" /> Cara a cara</h3>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">Compará dos jugadores o dos parejas: cuántas veces se enfrentaron, quién ganó y, si son parejas, cómo les fue jugando juntos. Incluye torneos y desafíos.</p>
          </div>
          <div className="flex gap-2 rounded-2xl border border-slate-800 bg-slate-950 p-2">
            <button onClick={() => setModo("jugadores")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${modo === "jugadores" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Users size={15} /> Jugadores</button>
            <button onClick={() => setModo("parejas")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${modo === "parejas" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Handshake size={15} /> Parejas</button>
          </div>
        </div>

        <div className={`mt-4 grid gap-3 ${modo === "parejas" ? "md:grid-cols-2" : "sm:grid-cols-2"}`}>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{modo === "jugadores" ? "Jugador A" : "Pareja A"}</p>
            <div className="mt-2 space-y-2">
              {selector(a1, setA1, modo === "jugadores" ? "Elegir jugador A" : "Jugador A1")}
              {modo === "parejas" && selector(a2, setA2, "Jugador A2", [a1])}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">{modo === "jugadores" ? "Jugador B" : "Pareja B"}</p>
            <div className="mt-2 space-y-2">
              {selector(b1, setB1, modo === "jugadores" ? "Elegir jugador B" : "Jugador B1")}
              {modo === "parejas" && selector(b2, setB2, "Jugador B2", [b1])}
            </div>
          </div>
        </div>
        {modo === "jugadores" && a1 && b1 && a1 === b1 && <p className="mt-3 text-sm text-amber-300">Elegí dos jugadores distintos para comparar.</p>}
        {modo === "parejas" && ((a1 && a2 && a1 === a2) || (b1 && b2 && b1 === b2)) && <p className="mt-3 text-sm text-amber-300">Los dos jugadores de una misma pareja deben ser distintos.</p>}
      </Card>

      {!resultado ? (
        <Empty icon={<Swords size={28} />} title="Elegí a los protagonistas" desc={modo === "jugadores" ? "Seleccioná dos jugadores para ver su historial de enfrentamientos." : "Seleccioná los cuatro jugadores que forman las dos parejas a comparar."} />
      ) : (
        <>
          <Card className="p-5">
            <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar nombre={ladoA.join(" y ")} size={48} />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-black text-white">{ladoA.join(" / ")}</p>
                  <p className="text-xs text-slate-400">{modo === "jugadores" ? "Jugador A" : "Pareja A"}</p>
                </div>
              </div>
              <div className="text-center">
                <p className="font-display text-4xl font-black leading-none text-white">{resultado.rivales.victoriasA}<span className="text-slate-600">–</span>{resultado.rivales.victoriasB}</p>
                <p className="mt-1 text-[11px] font-bold uppercase tracking-widest text-slate-500">{resultado.rivales.pj} enfrentamiento{resultado.rivales.pj === 1 ? "" : "s"}</p>
              </div>
              <div className="flex min-w-0 items-center gap-3 sm:flex-row-reverse sm:text-right">
                <Avatar nombre={ladoB.join(" y ")} size={48} />
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-black text-white">{ladoB.join(" / ")}</p>
                  <p className="text-xs text-slate-400">{modo === "jugadores" ? "Jugador B" : "Pareja B"}</p>
                </div>
              </div>
            </div>
            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-800">
              <div className="bg-lime-400" style={{ width: `${pct}%` }} />
              <div className="bg-sky-400" style={{ width: `${100 - pct}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-[11px] font-bold text-slate-400"><span>{pct}% de victorias</span><span>{100 - pct}% de victorias</span></div>
            {resultado.rivales.sinResultado > 0 && <p className="mt-2 text-xs text-slate-500">{resultado.rivales.sinResultado} partido{resultado.rivales.sinResultado === 1 ? "" : "s"} sin resultado cargado.</p>}
          </Card>

          {resultado.companeros && (
            <Card className="p-5">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Handshake size={17} className="text-lime-400" /> Jugando juntos</h3>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl bg-slate-950 p-3"><p className="font-display text-2xl font-black text-white">{resultado.companeros.pj}</p><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Partidos</p></div>
                <div className="rounded-2xl bg-slate-950 p-3"><p className="font-display text-2xl font-black text-lime-400">{resultado.companeros.ganados}</p><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Ganados</p></div>
                <div className="rounded-2xl bg-slate-950 p-3"><p className="font-display text-2xl font-black text-rose-400">{resultado.companeros.perdidos}</p><p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Perdidos</p></div>
              </div>
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
              <h3 className="font-display font-bold text-white">Partidos entre ellos</h3>
              <Pill tono="slate">{resultado.partidos.length} partido{resultado.partidos.length === 1 ? "" : "s"}</Pill>
            </div>
            {resultado.partidos.length === 0 ? (
              <div className="p-8"><Empty icon={<Swords size={28} />} title="No se enfrentaron todavía" desc="Cuando jueguen un partido (o desafío) uno contra el otro, va a aparecer acá." /></div>
            ) : (
              <ul className="divide-y divide-slate-800">
                {resultado.partidos.map((p, i) => {
                  const ganoA = (p.a.some((c) => ladoA.includes(c) || ladoA.some((n) => c.toLowerCase().includes(n.toLowerCase()))) && p.ganador === "a");
                  const ganoB = !ganoA && p.ganador !== null;
                  return (
                    <li key={`${p.fecha}-${i}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-white">{p.a.join(" / ")} <span className="text-slate-500">vs</span> {p.b.join(" / ")}</p>
                        <p className="truncate text-[11px] text-slate-500">{p.fuente} · {p.fecha ? new Date(`${p.fecha.slice(0, 10)}T12:00:00`).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" }) : "—"}</p>
                      </div>
                      <span className="font-mono2 text-xs font-bold text-slate-300">{p.marcador || "Sin marcador"}</span>
                      {p.ganador === null ? <Pill tono="slate">Sin resultado</Pill> : <Pill tono={ganoA ? "lime" : ganoB ? "sky" : "slate"}>Ganó {p.ganador === "a" ? p.a.join(" / ") : p.b.join(" / ")}</Pill>}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
