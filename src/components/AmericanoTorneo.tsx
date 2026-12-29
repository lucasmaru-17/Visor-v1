import { useMemo } from "react";
import { Shuffle, Trophy, Clock, MapPin, ArrowRight, Users, Crown, MoveRight } from "lucide-react";
import type { Torneo } from "../lib/logic";
import { fmtFecha } from "../lib/logic";
import { jugadoresDeTorneo, rondasAmericanoTorneo, tablaAmericanoTorneo } from "../lib/competicion";
import { Avatar, Card, Empty, StatCard } from "./ui";
import { cn } from "../utils/cn";

/**
 * Vista del torneo con formato AMERICANO: tabla individual (puntos/games a favor)
 * y el detalle ronda por ronda con quiénes juegan cada partido.
 */
export default function AmericanoTorneo({ torneo, go, compacto = false }: { torneo: Torneo; go?: (v: string) => void; compacto?: boolean }) {
  const rondas = useMemo(() => rondasAmericanoTorneo(torneo), [torneo]);
  const tabla = useMemo(() => tablaAmericanoTorneo(torneo), [torneo]);
  const jugadores = useMemo(() => jugadoresDeTorneo(torneo), [torneo]);
  const totalPartidos = rondas.reduce((n, r) => n + r.partidos.length, 0);
  const finalizados = rondas.reduce((n, r) => n + r.partidos.filter((p) => p.estado === "finalizado").length, 0);
  const enJuego = rondas.reduce((n, r) => n + r.partidos.filter((p) => p.estado === "en_juego").length, 0);
  const conResultado = tabla.filter((f) => f.pj > 0).length;

  return (
    <div className="space-y-5">
      {!compacto && <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><Shuffle className="text-lime-400" size={25} /> Americano · {torneo.nombre}</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Las parejas rotan en cada ronda, todos juegan con todos y el puntaje es individual. Los resultados se cargan en <strong className="text-slate-200">Resultados</strong> (o en Partidos): cada set vale como marcador de puntos (por ejemplo 5–3).</p>
        </div>
        {go && <button onClick={() => go("resultados")} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><ArrowRight size={14} /> Cargar resultados</button>}
      </div>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Jugadores" value={jugadores.length} sub="Anotados en el americano" />
        <StatCard label="Rondas" value={rondas.length} sub={`${totalPartidos} partidos en total`} accent="#38bdf8" />
        <StatCard label="Finalizados" value={`${finalizados}/${totalPartidos}`} sub={`${enJuego} en juego`} accent="#fbbf24" />
        <StatCard label="Con puntaje" value={conResultado} sub={`de ${tabla.length} jugadores`} accent="#a78bfa" />
      </div>

      {rondas.length === 0 && (
        <Empty
          icon={<Shuffle size={28} />}
          title="Todavía no hay rondas del americano"
          desc="Andá a Formato, elegí «Americano (parejas rotativas)», indicá cuántas rondas y canchas, y generá el fixture: acá vas a ver quiénes juegan en cada ronda."
          action={go ? <button onClick={() => go("formato")} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><MoveRight size={14} /> Ir a Formato</button> : undefined}
        />
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {rondas.map((r) => {
            const completa = r.partidos.every((p) => p.estado === "finalizado");
            const enCurso = r.partidos.some((p) => p.estado === "en_juego" || p.estado === "finalizado") && !completa;
            return (
              <Card key={r.ronda} className={`p-4 ${enCurso ? "border-lime-400/50" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 font-display text-lg font-black text-white">
                    {r.ronda}
                    {completa && <span className="rounded-full bg-lime-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-lime-300">Completa</span>}
                    {enCurso && <span className="rounded-full bg-amber-400/20 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-amber-300">En curso</span>}
                  </h3>
                  <span className="text-xs font-bold text-slate-400">{r.partidos.length} cancha{r.partidos.length === 1 ? "" : "s"} · {r.partidos.length * 4} jugadores</span>
                </div>
                <div className="mt-3 grid gap-3 lg:grid-cols-2">
                  {r.partidos.map((p) => {
                    const parejaA = String(p.pareja_a_label || p.pareja_a || "").split("/").map((x) => x.trim()).filter(Boolean);
                    const parejaB = String(p.pareja_b_label || p.pareja_b || "").split("/").map((x) => x.trim()).filter(Boolean);
                    const ptsA = p.sets?.reduce((n, s) => n + (Number(s.games_a) || 0), 0) || 0;
                    const ptsB = p.sets?.reduce((n, s) => n + (Number(s.games_b) || 0), 0) || 0;
                    const jugado = p.estado === "finalizado" && p.sets?.length;
                    const ganoA = jugado && ptsA > ptsB;
                    const ganoB = jugado && ptsB > ptsA;
                    return (
                      <div key={p.id} className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3">
                        <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-400">
                          <span className="inline-flex items-center gap-1"><MapPin size={11} /> {p.cancha || "Cancha"}</span>
                          {p.horario && <span className="inline-flex items-center gap-1"><Clock size={11} /> {fmtFecha(p.horario)}</span>}
                          {jugado ? <span className="ml-auto rounded-full bg-slate-800 px-2 py-0.5 text-white">{ptsA}–{ptsB}</span> : <span className="ml-auto text-slate-500">{p.estado === "en_juego" ? "En juego" : "Sin jugar"}</span>}
                        </div>
                        <div className="space-y-2">
                          {[{ nombres: parejaA, pts: ptsA, gano: ganoA, lado: "A" }, { nombres: parejaB, pts: ptsB, gano: ganoB, lado: "B" }].map((eq) => (
                            <div key={eq.lado} className={cn("flex items-center gap-2 rounded-xl px-2.5 py-2", eq.gano ? "bg-lime-400/15" : "bg-slate-900/70")}>
                              <span className={cn("w-4 shrink-0 text-center font-display text-xs font-black", eq.gano ? "text-lime-300" : "text-slate-500")}>{eq.lado}</span>
                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                                {eq.nombres.length ? eq.nombres.map((n) => (
                                  <span key={n} className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/80 px-2 py-1 text-xs font-bold text-white">
                                    <Avatar nombre={n} size={18} /> {n}
                                  </span>
                                )) : <span className="text-xs text-slate-500">A definir</span>}
                              </div>
                              {jugado && <span className={cn("font-display text-lg font-black", eq.gano ? "text-lime-300" : "text-slate-300")}>{eq.pts}</span>}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>

        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="border-b border-slate-800 p-4">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Trophy size={17} className="text-amber-400" /> Tabla individual</h3>
              <p className="mt-1 text-xs text-slate-500">Cada punto que suma tu pareja cuenta para tu puntaje individual. Se ordena por partidos ganados y diferencia.</p>
            </div>
            {tabla.length === 0 ? (
              <p className="p-6 text-sm text-slate-400">Cargá resultados de las rondas para ver la tabla individual.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[360px] text-sm">
                  <thead><tr className="bg-slate-950 text-left text-[10px] uppercase tracking-wider text-slate-400"><th className="px-3 py-2">#</th><th className="px-3 py-2">Jugador</th><th className="px-3 py-2 text-center">PJ</th><th className="px-3 py-2 text-center">Gan.</th><th className="px-3 py-2 text-center">A favor</th><th className="px-3 py-2 text-center">Dif.</th></tr></thead>
                  <tbody>
                    {tabla.map((f, i) => (
                      <tr key={f.jugador} className={cn("border-t border-slate-800", i === 0 && f.pj > 0 && "bg-lime-400/10")}>
                        <td className="px-3 py-2.5"><span className={cn("flex h-7 w-7 items-center justify-center rounded-lg font-display font-black", i === 0 && f.pj > 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300")}>{i === 0 && f.pj > 0 ? <Crown size={13} /> : i + 1}</span></td>
                        <td className="px-3 py-2.5"><span className="flex items-center gap-2 font-bold text-white"><Avatar nombre={f.jugador} size={24} /> <span className="truncate">{f.jugador}</span></span></td>
                        <td className="px-3 py-2.5 text-center text-slate-300">{f.pj}</td>
                        <td className="px-3 py-2.5 text-center font-bold text-lime-400">{f.ganados}</td>
                        <td className="px-3 py-2.5 text-center text-slate-300">{f.favor}</td>
                        <td className={cn("px-3 py-2.5 text-center font-bold", f.diferencia > 0 ? "text-lime-400" : f.diferencia < 0 ? "text-rose-400" : "text-slate-400")}>{f.diferencia > 0 ? "+" : ""}{f.diferencia}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Users size={17} className="text-sky-400" /> Jugadores del americano</h3>
            {jugadores.length === 0 ? <p className="mt-2 text-sm text-slate-400">El torneo no tiene jugadores cargados.</p> : (
              <div className="mt-3 flex flex-wrap gap-2">
                {jugadores.map((j) => <span key={j} className="inline-flex items-center gap-2 rounded-full bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-200"><Avatar nombre={j} size={22} /> {j}</span>)}
              </div>
            )}
            <p className="mt-3 text-[11px] text-slate-500">Las parejas se arman solas en cada ronda evitando repetir compañeros y rivales. Si la cantidad de jugadores no es múltiplo de 4, descansan de forma rotativa.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
