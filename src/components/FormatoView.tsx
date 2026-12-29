import { useState } from "react";
import { GitBranch, Trophy, Layers, Shuffle, Save, Plus, Trash2, CheckCircle2, AlertCircle, Printer, ArrowRight, Grid3X3, Flag, Swords } from "lucide-react";
import type { AppData, Formato, Torneo, Zona } from "../lib/logic";
import { FORMATOS_LABEL, recalcular, tablaOrdenada, uid } from "../lib/logic";
import { asignarZonas, crearCuadro, fixtureZonas, nombreParejaTorneo, tablaZona } from "../lib/competition";
import { generarAmericanoTorneo, jugadoresDeTorneo } from "../lib/competicion";
import { Badge, Card, Empty, Modal, inputCls, labelCls } from "./ui";
import { updateTorneo } from "./views";

type Props = { torneo: Torneo; setData: React.Dispatch<React.SetStateAction<AppData>>; go: (v: string) => void };
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40";
const opciones: { id: Formato; icon: typeof Trophy; desc: string }[] = [
  { id: "liga", icon: Swords, desc: "Todos contra todos. Gana quien suma más puntos." },
  { id: "zonas", icon: Layers, desc: "Fase de grupos con tablas por zona." },
  { id: "eliminatoria", icon: GitBranch, desc: "Cuadro directo. El ganador avanza de ronda." },
  { id: "zonas_eliminatoria", icon: Trophy, desc: "Clasifican los mejores de cada zona al cuadro." },
  { id: "interclub", icon: Flag, desc: "Encuentros entre clubes y categorías." },
  { id: "americano", icon: Shuffle, desc: "Parejas que rotan en cada ronda y puntaje individual." },
];
function zonasIniciales(t: Torneo): Zona[] {
  if (t.zonas.length) return t.zonas.map((z) => ({ ...z, parejas: [...z.parejas], cupo: z.cupo || z.parejas.length || 1, clasifican: z.clasifican || 1 }));
  const n = t.parejas.length;
  return n > 3 ? [{ id: uid("zona"), nombre: "A", cupo: Math.ceil(n / 2), clasifican: 1, parejas: [] }, { id: uid("zona"), nombre: "B", cupo: Math.floor(n / 2), clasifican: 1, parejas: [] }] : [{ id: uid("zona"), nombre: "A", cupo: n || 2, clasifican: 1, parejas: [] }];
}

