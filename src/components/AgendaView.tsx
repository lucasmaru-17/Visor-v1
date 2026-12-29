import { useEffect, useState } from "react";
import { CalendarDays, Plus, Grid3X3, List, MapPin, LockKeyhole, UnlockKeyhole, Pencil, Trash2, GripVertical, CheckCircle2, ChevronLeft, ChevronRight, AlertCircle } from "lucide-react";
import type { AppData, DiaAgenda, EventoAgenda, Partido, Torneo } from "../lib/logic";
import { uid } from "../lib/logic";
import { asegurarDia, fechaBonita, fechaKey, getAgenda, guardarPartido, nombreParejaTorneo, rangoDia, slotPara } from "../lib/competition";
import { guardarPartidoConTanteador } from "../lib/tanteador";
import { Badge, Card, Empty, Modal, inputCls, labelCls } from "./ui";
import { updateTorneo } from "./views";
import MatchEditor from "./MatchEditor";
import { BotonesCanchas, useFiltroCanchas } from "./FiltroCanchas";
import { useDatosClub } from "../lib/contexto";
import { agregarCancha, canchasDelClub, duracionDeCancha, editarCancha, eliminarCancha, hayHistoriaDeCancha } from "../lib/canchas";
import { choqueCancha, conflictoClub, mensajeChoque, ocupacionDelDia, type OrigenOcupacion } from "../lib/ocupacion";
import { horaAMin, sumarMin } from "../lib/club";

const ETIQUETA_OCUPA: Record<OrigenOcupacion, string> = { reserva: "Turno", fijo: "Turno fijo", clase: "Clase", partido: "Partido de otro torneo", evento: "Actividad de otro torneo", bloqueo: "Bloqueada en otro torneo" };

type Props = { torneo: Torneo; setData: React.Dispatch<React.SetStateAction<AppData>> };
const btn = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300";

