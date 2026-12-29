import { useState } from "react";
import { ArrowLeftRight, BarChart3, Trophy, Search, Download, Printer, ListOrdered, Play, RotateCcw, Swords, CheckCircle2, Clock, MapPin, Pencil, Crown, X } from "lucide-react";
import type { AppData, Jugador, Partido, Torneo } from "../lib/logic";
import { recalcular, tablaOrdenada, fmtFecha, SISTEMA_LABEL } from "../lib/logic";
import { guardarPartido, nombreParejaTorneo, tablaZona } from "../lib/competition";
import AmericanoTorneo from "./AmericanoTorneo";
import { guardarPartidoConTanteador, leerResultadoTanteador, reiniciarTanteadorCancha } from "../lib/tanteador";
import { Badge, Card, Empty, StatCard, inputCls } from "./ui";
import MatchEditor from "./MatchEditor";
import { jugadoresDe, ParejaFotos } from "./PlayerBits";

type Props = { torneo: Torneo; setData: React.Dispatch<React.SetStateAction<AppData>>; catalogo?: Jugador[] };
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";

export default function ResultadosView({ torneo, setData, catalogo }: Props) {
  const jugadores = jugadoresDe(torneo, catalogo);
  const [tab, setTab] = useState<"tabla" | "partidos">("tabla");
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState("todos");
  const [edit, setEdit] = useState<Partido | null>(null);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const ponerEnJuego = async (p: Partido) => {
    setSyncingId(p.id);
    await guardarPartidoConTanteador(setData, torneo, p, { ...p, estado: "en_juego" }, (res) => setNotice(res.mensaje));
    setSyncingId(null);
  };
  const toggleInvertir = async (p: Partido) => {
    setSyncingId(p.id);
    await guardarPartidoConTanteador(setData, torneo, p, { ...p, invertir_tanteador: !p.invertir_tanteador }, (res) => setNotice(res.mensaje));
    setSyncingId(null);
  };
  const cargarAuto = async (p: Partido) => {
    setSyncingId(p.id);
    const res = await leerResultadoTanteador(torneo, p);
    setSyncingId(null);
    if (!res.ok) { setNotice(res.mensaje); return; }
    const setsA = res.sets.filter((s) => s.games_a > s.games_b).length;
    const setsB = res.sets.filter((s) => s.games_b > s.games_a).length;
    if (setsA === setsB) { setNotice("El tanteador tiene sets empatados, todavía no hay ganador."); return; }
    const necesario = Math.floor((p.mejor_de || 1) / 2) + 1;
    if (Math.max(setsA, setsB) < necesario) { setNotice(`El tanteador tiene ${Math.max(setsA, setsB)} set(s), pero el partido es al mejor de ${p.mejor_de} (necesita ${necesario}).`); return; }
    const resumen = res.sets.map((s) => `${s.games_a}-${s.games_b}`).join(", ");
    const aviso = res.matchOver ? "" : "⚠️ El tanteador NO marca el partido como finalizado.\n\n";
    if (!confirm(`${aviso}Se cargará el resultado desde el tanteador (Cancha ${res.court}): ${resumen}. ¿Confirmar?`)) return;
    setData((d) => ({ ...d, torneos: d.torneos.map((t) => t.id === torneo.id ? guardarPartido(t, { ...p, sets: res.sets, estado: "finalizado" }) : t) }));
    setNotice(`Resultado importado del tanteador (Cancha ${res.court}): ${resumen}.`);
  };
  const resetTanteador = async (p: Partido) => {
    if (!confirm(`¿Reiniciar el tanteador de ${p.cancha || "esta cancha"} a 0?`)) return;
    setSyncingId(p.id);
    const res = await reiniciarTanteadorCancha(torneo, p);
    setSyncingId(null);
    setNotice(res.mensaje);
  };
  const tabla = tablaOrdenada(recalcular(torneo));
  const finalizados = torneo.partidos.filter((p) => p.estado === "finalizado");
  const enJuego = torneo.partidos.filter((p) => p.estado === "en_juego");
  const filtrados = [...torneo.partidos].filter((p) => (estado === "todos" || p.estado === estado) && `${nombreParejaTorneo(torneo, p.pareja_a, p.pareja_a_label)} ${nombreParejaTorneo(torneo, p.pareja_b, p.pareja_b_label)} ${p.cancha}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => (b.horario || "").localeCompare(a.horario || ""));
  const tablaFiltrada = tabla.filter((p) => p.nombre.toLowerCase().includes(q.toLowerCase()));
  const porZonas = (torneo.formato === "zonas" || torneo.formato === "zonas_eliminatoria") && torneo.zonas.length > 0;
  const esAmericano = torneo.formato === "americano";
  const exportar = () => {
    const rows = tab === "tabla" ? [["Posicion", "Pareja", "PJ", "PG", "PP", "SF", "SC", "GF", "GC", "Puntos"], ...tablaFiltrada.map((p) => [tabla.indexOf(p) + 1, p.nombre, p.pj, p.pg, p.pp, p.sets_favor, p.sets_contra, p.games_favor, p.games_contra, p.puntos])] : [["Fecha", "Cancha", "Pareja A", "Pareja B", "Resultado", "Estado"], ...filtrados.map((p) => [p.horario, p.cancha, nombreParejaTorneo(torneo, p.pareja_a), nombreParejaTorneo(torneo, p.pareja_b), p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" / "), p.estado])];
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `${torneo.nombre.replace(/\s+/g, "-")}-${tab}.csv`; a.click(); URL.revokeObjectURL(url); setNotice("Exportación descargada.");
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><BarChart3 size={25} className="text-lime-400" /> Resultados y Tabla de Posiciones</h2><p className="mt-1 text-sm text-slate-400">{torneo.nombre} · {SISTEMA_LABEL[torneo.configuracion.sistema_puntos]}. La tabla se recalcula al guardar un resultado.</p></div><div className="flex gap-2"><button onClick={exportar} className={secondary}><Download size={15} /> Exportar CSV</button><button onClick={() => window.print()} className={secondary}><Printer size={15} /> Imprimir</button></div></div>
      {notice && <p role="status" className="rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-3 text-sm text-lime-300">{notice}</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4"><StatCard label="Finalizados" value={`${finalizados.length}/${torneo.partidos.length}`} sub="Partidos con resultado" /><StatCard label="En juego" value={enJuego.length} sub="Marcadores en vivo" accent="#fbbf24" /><StatCard label="Líder" value={tabla[0]?.nombre.split(" / ")[0] || "—"} sub={tabla[0] ? `${tabla[0].puntos} puntos · ${tabla[0].pg} victorias` : "Sin datos"} accent="#38bdf8" /><StatCard label="Sets disputados" value={tabla.reduce((n, p) => n + p.sets_favor, 0)} sub="Solo partidos finalizados" accent="#fb7185" /></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-2"><button onClick={() => setTab("tabla")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === "tabla" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><ListOrdered size={16} /> Tabla de posiciones</button><button onClick={() => setTab("partidos")} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${tab === "partidos" ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}><Swords size={16} /> Resultados de partidos</button></div><div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-500" /><input aria-label="Buscar pareja o cancha" className={`${inputCls} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar pareja o cancha…" /></div></div>
      {tab === "tabla" && porZonas && (
        <div className="grid gap-4 xl:grid-cols-2">
          {torneo.zonas.map((z) => {
            const filas = tablaZona(torneo, z).filter((p) => p.nombre.toLowerCase().includes(q.toLowerCase()));
            return (
              <Card key={z.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-4">
                  <h3 className="font-display font-bold text-white">{z.nombre || "Zona"}</h3>
                  <Badge color="#1e293b">{filas.length} parejas{z.clasifican ? ` · clasifican ${z.clasifican}` : ""}</Badge>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Pareja</th><th className="px-3 py-3 text-center">PJ</th><th className="px-3 py-3 text-center">PG</th><th className="px-3 py-3 text-center">PP</th><th className="px-3 py-3 text-center">Sets</th><th className="px-4 py-3 text-center">Pts</th></tr></thead>
                    <tbody>
                      {filas.map((p, i) => (
                        <tr key={p.id} className={`border-t border-slate-800 ${i === 0 ? "bg-lime-400/10" : "hover:bg-slate-800/40"}`}>
                          <td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${i === 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span></td>
                          <td className="px-4 py-3"><div className="flex items-center gap-2"><ParejaFotos jugadores={jugadores} pareja={p} size={34} /><span className="font-bold text-white">{p.nombre}</span>{z.clasifican && i < z.clasifican && <span className="rounded-full bg-lime-400/15 px-2 py-0.5 text-[10px] font-bold text-lime-300">Clasifica</span>}</div></td>
                          <td className="px-3 py-3 text-center text-slate-300">{p.pj}</td>
                          <td className="px-3 py-3 text-center font-bold text-lime-400">{p.pg}</td>
                          <td className="px-3 py-3 text-center text-rose-400">{p.pp}</td>
                          <td className="px-3 py-3 text-center text-slate-300">{p.sets_favor}-{p.sets_contra}</td>
                          <td className="px-4 py-3 text-center font-display text-xl font-black text-white">{p.puntos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filas.length === 0 && <p className="p-5 text-sm text-slate-400">Sin resultados en esta zona todavía.</p>}
              </Card>
            );
          })}
        </div>
      )}
      {tab === "tabla" && esAmericano && <AmericanoTorneo torneo={torneo} compacto />}
      {tab === "tabla" && !porZonas && !esAmericano && <Card className="overflow-hidden"><div className="flex items-center justify-between border-b border-slate-800 px-5 py-4"><h3 className="font-display font-bold text-white">Clasificación general</h3><Badge color="#1e293b">Puntos → Dif. sets → Dif. games</Badge></div><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-sm"><thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Pareja</th><th className="px-3 py-3 text-center">PJ</th><th className="px-3 py-3 text-center">PG</th><th className="px-3 py-3 text-center">PP</th><th className="px-3 py-3 text-center">SF</th><th className="px-3 py-3 text-center">SC</th><th className="px-3 py-3 text-center">GF</th><th className="px-3 py-3 text-center">GC</th><th className="px-3 py-3 text-center">Dif. games</th><th className="px-4 py-3 text-center">Puntos</th></tr></thead><tbody>{tablaFiltrada.map((p) => { const pos = tabla.indexOf(p) + 1; return <tr key={p.id} className={`border-t border-slate-800 ${pos === 1 ? "bg-lime-400/10" : "hover:bg-slate-800/40"}`}><td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${pos === 1 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{pos}</span></td><td className="px-4 py-3"><div className="flex items-center gap-2"><ParejaFotos jugadores={jugadores} pareja={p} size={38} /><span className="font-bold text-white">{p.nombre}</span>{pos === 1 && <Crown size={15} className="text-amber-400" />}</div></td><td className="px-3 py-3 text-center text-slate-300">{p.pj}</td><td className="px-3 py-3 text-center font-bold text-lime-400">{p.pg}</td><td className="px-3 py-3 text-center text-rose-400">{p.pp}</td><td className="px-3 py-3 text-center text-slate-300">{p.sets_favor}</td><td className="px-3 py-3 text-center text-slate-300">{p.sets_contra}</td><td className="px-3 py-3 text-center text-slate-300">{p.games_favor}</td><td className="px-3 py-3 text-center text-slate-300">{p.games_contra}</td><td className="px-3 py-3 text-center text-slate-300">{p.games_favor - p.games_contra > 0 ? "+" : ""}{p.games_favor - p.games_contra}</td><td className="px-4 py-3 text-center font-display text-xl font-black text-white">{p.puntos}</td></tr>; })}</tbody></table></div>{tablaFiltrada.length === 0 && <div className="p-6"><Empty icon={<Trophy size={28} />} title={q ? "Sin coincidencias" : "No hay datos en la tabla"} desc={q ? "Probá con otro nombre de pareja." : "Armá parejas y cargá partidos finalizados para ver la clasificación."} action={q ? <button onClick={() => setQ("")} className={secondary}>Limpiar búsqueda</button> : undefined} /></div>}</Card>}
      {tab === "partidos" && <div className="space-y-4"><div className="flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-slate-400">Estado:</span>{[{ id: "todos", label: "Todos" }, { id: "finalizado", label: "Finalizados" }, { id: "en_juego", label: "En juego" }, { id: "pendiente", label: "Pendientes" }].map((s) => <button key={s.id} onClick={() => setEstado(s.id)} className={`rounded-full px-3 py-2 text-xs font-bold ${estado === s.id ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{s.label}</button>)}{q && <button onClick={() => setQ("")} className="ml-auto inline-flex items-center gap-1 text-xs text-slate-400"><X size={13} /> Limpiar búsqueda</button>}</div><div className="space-y-3">{filtrados.map((p) => <Card key={p.id} className="p-4"><div className="flex flex-wrap items-center gap-4"><div className="min-w-[180px] flex-1"><div className="flex flex-wrap items-center gap-3 text-xs text-slate-400"><span className="inline-flex items-center gap-1"><Clock size={12} />{fmtFecha(p.horario)}</span><span className="inline-flex items-center gap-1"><MapPin size={12} />{p.cancha || "Sin cancha"}</span><Badge color={p.estado === "finalizado" ? "#a3e635" : p.estado === "en_juego" ? "#fbbf24" : "#1e293b"} text={p.estado === "pendiente" ? "#e2e8f0" : "#0b1220"}>{p.estado === "finalizado" ? <><CheckCircle2 size={12} /> Finalizado</> : p.estado === "en_juego" ? "● En juego" : "Pendiente"}</Badge></div><div className="mt-3 flex flex-wrap items-center gap-3"><span className={`font-bold ${p.ganador === p.pareja_a ? "text-lime-400" : "text-white"}`}>{nombreParejaTorneo(torneo, p.pareja_a, p.pareja_a_label)}</span><div className="flex gap-1">{p.sets.length ? p.sets.map((s) => <span key={s.set} className="rounded-lg bg-slate-950 px-3 py-1.5 font-mono2 text-sm font-bold text-white">{s.games_a}–{s.games_b}</span>) : <span className="rounded-lg bg-slate-950 px-3 py-1.5 text-xs text-slate-500">Sin resultado</span>}</div><span className={`font-bold ${p.ganador === p.pareja_b ? "text-lime-400" : "text-white"}`}>{nombreParejaTorneo(torneo, p.pareja_b, p.pareja_b_label)}</span></div></div><div className="flex flex-wrap gap-2">{p.estado === "pendiente" && <button onClick={() => void ponerEnJuego(p)} disabled={syncingId === p.id} className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40"><Play size={13} /> Poner en juego</button>}{p.estado === "en_juego" && <><button onClick={() => void cargarAuto(p)} disabled={syncingId === p.id} title="Cargar resultado automático desde tanteador" className="inline-flex items-center gap-1 rounded-full bg-lime-400/15 px-3 py-2 text-xs font-bold text-lime-300 hover:bg-lime-400/25 disabled:opacity-40"><Download size={13} /> Auto</button><button onClick={() => void toggleInvertir(p)} disabled={syncingId === p.id} title="Invertir lados en tanteador" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-slate-700 disabled:opacity-40"><ArrowLeftRight size={13} /> {p.invertir_tanteador ? "Normal" : "Invertir"}</button><button onClick={() => void resetTanteador(p)} disabled={syncingId === p.id} title="Reiniciar tanteador a 0" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-40"><RotateCcw size={13} /> Reset</button></>}<button onClick={() => setEdit(p)} className={secondary}><Pencil size={14} />{p.estado === "finalizado" ? "Editar resultado" : "Cargar resultado"}</button></div></div></Card>)}</div>{filtrados.length === 0 && <Empty icon={<Swords size={28} />} title="Sin partidos para estos filtros" desc="Probá con otra pareja, cancha o estado." action={<button onClick={() => { setQ(""); setEstado("todos"); }} className={secondary}>Limpiar filtros</button>} />}</div>}
      {edit && <MatchEditor torneo={torneo} partido={edit} onClose={() => setEdit(null)} onSave={(p) => { const ant = torneo.partidos.find((x) => x.id === p.id); setNotice("Resultado guardado. Tabla y Visor actualizados."); void guardarPartidoConTanteador(setData, torneo, ant, p, (res) => setNotice(`Resultado guardado. ${res.mensaje}`)); }} />}
    </div>
  );
}
