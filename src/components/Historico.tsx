import CaraACaraPanel from "./CaraACara";
import { useMemo, useState } from "react";
import { History, Search, Users, Swords, Handshake, Trophy, Flame } from "lucide-react";
import type { AppData } from "../lib/logic";
import { analisisDuplas, analisisJugadores } from "../lib/historico";
import { nombreMostrar } from "../lib/players";
import { Avatar, Badge, Card, Empty, StatCard, inputCls } from "./ui";
import { ParejaFotos, jugadoresDe } from "./PlayerBits";

const fmtFechaCorta = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-AR", { day: "2-digit", month: "short", year: "2-digit" }) : "—");

export default function HistoricoView({ data }: { data: AppData }) {
  const [tab, setTab] = useState<"duplas" | "jugadores" | "cara">("duplas");
  const [q, setQ] = useState("");
  const duplas = useMemo(() => analisisDuplas(data), [data]);
  const jugadores = useMemo(() => analisisJugadores(data), [data]);
  const catalogo = data.jugadores_catalogo;
  const todosJugadores = jugadoresDe(undefined, catalogo);

  const duplasFiltradas = duplas.filter((d) => !q.trim() || `${d.nombres[0]} ${d.nombres[1]}`.toLowerCase().includes(q.trim().toLowerCase()));
  const jugadoresFiltrados = jugadores.filter((j) => !q.trim() || j.nombre.toLowerCase().includes(q.trim().toLowerCase()));
  const topDupla = duplas[0];
  const totalPartidos = data.torneos.reduce((n, t) => n + t.partidos.filter((p) => p.estado === "finalizado").length, 0) + (data.desafios || []).filter((d) => d.estado === "finalizado").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><History className="text-lime-400" size={25} /> Histórico</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Análisis de todas las parejas que se formaron alguna vez —fijas o no— en torneos y desafíos: cuántas veces jugaron juntos, cuántas ganaron y con quién rinde más cada jugador.</p>
        </div>
        <Badge color="#1e293b">{duplas.length} duplas distintas · {totalPartidos} partidos</Badge>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Duplas analizadas" value={duplas.length} sub="Combinaciones de 2 jugadores" />
        <StatCard label="Partidos registrados" value={totalPartidos} sub="Torneos + desafíos" accent="#fbbf24" />
        <StatCard label="Dupla más frecuente" value={topDupla ? `${topDupla.nombres[0].split(" ")[0]} & ${topDupla.nombres[1].split(" ")[0]}` : "—"} sub={topDupla ? `${topDupla.veces} veces pareja` : "Sin datos"} accent="#38bdf8" />
        <StatCard label="Jugadores con historial" value={jugadores.length} sub="Participaron al menos una vez" accent="#fb7185" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
          <button onClick={() => setTab("duplas")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === "duplas" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Handshake size={16} /> Duplas</button>
          <button onClick={() => setTab("jugadores")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === "jugadores" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Users size={16} /> Jugadores</button>
          <button onClick={() => setTab("cara")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === "cara" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Swords size={16} /> Cara a cara</button>
        </div>
        <div className="relative w-full max-w-sm"><Search className="absolute left-3 top-3 text-slate-500" size={16} /><input aria-label="Buscar en el histórico" className={`${inputCls} pl-9`} placeholder={tab === "duplas" ? "Buscar jugador o dupla…" : "Buscar jugador…"} value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>

      {tab === "duplas" && (
        <div className="space-y-3">
          {duplasFiltradas.map((d, i) => {
            const claveA = d.jugadores[0] ? nombreMostrar(d.jugadores[0]) : d.nombres[0];
            const claveB = d.jugadores[1] ? nombreMostrar(d.jugadores[1]) : d.nombres[1];
            return (
              <Card key={d.clave} className={`p-4 transition hover:border-slate-600 ${i === 0 && !q ? "border-lime-400/40" : ""}`}>
                <div className="flex flex-wrap items-center gap-4">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-lg font-black ${i === 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span>
                  <ParejaFotos jugadores={todosJugadores} pareja={{ jugador1: claveA, jugador2: claveB }} size={46} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-black text-white">{claveA} <span className="text-lime-400">&</span> {claveB}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                      <Badge color={d.veces >= 5 ? "#a3e635" : "#1e293b"} text={d.veces >= 5 ? "#0b1220" : "#e2e8f0"}>{d.veces} veces pareja</Badge>
                      {d.torneos.slice(0, 3).map((t) => <span key={t} className="rounded-full bg-slate-800 px-2 py-0.5">{t}</span>)}
                      {d.torneos.length > 3 && <span>+{d.torneos.length - 3}</span>}
                      <span>Última vez: {fmtFechaCorta(d.ultima)}</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-5">
                    <div className="text-center"><p className="font-display text-xl font-black text-lime-400">{d.ganados}</p><p className="text-[10px] uppercase text-slate-500">Ganados</p></div>
                    <div className="text-center"><p className="font-display text-xl font-black text-rose-400">{d.perdidos}</p><p className="text-[10px] uppercase text-slate-500">Perdidos</p></div>
                    <div className="w-28">
                      <div className="flex items-center justify-between text-[10px] font-bold text-slate-400"><span>Rendimiento</span><span className="text-white">{d.rendimiento}%</span></div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800"><div className={`h-full rounded-full ${d.rendimiento >= 60 ? "bg-lime-400" : d.rendimiento >= 40 ? "bg-amber-400" : "bg-rose-500"}`} style={{ width: `${d.rendimiento}%` }} /></div>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
          {duplasFiltradas.length === 0 && <Empty icon={<Handshake size={28} />} title={q ? "Sin duplas para esa búsqueda" : "Todavía no hay duplas"} desc={q ? "Probá con otro nombre." : "Cuando se jueguen partidos o desafíos, acá vas a ver cada combinación de jugadores."} />}
        </div>
      )}

      {tab === "cara" && <CaraACaraPanel data={data} />}

      {tab === "jugadores" && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {jugadoresFiltrados.map((j) => (
            <Card key={j.nombre} className="p-5">
              <div className="flex items-center gap-3">
                <Avatar nombre={j.nombre} foto={j.jugador?.foto} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-black text-white">{j.jugador ? nombreMostrar(j.jugador) : j.nombre}</p>
                  <p className="text-xs text-slate-400">{j.torneos.length} torneo{j.torneos.length === 1 ? "" : "s"} · {j.desafios} desafío{j.desafios === 1 ? "" : "s"}</p>
                </div>
                {j.rendimiento >= 60 && j.finalizados >= 3 && <Flame size={20} className="text-orange-400" />}
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-white">{j.partidos}</p><p className="text-slate-500">Jugó</p></div>
                <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-lime-400">{j.ganados}</p><p className="text-slate-500">Ganó</p></div>
                <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-rose-400">{j.perdidos}</p><p className="text-slate-500">Perdió</p></div>
                <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-amber-300">{j.rendimiento}%</p><p className="text-slate-500">Victorias</p></div>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-lime-400" style={{ width: `${j.rendimiento}%` }} /></div>
              <div className="mt-4 space-y-2 text-xs">
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2"><Swords size={13} className="shrink-0 text-sky-400" /><span className="text-slate-400">Mejor dupla:</span><span className="font-bold text-white">{j.mejorDupla ? `${j.mejorDupla.nombre} · ${j.mejorDupla.ganados} victorias en ${j.mejorDupla.veces} partidos` : "—"}</span></div>
                <div className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2"><Handshake size={13} className="shrink-0 text-lime-400" /><span className="text-slate-400">Más veces jugó con:</span><span className="font-bold text-white">{j.duplaFrecuente ? `${j.duplaFrecuente.nombre} · ${j.duplaFrecuente.veces} veces` : "—"}</span></div>
              </div>
            </Card>
          ))}
          {jugadoresFiltrados.length === 0 && <div className="md:col-span-2 xl:col-span-3"><Empty icon={<Trophy size={28} />} title={q ? "Sin jugadores para esa búsqueda" : "Sin historial"} desc="Jugá partidos o desafíos para construir el histórico." /></div>}
        </div>
      )}
    </div>
  );
}