export default function AgendaView({ torneo, setData }: Props) {
  const datos = useDatosClub();
  const agenda = getAgenda(torneo);
  const [selected, setSelected] = useState(agenda.dias[0]?.fecha || fechaKey());
  const [vista, setVista] = useState<"grilla" | "lista">("grilla");
  const [categoria, setCategoria] = useState("");
  const [incluirFinalizados, setIncluirFinalizados] = useState(true);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [editMatch, setEditMatch] = useState<Partido | null>(null);
  const [courtModal, setCourtModal] = useState<{ original?: string; nombre: string; duracion: number } | null>(null);
  const [dayModal, setDayModal] = useState<DiaAgenda | null>(null);
  const [eventModal, setEventModal] = useState<EventoAgenda | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(t); }, [notice]);
  const setAgenda = (fn: (a: typeof agenda) => typeof agenda) => updateTorneo(setData, torneo.id, (t) => ({ ...t, agenda: fn(getAgenda(t)) }));
  const dia = agenda.dias.find((d) => d.fecha === selected) || agenda.dias[0];
  const nombresAgenda = agenda.canchas.map((c) => c.nombre);
  const filtro = useFiltroCanchas(nombresAgenda);
  const canchas = agenda.canchas.filter((c) => filtro.ver(c.nombre));
  const categorias = [...new Set(torneo.jugadores.map((j) => j.categoria).filter(Boolean))];
  const matchVisible = (p: Partido) => (incluirFinalizados || p.estado !== "finalizado") && (!categoria || torneo.parejas.find((x) => x.id === p.pareja_a || x.id === p.pareja_b) && torneo.jugadores.some((j) => j.categoria === categoria && torneo.parejas.some((x) => (x.id === p.pareja_a || x.id === p.pareja_b) && (x.jugador1 === j.nombre || x.jugador2 === j.nombre))));
  const pendientes = torneo.partidos.filter((p) => p.pareja_a && p.pareja_b && (!p.horario || !p.cancha) && (!p.cancha || filtro.ver(p.cancha)) && matchVisible(p));
  const partidosDia = torneo.partidos.filter((p) => p.horario.startsWith(selected) && filtro.ver(p.cancha) && matchVisible(p));
  const eventosDia = agenda.eventos.filter((e) => e.fecha === selected && filtro.ver(e.cancha));
  const slotKey = (hora: string, court: string) => `${selected}_${hora}_${court}`;
  // Turnos, clases y todo lo de otros torneos que ya ocupa la cancha ese día (se ve en gris y no se puede pisar).
  const clubDia = datos ? ocupacionDelDia(datos, selected).filter((o) => o.torneoId !== torneo.id) : [];
  const ocupanClub = (court: string, hora: string) => {
    const finSlot = horaAMin(hora) + agenda.paso;
    return clubDia.filter((o) => o.cancha === court && horaAMin(o.inicio) < finSlot && horaAMin(o.fin) > horaAMin(hora));
  };
  const asignar = (id: string, hora: string, court: string) => {
    const p = torneo.partidos.find((x) => x.id === id);
    if (!p) return;
    if (agenda.bloqueos.includes(slotKey(hora, court))) { setNotice({ text: "Esta franja está bloqueada.", error: true }); return; }
    const horario = `${selected}T${hora}`;
    const error = conflictoClub(datos, torneo, p, horario, court);
    if (error) { setNotice({ text: error, error: true }); return; }
    updateTorneo(setData, torneo.id, (t) => guardarPartido(t, { ...p, horario, cancha: court }));
    setNotice({ text: "Partido programado en la agenda." }); setDragging(null);
  };
  const hoy = () => { const d = fechaKey(); setAgenda((a) => asegurarDia(a, d)); setSelected(d); };
  // Las canchas son del CLUB (una sola lista): acá se agregan, editan o quitan para todo el sistema.
  const saveCourt = () => {
    if (!courtModal?.nombre.trim() || !datos) return;
    const nombre = courtModal.nombre.trim();
    const existente = courtModal.original ? canchasDelClub(datos).find((c) => c.nombre === courtModal.original) : undefined;
    const r = existente ? editarCancha(setData, datos, existente.id, { nombre, duracion: courtModal.duracion }) : agregarCancha(setData, datos, nombre, courtModal.duracion);
    if (!r.ok) { setNotice({ text: r.mensaje, error: true }); return; }
    setCourtModal(null); setNotice({ text: r.mensaje });
  };
  const deleteCourt = (nombre: string) => {
    if (!datos) return;
    const c = canchasDelClub(datos).find((x) => x.nombre === nombre);
    if (!c) return;
    const conHistoria = hayHistoriaDeCancha(datos, nombre);
    if (!confirm(conHistoria ? `«${nombre}» ya tiene turnos, clases o partidos. Se va a DESACTIVAR (deja de aparecer acá y en Reservas pero conserva todo). Podés reactivarla en Reservas → Canchas. ¿Seguir?` : `¿Eliminar «${nombre}» de todo el club?`)) return;
    const r = conHistoria ? editarCancha(setData, datos, c.id, { activa: false }) : eliminarCancha(setData, datos, c.id);
    setNotice({ text: r.mensaje, error: !r.ok });
  };
  const saveDay = () => {
    if (!dayModal?.fecha || dayModal.inicio >= dayModal.fin) { setNotice({ text: "Elegí una fecha y un rango horario válido.", error: true }); return; }
    setAgenda((a) => ({ ...a, dias: [...a.dias.filter((d) => d.fecha !== dayModal.fecha), dayModal].sort((a, b) => a.fecha.localeCompare(b.fecha)) }));
    setSelected(dayModal.fecha); setDayModal(null); setNotice({ text: "Día guardado en la agenda." });
  };
  const saveEvent = () => {
    if (!eventModal?.titulo.trim() || !eventModal.fecha || !eventModal.hora) { setNotice({ text: "Completá título, fecha y hora de la actividad.", error: true }); return; }
    const choque = datos && eventModal.cancha ? choqueCancha(datos, { fecha: eventModal.fecha, inicio: eventModal.hora, fin: sumarMin(eventModal.hora, duracionDeCancha(datos, eventModal.cancha, torneo)), cancha: eventModal.cancha }, [`evento_${eventModal.id}`]) : undefined;
    if (choque) { setNotice({ text: mensajeChoque(choque, eventModal.fecha), error: true }); return; }
    setAgenda((a) => ({ ...asegurarDia(a, eventModal.fecha), eventos: [...a.eventos.filter((e) => e.id !== eventModal.id), { ...eventModal, titulo: eventModal.titulo.trim() }] }));
    setSelected(eventModal.fecha); setEventModal(null); setNotice({ text: "Actividad guardada." });
  };
  const openEvent = (hora = "18:00", court = canchas[0]?.nombre || "") => setEventModal({ id: uid("evento"), titulo: "", fecha: selected, hora, cancha: court, notas: "" });
  const matchCard = (p: Partido, compact = false) => (
    <div key={p.id} draggable onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); setDragging(p.id); }} onDragEnd={() => setDragging(null)} className={`group rounded-xl border p-3 transition hover:border-lime-400/60 ${p.estado === "en_juego" ? "border-amber-400/40 bg-amber-400/10" : p.estado === "finalizado" ? "border-slate-700 bg-slate-950/80" : "border-slate-700 bg-slate-900"} ${dragging === p.id ? "opacity-40" : ""}`}>
      <div className="flex items-start gap-2"><GripVertical size={14} className="mt-0.5 shrink-0 text-slate-600" /><div className="min-w-0 flex-1"><button onClick={() => setEditMatch(p)} className="text-left text-xs font-bold text-white hover:text-lime-400">{nombreParejaTorneo(torneo, p.pareja_a)} <span className="text-slate-500">vs</span> {nombreParejaTorneo(torneo, p.pareja_b)}</button><p className="mt-1 text-[10px] text-slate-400">{p.ronda || "Liga"} · {p.mejor_de === 1 ? "1 set" : "Mejor de 3"}{p.sets.length ? ` · ${p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" ")}` : ""}</p></div></div>
      <div className="mt-2 flex items-center justify-between gap-2"><Badge color={p.estado === "finalizado" ? "#a3e635" : p.estado === "en_juego" ? "#fbbf24" : "#1e293b"} text={p.estado === "pendiente" ? "#cbd5e1" : "#0b1220"}>{p.estado === "finalizado" ? "Finalizado" : p.estado === "en_juego" ? "En juego" : "Pendiente"}</Badge><button onClick={() => setEditMatch(p)} className="text-[10px] font-bold text-lime-400 hover:underline">{compact ? "Asignar" : "Editar"}</button></div>
      {(p.nota || agenda.notas[p.id]) && <p className="mt-2 text-[10px] text-amber-300">📝 {p.nota || agenda.notas[p.id]}</p>}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><CalendarDays className="text-lime-400" size={25} /> Agenda y Planificación de Partidos</h2><p className="mt-1 text-sm text-slate-400">Organizá canchas, franjas horarias y actividades. Arrastrá un partido a un turno libre o usá “Asignar”.</p></div><div className="flex gap-2"><button className={btn} onClick={() => setDayModal({ fecha: selected, inicio: "09:00", fin: "23:00" })}><Plus size={15} /> Agregar día</button><button className={primary} onClick={() => openEvent()}><Plus size={15} /> Actividad manual</button></div></div>
      {notice && <div role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</div>}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2 text-xs font-bold text-slate-300"><input type="checkbox" checked={incluirFinalizados} onChange={(e) => setIncluirFinalizados(e.target.checked)} className="h-4 w-4 accent-lime-400" /> Incluir finalizados</label><select aria-label="Filtrar categoría" className={`${inputCls} !w-auto`} value={categoria} onChange={(e) => setCategoria(e.target.value)}><option value="">Todas las categorías</option>{categorias.map((c) => <option key={c}>{c}</option>)}</select><select aria-label="Intervalo de franjas" className={`${inputCls} !w-auto`} value={agenda.paso} onChange={(e) => setAgenda((a) => ({ ...a, paso: Number(e.target.value) }))}>{[15, 30, 60, 90, 120].map((n) => <option key={n} value={n}>Franjas cada {n} min</option>)}</select><div className="ml-auto flex rounded-full bg-slate-950 p-1"><button onClick={() => setVista("grilla")} className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold ${vista === "grilla" ? "bg-lime-400 text-slate-950" : "text-slate-400"}`}><Grid3X3 size={14} /> Grilla</button><button onClick={() => setVista("lista")} className={`inline-flex items-center gap-1 rounded-full px-3 py-2 text-xs font-bold ${vista === "lista" ? "bg-lime-400 text-slate-950" : "text-slate-400"}`}><List size={14} /> Lista</button></div></div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><span className="text-xs font-bold text-slate-400">Editar canchas:</span>{agenda.canchas.map((c) => <div key={c.nombre} className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"><MapPin size={12} className="text-lime-400" />{c.nombre}<span className="text-slate-500">{c.duracion} min</span><button aria-label={`Editar ${c.nombre}`} onClick={() => setCourtModal({ original: c.nombre, ...c })}><Pencil size={12} /></button><button aria-label={`Quitar ${c.nombre}`} onClick={() => deleteCourt(c.nombre)} className="text-rose-400"><Trash2 size={12} /></button></div>)}<button onClick={() => setCourtModal({ nombre: "", duracion: 60 })} className="rounded-full border border-dashed border-slate-600 px-3 py-1.5 text-xs font-bold text-lime-400">+ Cancha</button></div>
      </Card>
      <div className="grid gap-5 xl:grid-cols-[240px_minmax(0,1fr)]">
        <Card className="self-start p-4"><h3 className="font-display font-bold text-white">Pendientes de asignar <span className="text-lime-400">({pendientes.length})</span></h3><p className="mt-1 text-xs text-slate-400">Sin fecha o cancha. Arrastrá a la grilla.</p><div className="mt-4 space-y-3">{pendientes.map((p) => matchCard(p, true))}{pendientes.length === 0 && <div className="rounded-xl border border-dashed border-slate-700 p-5 text-center"><CheckCircle2 size={25} className="mx-auto text-lime-400" /><p className="mt-2 text-xs font-bold text-slate-200">Todo está asignado</p><p className="mt-1 text-xs text-slate-500">Los nuevos partidos sin horario aparecerán acá.</p></div>}</div></Card>
        <Card className="min-w-0 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-800 p-4"><button onClick={() => { const i = agenda.dias.findIndex((d) => d.fecha === selected); if (i > 0) setSelected(agenda.dias[i - 1].fecha); }} className="rounded-lg bg-slate-800 p-2 text-slate-300 disabled:opacity-30" disabled={selected === agenda.dias[0]?.fecha} aria-label="Día anterior"><ChevronLeft size={16} /></button><div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">{agenda.dias.map((d) => <button key={d.fecha} onClick={() => setSelected(d.fecha)} className={`shrink-0 rounded-full px-3 py-2 text-xs font-bold capitalize ${selected === d.fecha ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{fechaBonita(d.fecha, true)}</button>)}</div><button onClick={() => { const i = agenda.dias.findIndex((d) => d.fecha === selected); if (i < agenda.dias.length - 1) setSelected(agenda.dias[i + 1].fecha); }} className="rounded-lg bg-slate-800 p-2 text-slate-300 disabled:opacity-30" disabled={selected === agenda.dias[agenda.dias.length - 1]?.fecha} aria-label="Día siguiente"><ChevronRight size={16} /></button><button onClick={hoy} className={btn}>Hoy</button>{dia && <button onClick={() => setDayModal({ ...dia })} className="rounded-lg bg-slate-800 p-2 text-slate-300" aria-label="Editar rango horario"><Pencil size={16} /></button>}</div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-4 py-3"><div><h3 className="font-display font-bold capitalize text-white">{fechaBonita(selected)}</h3><p className="text-xs text-slate-400">{dia?.inicio} – {dia?.fin} · {partidosDia.length} partidos · {eventosDia.length} actividades</p></div><span className="text-xs text-slate-500">Hacé clic en un turno libre para agregar una actividad</span></div>
          {nombresAgenda.length > 1 && <div className="border-b border-slate-800 px-4 py-3"><BotonesCanchas canchas={nombresAgenda} filtro={filtro} /></div>}
          {vista === "grilla" && dia && <div className="max-h-[650px] overflow-auto"><div style={{ minWidth: canchas.length * 200 + 80 }}><div className="sticky top-0 z-10 grid border-b border-slate-700 bg-slate-950" style={{ gridTemplateColumns: `80px repeat(${Math.max(1, canchas.length)}, minmax(180px, 1fr))` }}><div className="p-3 text-xs font-bold text-slate-500">Hora</div>{canchas.map((c) => <div key={c.nombre} className="border-l border-slate-800 p-3 text-center"><p className="text-xs font-black text-white">{c.nombre}</p><p className="text-[10px] text-slate-500">{c.duracion} min por turno</p></div>)}</div>{rangoDia(dia, agenda.paso).map((hora) => <div key={hora} className="grid border-b border-slate-800" style={{ gridTemplateColumns: `80px repeat(${Math.max(1, canchas.length)}, minmax(180px, 1fr))` }}><div className="flex items-start justify-center bg-slate-950 px-2 py-4 font-mono2 text-xs font-bold text-slate-400">{hora}</div>{canchas.map((c) => { const ps = partidosDia.filter((p) => p.cancha === c.nombre && slotPara(p.horario.slice(11, 16), agenda.paso) === hora); const es = eventosDia.filter((e) => e.cancha === c.nombre && slotPara(e.hora, agenda.paso) === hora); const locked = agenda.bloqueos.includes(slotKey(hora, c.nombre)); const cb = ocupanClub(c.nombre, hora); return <div key={c.nombre} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); asignar(e.dataTransfer.getData("text/plain"), hora, c.nombre); }} className={`relative min-h-[90px] space-y-2 border-l border-slate-800 p-2 ${locked ? "bg-rose-400/5" : "hover:bg-slate-800/40"}`}><button aria-label={`${locked ? "Desbloquear" : "Bloquear"} ${c.nombre} ${hora}`} onClick={() => { if (!locked && cb.length) { setNotice({ text: `No se puede bloquear: ${c.nombre} ya tiene ${cb[0].titulo} a las ${cb[0].inicio}.`, error: true }); return; } setAgenda((a) => ({ ...a, bloqueos: a.bloqueos.includes(slotKey(hora, c.nombre)) ? a.bloqueos.filter((k) => k !== slotKey(hora, c.nombre)) : [...a.bloqueos, slotKey(hora, c.nombre)] })); }} className="absolute right-2 top-2 z-10 rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-white">{locked ? <LockKeyhole size={12} /> : <UnlockKeyhole size={12} />}</button>{locked ? <p className="pt-5 text-center text-[10px] font-bold text-rose-300">Bloqueado</p> : <>{cb.map((o) => <div key={o.id} className="rounded-xl border border-slate-600 bg-slate-800/70 p-2.5"><p className="text-[10px] font-black uppercase tracking-wide text-slate-400">{ETIQUETA_OCUPA[o.origen]} · cancha ocupada</p><p className="mt-0.5 truncate text-xs font-bold text-slate-200">{o.inicio}–{o.fin} · {o.titulo}</p></div>)}{ps.map((p) => matchCard(p))}{es.map((e) => <div key={e.id} className="rounded-xl border border-violet-400/30 bg-violet-400/10 p-3"><button onClick={() => setEventModal(e)} className="text-xs font-bold text-violet-200">{e.titulo}</button><p className="mt-1 text-[10px] text-slate-400">{e.hora} · {e.notas}</p><button onClick={() => setAgenda((a) => ({ ...a, eventos: a.eventos.filter((x) => x.id !== e.id) }))} className="mt-2 text-rose-400" aria-label={`Eliminar ${e.titulo}`}><Trash2 size={12} /></button></div>)}{ps.length === 0 && es.length === 0 && cb.length === 0 && <button onClick={() => openEvent(hora, c.nombre)} className="flex min-h-[60px] w-full items-center justify-center rounded-lg border border-dashed border-slate-800 text-[10px] text-slate-500 hover:border-lime-400/50 hover:text-lime-400"><Plus size={13} /> Libre · agregar</button>}</>}</div>; })}</div>)}</div></div>}
          {vista === "lista" && <div className="space-y-3 p-4">{[...partidosDia.map((p) => ({ hora: p.horario.slice(11, 16), match: p, event: null })), ...eventosDia.map((e) => ({ hora: e.hora, match: null, event: e }))].sort((a, b) => a.hora.localeCompare(b.hora)).map((item) => <div key={item.match?.id || item.event?.id} className="flex items-start gap-3"><span className="w-14 shrink-0 pt-3 font-mono2 text-xs font-bold text-lime-400">{item.hora}</span><div className="flex-1">{item.match ? matchCard(item.match) : <button onClick={() => setEventModal(item.event)} className="w-full rounded-xl border border-violet-400/30 bg-violet-400/10 p-4 text-left text-sm font-bold text-violet-200">{item.event?.titulo}<span className="ml-2 text-xs text-slate-400">{item.event?.cancha}</span></button>}</div></div>)}{partidosDia.length === 0 && eventosDia.length === 0 && <Empty icon={<CalendarDays size={26} />} title="Día libre" desc="Agregá una actividad o programá un partido desde la lista de pendientes." />}</div>}
        </Card>
      </div>
      {editMatch && <MatchEditor torneo={torneo} partido={editMatch} modo="agenda" onClose={() => setEditMatch(null)} onSave={(p) => { const ant = torneo.partidos.find((x) => x.id === p.id); setNotice({ text: "Horario guardado." }); void guardarPartidoConTanteador(setData, torneo, ant, p, (res) => setNotice({ text: res.mensaje, error: res.estado === "error" })); }} />}
      <Modal open={!!courtModal} onClose={() => setCourtModal(null)} title={courtModal?.original ? "Editar cancha" : "Agregar cancha"}>{courtModal && <div className="space-y-4"><div><label className={labelCls} htmlFor="court-name">Nombre de la cancha / sede</label><input id="court-name" className={inputCls} value={courtModal.nombre} onChange={(e) => setCourtModal({ ...courtModal, nombre: e.target.value })} placeholder="Cancha 2" /></div><div><label className={labelCls} htmlFor="court-duration">Duración del turno</label><select id="court-duration" className={inputCls} value={courtModal.duracion} onChange={(e) => setCourtModal({ ...courtModal, duracion: Number(e.target.value) })}>{[15, 30, 60, 90, 120].map((n) => <option key={n} value={n}>{n} minutos</option>)}</select></div><button onClick={saveCourt} className={`${primary} w-full`}>Guardar cancha</button></div>}</Modal>
      <Modal open={!!dayModal} onClose={() => setDayModal(null)} title="Configurar día de agenda">{dayModal && <div className="space-y-4"><div><label className={labelCls} htmlFor="agenda-day">Fecha</label><input id="agenda-day" type="date" className={inputCls} value={dayModal.fecha} onChange={(e) => setDayModal({ ...dayModal, fecha: e.target.value })} /></div><div className="grid grid-cols-2 gap-4"><div><label className={labelCls} htmlFor="day-start">Desde</label><input id="day-start" type="time" className={inputCls} value={dayModal.inicio} onChange={(e) => setDayModal({ ...dayModal, inicio: e.target.value })} /></div><div><label className={labelCls} htmlFor="day-end">Hasta</label><input id="day-end" type="time" className={inputCls} value={dayModal.fin} onChange={(e) => setDayModal({ ...dayModal, fin: e.target.value })} /></div></div><button onClick={saveDay} className={`${primary} w-full`}>Guardar día</button></div>}</Modal>
      <Modal open={!!eventModal} onClose={() => setEventModal(null)} title={agenda.eventos.some((e) => e.id === eventModal?.id) ? "Editar actividad" : "Agregar actividad manual"}>{eventModal && <div className="space-y-4"><div><label className={labelCls} htmlFor="event-title">Título de la actividad</label><input id="event-title" className={inputCls} value={eventModal.titulo} onChange={(e) => setEventModal({ ...eventModal, titulo: e.target.value })} placeholder="Acreditación / entrega de premios" /></div><div className="grid grid-cols-2 gap-4"><div><label className={labelCls} htmlFor="event-date">Fecha</label><input id="event-date" type="date" className={inputCls} value={eventModal.fecha} onChange={(e) => setEventModal({ ...eventModal, fecha: e.target.value })} /></div><div><label className={labelCls} htmlFor="event-time">Hora</label><input id="event-time" type="time" className={inputCls} value={eventModal.hora} onChange={(e) => setEventModal({ ...eventModal, hora: e.target.value })} /></div></div><div><label className={labelCls} htmlFor="event-court">Cancha</label><select id="event-court" className={inputCls} value={eventModal.cancha} onChange={(e) => setEventModal({ ...eventModal, cancha: e.target.value })}><option value="">Sin cancha</option>{agenda.canchas.map((c) => <option key={c.nombre}>{c.nombre}</option>)}</select></div><div><label className={labelCls} htmlFor="event-notes">Notas</label><textarea id="event-notes" className={inputCls} rows={2} value={eventModal.notas || ""} onChange={(e) => setEventModal({ ...eventModal, notas: e.target.value })} /></div><button onClick={saveEvent} className={`${primary} w-full`}>Guardar actividad</button></div>}</Modal>
    </div>
  );
}