export default function FormatoView({ torneo, setData, go }: Props) {
  const [formato, setFormato] = useState<Formato>(torneo.formato);
  const [byes, setByes] = useState(torneo.configuracion.byes_modo || "cabezas_serie");
  const [tercer, setTercer] = useState(torneo.configuracion.tercer_puesto);
  const [mejorDe, setMejorDe] = useState(torneo.configuracion.mejor_de || 3);
  const [zonas, setZonas] = useState<Zona[]>(() => zonasIniciales(torneo));
  const [manual, setManual] = useState(false);
  const [manualSize, setManualSize] = useState(4);
  const [manualIds, setManualIds] = useState<string[]>(Array(4).fill(""));
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [rondasAm, setRondasAm] = useState(String(torneo.configuracion.americano_rondas || 5));
  const [canchasAm, setCanchasAm] = useState(String(torneo.configuracion.americano_canchas || 2));
  const esAmericano = formato === "americano";
  const conZonas = formato === "zonas" || formato === "zonas_eliminatoria";
  const conCuadro = formato === "eliminatoria" || formato === "zonas_eliminatoria";
  const finalizados = torneo.partidos.filter((p) => p.estado === "finalizado").length;
  const progreso = torneo.partidos.length ? Math.round(finalizados / torneo.partidos.length * 100) : 0;
  const validarZonas = () => {
    if (!zonas.length) return "Agregá al menos una zona.";
    if (zonas.some((z) => !z.nombre.trim())) return "Todas las zonas necesitan un nombre.";
    if (new Set(zonas.map((z) => z.nombre.trim().toLowerCase())).size !== zonas.length) return "Los nombres de zonas no pueden repetirse.";
    if (zonas.some((z) => (z.cupo || 0) < 1 || (z.clasifican || 0) < 1 || (z.clasifican || 0) > (z.cupo || 0))) return "El cupo debe ser mayor a 0 y los clasificados no pueden superar el cupo.";
    if (zonas.reduce((n, z) => n + (z.cupo || 0), 0) !== torneo.parejas.length) return `La suma de los cupos debe ser igual a ${torneo.parejas.length} parejas.`;
    return null;
  };
  const guardarFormato = () => {
    updateTorneo(setData, torneo.id, (t) => ({ ...t, formato, configuracion: { ...t.configuracion, byes_modo: byes, tercer_puesto: tercer, mejor_de: mejorDe as 1 | 3 } }));
    setNotice({ text: "Formato guardado. Los resultados existentes se conservan." });
  };
  const generarAmericano = () => {
    const jugadores = jugadoresDeTorneo(torneo);
    if (jugadores.length < 4) { setNotice({ text: `El americano necesita al menos 4 jugadores en el torneo (hay ${jugadores.length}). Cargalos en Jugadores o Parejas antes de generar las rondas.`, error: true }); return; }
    if (torneo.partidos.some((p) => p.fase === "americano") && !confirm("¿Regenerar las rondas del americano? Se reemplazan los partidos y resultados del americano.")) return;
    const r = Math.max(1, Math.min(30, Number(rondasAm) || 5));
    const c = Math.max(1, Math.min(20, Number(canchasAm) || 2));
    const res = generarAmericanoTorneo({ ...torneo, formato: "americano", configuracion: { ...torneo.configuracion, americano_rondas: r, americano_canchas: c } }, r, c);
    updateTorneo(setData, torneo.id, () => res.torneo);
    setNotice({ text: `Americano generado: ${res.partidos.length} partidos en ${r} ronda${r === 1 ? "" : "s"} con ${jugadores.length} jugadores. Los horarios y resultados se cargan en Partidos / Resultados.` });
  };
  const guardarZonas = (asignacion = false) => {
    const error = validarZonas(); if (error) { setNotice({ text: error, error: true }); return; }
    if (asignacion && zonas.some((z) => z.parejas.length !== z.cupo)) { setNotice({ text: "Cada zona debe completar su cupo antes de guardar la asignación.", error: true }); return; }
    updateTorneo(setData, torneo.id, (t) => ({ ...t, zonas })); setNotice({ text: asignacion ? "Asignación de parejas guardada." : "Configuración de zonas guardada." });
  };
  const sortear = (modo: "aleatorio" | "serpiente") => {
    const error = validarZonas(); if (error) { setNotice({ text: error, error: true }); return; }
    const ids = tablaOrdenada(recalcular(torneo)).map((p) => p.id);
    const next = asignarZonas(zonas, ids, modo);
    setZonas(next); updateTorneo(setData, torneo.id, (t) => ({ ...t, zonas: next })); setNotice({ text: modo === "serpiente" ? "Sorteo serpiente realizado por orden de siembra." : "Sorteo aleatorio realizado." });
  };
  const generarFixture = () => {
    if (!torneo.zonas.length) { setNotice({ text: "Guardá la configuración y asignación de zonas primero.", error: true }); return; }
    const partidos = fixtureZonas(torneo, mejorDe);
    if (!partidos.length) { setNotice({ text: "Asigná al menos dos parejas por zona para generar partidos.", error: true }); return; }
    if (torneo.partidos.some((p) => p.fase === "zona") && !confirm("¿Regenerar el fixture de zonas? Se reemplazarán sus partidos anteriores.")) return;
    updateTorneo(setData, torneo.id, (t) => ({ ...t, partidos: [...t.partidos.filter((p) => p.fase !== "zona"), ...partidos] })); setNotice({ text: `${partidos.length} partidos de zonas generados. Asigná horarios en Agenda.` });
  };
  const generar = (modo: "automatico" | "manual" | "sorteo", desdeZonas = false) => {
    if (torneo.bracket && !confirm("¿Regenerar el cuadro? Se reemplazarán los cruces anteriores.")) return;
    let ids: (string | null)[] | undefined;
    if (desdeZonas) ids = torneo.zonas.flatMap((z) => tablaZona(torneo, z).slice(0, z.clasifican || 1).map((p) => p.id));
    if (modo === "manual") {
      const seleccionadas = manualIds.filter(Boolean);
      if (new Set(seleccionadas).size !== seleccionadas.length) { setNotice({ text: "Una pareja no puede aparecer dos veces en el cuadro.", error: true }); return; }
      if (seleccionadas.length < 2) { setNotice({ text: "Elegí al menos dos parejas para el cuadro.", error: true }); return; }
      ids = manualIds.map((id) => id || null);
    }
    if (ids && ids.filter(Boolean).length < 2) { setNotice({ text: "Se necesitan al menos dos parejas clasificadas.", error: true }); return; }
    if (torneo.parejas.length < 2) { setNotice({ text: "Cargá al menos dos parejas antes de generar el cuadro.", error: true }); return; }
    updateTorneo(setData, torneo.id, (t) => crearCuadro({ ...t, formato, configuracion: { ...t.configuracion, byes_modo: byes, tercer_puesto: tercer, mejor_de: mejorDe as 1 | 3 } }, ids, modo, mejorDe)); setManual(false); setNotice({ text: "Cuadro generado. Los ganadores avanzarán automáticamente al cargar resultados." });
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><GitBranch className="text-lime-400" size={25} /> Formato del Torneo</h2><p className="mt-1 text-sm text-slate-400">Configurá la competencia, las zonas y el cuadro eliminatorio de {torneo.nombre}.</p></div><Badge color="#1e293b">{FORMATOS_LABEL[torneo.formato]}</Badge></div>
      {notice && <div role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</div>}
      <Card className="p-5"><div className="flex items-center justify-between"><h3 className="font-display font-bold text-white">Progreso del torneo</h3><span className="font-display text-2xl font-black text-lime-400">{progreso}%</span></div><div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-lime-400 transition-all" style={{ width: `${progreso}%` }} /></div><div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400"><span>{torneo.parejas.length} parejas</span><span>{finalizados} de {torneo.partidos.length} partidos finalizados</span><span>{torneo.partidos.filter((p) => p.estado === "en_juego").length} en juego</span></div></Card>
      <Card className="p-5"><h3 className="font-display font-bold text-white">Formato de competencia</h3><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{opciones.map(({ id, icon: Icon, desc }) => <button key={id} onClick={() => setFormato(id)} className={`rounded-2xl border p-4 text-left transition ${formato === id ? "border-lime-400 bg-lime-400/10" : "border-slate-700 bg-slate-950/60 hover:border-slate-500"}`}><div className="flex items-center gap-2"><Icon size={18} className={formato === id ? "text-lime-400" : "text-slate-400"} /><span className="font-bold text-white">{FORMATOS_LABEL[id]}</span>{formato === id && <CheckCircle2 size={16} className="ml-auto text-lime-400" />}</div><p className="mt-2 text-xs leading-relaxed text-slate-400">{desc}</p></button>)}</div><div className="mt-5 grid gap-4 sm:grid-cols-3"><div><label className={labelCls} htmlFor="format-byes">Byes (cuando no da potencia de 2)</label><select id="format-byes" className={inputCls} value={byes} onChange={(e) => setByes(e.target.value)}><option value="cabezas_serie">Mejores cabezas de serie pasan directo</option><option value="sorteo">Por sorteo</option></select></div><div><label className={labelCls} htmlFor="format-sets">Sets por partido</label><select id="format-sets" className={inputCls} value={mejorDe} onChange={(e) => setMejorDe(Number(e.target.value) as 1 | 3)}><option value={1}>1 set</option><option value={3}>Mejor de 3 sets</option></select></div><div className="flex items-end"><label className="flex w-full items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-xs font-bold text-slate-200">Partido por 3er puesto<input type="checkbox" checked={tercer} onChange={(e) => setTercer(e.target.checked)} className="h-5 w-5 accent-lime-400" /></label></div></div><div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-500">Las cabezas de serie siguen el orden de la tabla. El 3er puesto enfrenta a los perdedores de semifinales.</p><button onClick={guardarFormato} className={primary}><Save size={15} /> Guardar formato</button></div></Card>
      {conZonas && <Card className="p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display font-bold text-white">Zonas</h3><p className="text-xs text-slate-400">Nombre, cupo y cantidad de parejas que clasifican.</p></div><button onClick={() => setZonas([...zonas, { id: uid("zona"), nombre: String.fromCharCode(65 + zonas.length), cupo: 1, clasifican: 1, parejas: [] }])} className={secondary}><Plus size={15} /> Agregar zona</button></div><div className="mt-4 space-y-2">{zonas.map((z) => <div key={z.id} className="grid grid-cols-[1fr_90px_100px_36px] items-center gap-2 rounded-xl bg-slate-950/60 p-3"><input aria-label={`Nombre zona ${z.nombre}`} className={inputCls} value={z.nombre} onChange={(e) => setZonas(zonas.map((x) => x.id === z.id ? { ...x, nombre: e.target.value } : x))} /><div><label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Cupo</label><input aria-label={`Cupo zona ${z.nombre}`} type="number" min={1} className={inputCls} value={z.cupo || 1} onChange={(e) => setZonas(zonas.map((x) => x.id === z.id ? { ...x, cupo: Number(e.target.value) } : x))} /></div><div><label className="mb-1 block text-[10px] font-bold uppercase text-slate-500">Clasifican</label><input aria-label={`Clasificados zona ${z.nombre}`} type="number" min={1} className={inputCls} value={z.clasifican || 1} onChange={(e) => setZonas(zonas.map((x) => x.id === z.id ? { ...x, clasifican: Number(e.target.value) } : x))} /></div><button onClick={() => setZonas(zonas.filter((x) => x.id !== z.id))} aria-label={`Eliminar zona ${z.nombre}`} className="text-rose-400"><Trash2 size={16} /></button></div>)}</div><div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-slate-400">Cupos: {zonas.reduce((n, z) => n + (z.cupo || 0), 0)} / {torneo.parejas.length} parejas</p><button onClick={() => guardarZonas()} className={primary}><Save size={15} /> Guardar configuración</button></div><div className="mt-6 border-t border-slate-800 pt-5"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-display font-bold text-white">Asignación de parejas</h3><div className="flex gap-2"><button onClick={() => sortear("aleatorio")} className={secondary}><Shuffle size={14} /> Sorteo aleatorio</button><button onClick={() => sortear("serpiente")} className={secondary}><Shuffle size={14} /> Sorteo serpiente</button></div></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{torneo.parejas.map((p) => <div key={p.id} className="flex items-center gap-3 rounded-xl bg-slate-950/60 p-3"><span className="flex-1 text-xs font-bold text-white">{p.nombre}</span><select aria-label={`Zona de ${p.nombre}`} className={`${inputCls} !w-28`} value={zonas.find((z) => z.parejas.includes(p.id))?.id || ""} onChange={(e) => { const target = e.target.value; setZonas(zonas.map((z) => ({ ...z, parejas: [...z.parejas.filter((id) => id !== p.id), ...(target === z.id ? [p.id] : [])] }))); }}><option value="">Sin asignar</option>{zonas.map((z) => <option key={z.id} value={z.id}>Zona {z.nombre}</option>)}</select></div>)}</div><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => guardarZonas(true)} className={primary}><Save size={15} /> Guardar asignación manual</button><button onClick={generarFixture} className={secondary}><Grid3X3 size={15} /> Generar fixture de zonas</button></div></div></Card>}
      {conZonas && torneo.zonas.length > 0 && <div className="grid gap-4 lg:grid-cols-2">{torneo.zonas.map((z) => <Card key={z.id} className="p-5"><h3 className="font-display font-bold text-white">Zona {z.nombre} <span className="text-xs font-normal text-slate-400">· clasifican {z.clasifican || 1}</span></h3><div className="mt-3 space-y-2">{tablaZona(torneo, z).map((p, i) => <div key={p.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${i < (z.clasifican || 1) ? "bg-lime-400/10" : "bg-slate-950/60"}`}><span className="font-display font-black text-slate-400">{i + 1}</span><span className="flex-1 text-xs font-bold text-white">{p.nombre}</span><span className="text-xs font-bold text-lime-400">{p.puntos} pts</span></div>)}</div></Card>)}</div>}
      {conCuadro && <Card className="p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-display font-bold text-white">Cuadro eliminatorio</h3><p className="mt-1 text-xs text-slate-400">Se crean todas las rondas. Los cruces futuros esperan a los ganadores.</p></div><div className="flex flex-wrap gap-2"><button onClick={() => generar("automatico")} disabled={torneo.parejas.length < 2} className={primary}><GitBranch size={15} /> Generar automático</button><button onClick={() => setManual(true)} disabled={torneo.parejas.length < 2} className={secondary}>Armar manual</button>{formato === "zonas_eliminatoria" && <button onClick={() => generar("automatico", true)} className={secondary}>Generar desde zonas</button>}</div></div>{torneo.bracket ? <div className="mt-5"><div className="flex flex-wrap items-center gap-3"><Badge color="#a3e635" text="#0b1220">{torneo.bracket.cruces.length} cruces</Badge><Badge>{Math.log2(torneo.bracket.tamano)} rondas</Badge><button onClick={() => go("bracket")} className="ml-auto text-xs font-bold text-lime-400">Ver cuadro completo <ArrowRight size={14} className="inline" /></button><button onClick={() => { go("bracket"); setTimeout(() => window.print(), 150); }} className={secondary}><Printer size={14} /> Exportar Bracket a PDF</button></div><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{torneo.bracket.cruces.filter((c) => c.ronda === 0).map((c) => <div key={c.id} className="rounded-xl border border-slate-700 bg-slate-950 p-3"><p className="text-[10px] font-bold uppercase text-slate-500">{c.ronda_nombre}</p><p className="mt-2 text-xs font-bold text-white">{nombreParejaTorneo(torneo, c.pareja_a)} <span className="text-lime-400">vs</span> {nombreParejaTorneo(torneo, c.pareja_b)}</p>{c.bye && <p className="mt-1 text-[10px] text-amber-300">BYE · pasa directo</p>}</div>)}</div></div> : <div className="mt-5"><Empty icon={<GitBranch size={28} />} title="Todavía no hay cuadro" desc="Generá automáticamente desde la tabla o armá los cruces manualmente." /></div>}</Card>}
      {esAmericano && <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Shuffle size={18} className="text-lime-400" /> Americano · parejas rotativas</h3>
            <p className="mt-1 max-w-2xl text-xs text-slate-400">Se arman rondas en las que las parejas cambian en cada una: todos juegan con todos y el puntaje es individual. Cada partido guarda quiénes juegan y se ve en <strong className="text-slate-200">Tabla</strong> (ronda por ronda) y en <strong className="text-slate-200">Resultados</strong>, donde cargás el marcador (cada set vale como puntos, por ejemplo 5–3).</p>
            <p className="mt-2 text-xs text-slate-500">{jugadoresDeTorneo(torneo).length} jugadores en el torneo · {torneo.partidos.filter((p) => p.fase === "americano").length} partidos de americano generados</p>
          </div>
          <button onClick={() => { setFormato("americano"); guardarFormato(); setTimeout(() => go("tabla"), 120); }} className={secondary}><ArrowRight size={15} /> Ver rondas y tabla</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div><label className={labelCls} htmlFor="am-rondas">Rondas</label><input id="am-rondas" type="number" min={1} max={30} value={rondasAm} onChange={(e) => setRondasAm(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls} htmlFor="am-canchas">Canchas en paralelo</label><input id="am-canchas" type="number" min={1} max={20} value={canchasAm} onChange={(e) => setCanchasAm(e.target.value)} className={inputCls} /></div>
          <div className="flex items-end"><button onClick={generarAmericano} className={`${primary} w-full`}><Shuffle size={15} /> Generar rondas del americano</button></div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Si la cantidad de jugadores no es múltiplo de 4, descansan de forma rotativa. El fixture evita repetir compañeros y rivales.</p>
      </Card>}
      {formato === "liga" && <Card className="flex flex-wrap items-center justify-between gap-4 p-5"><div><h3 className="font-display font-bold text-white">Liga · todos contra todos</h3><p className="mt-1 text-xs text-slate-400">Generá el fixture de una rueda desde Partidos. Cada pareja se enfrenta con todas las demás.</p></div><button onClick={() => go("partidos")} className={secondary}>Ir a Partidos <ArrowRight size={15} /></button></Card>}
      <Modal open={manual} onClose={() => setManual(false)} title="Armar cuadro manual" wide><div className="space-y-4"><div><label className={labelCls} htmlFor="manual-size">Tamaño del cuadro</label><select id="manual-size" className={inputCls} value={manualSize} onChange={(e) => { const n = Number(e.target.value); setManualSize(n); setManualIds(Array(n).fill("").map((_, i) => manualIds[i] || "")); }}>{[2, 4, 8, 16, 32].map((n) => <option key={n} value={n}>{n} parejas</option>)}</select></div><div className="grid gap-3 sm:grid-cols-2">{Array.from({ length: manualSize / 2 }, (_, i) => <div key={i} className="rounded-xl border border-slate-700 bg-slate-950 p-3"><p className="mb-2 text-xs font-bold text-lime-400">Cruce {i + 1}</p>{[0, 1].map((slot) => <select key={slot} aria-label={`Cruce ${i + 1} pareja ${slot + 1}`} className={`${inputCls} mt-2`} value={manualIds[i * 2 + slot] || ""} onChange={(e) => setManualIds(manualIds.map((id, j) => j === i * 2 + slot ? e.target.value : id))}><option value="">BYE / sin pareja</option>{torneo.parejas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select>)}</div>)}</div><button onClick={() => generar("manual")} className={`${primary} w-full`}>Generar cuadro manual</button></div></Modal>
    </div>
  );
}
