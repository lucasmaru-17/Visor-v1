import { useMemo, useState } from "react";
import {
  CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, Clock, GraduationCap, MapPin, Pencil, Plus,
  Repeat, Trash2, UserMinus, UserPlus, UserX, Users, Wallet, MessageCircle, X,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { Clase } from "../lib/tipos";
import { buscarJugador, nombreCompleto, normalizarCategoria, normalizarGenero, normalizarPosicion } from "../lib/players";
import { Avatar, Card, Empty, Modal, inputCls, labelCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, Tabs, btnPeligro, btnPrimario, btnSecundario } from "./comunes";
import * as club from "../lib/club";
import ProfesoresPanel from "./Profesores";
import CanchasView from "./Canchas";
import { BotonesCanchas, useFiltroCanchas } from "./FiltroCanchas";
import { canchasDelClub, nombresCanchas } from "../lib/canchas";
import { choqueCancha, choqueSemanal, mensajeChoque, ocupacionDelDia, type Ocupacion } from "../lib/ocupacion";

type Props = { data: AppData; setData: club.SetData; tab?: string; go?: (v: string) => void };
type Vista = "calendario" | "clases" | "falta" | "profes" | "canchas";
const NIVELES = ["Iniciación", "8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra", "Libre", "Damas", "Caballeros", "Mixto"];
const HORA_INI = 8, HORA_FIN = 24, PX_HORA = 54;

interface FormReserva {
  fecha: string; inicio: string; duracion: number; cancha: string; tipo: "suelto" | "fijo";
  jugadores: string[]; telefono: string; nota: string; monto: string; senia: string; metodo: string;
}

export default function ReservasView({ data, setData, tab, go }: Props) {
  const derivada: Vista = tab === "reservas_canchas" || tab === "canchas" ? "canchas" : tab === "reservas_clases" || tab === "clases" ? "clases" : tab === "reservas_falta" || tab === "falta" ? "falta" : tab === "reservas_profes" || tab === "profes" ? "profes" : "calendario";
  const [local, setLocal] = useState<Vista>(derivada);
  const vista = go ? derivada : local;
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [fecha, setFecha] = useState(club.hoyISO());
  // Canchas elegidas en los botones del calendario (vacío = todas).
  const [canchasElegidas, setCanchasElegidas] = useState<string[]>([]);

  // Una sola lista de canchas para todo el club (se administra en la solapa «Canchas»).
  const canchas = useMemo(() => nombresCanchas(data), [data]);

  const cambiarVista = (v: Vista) => {
    setLocal(v);
    setAviso(null);
    if (go) go(v === "calendario" ? "reservas" : v === "canchas" ? "reservas_canchas" : v === "clases" ? "reservas_clases" : v === "profes" ? "reservas_profes" : "reservas_falta");
  };

  const tabs = [
    { id: "calendario", label: "Calendario", icon: <CalendarDays size={16} /> },
    { id: "clases", label: "Clases", icon: <GraduationCap size={16} />, badge: (data.clases || []).length },
    { id: "profes", label: "Profesores", icon: <Users size={16} />, badge: (data.profesores || []).length },
    { id: "falta", label: "Falta uno", icon: <UserX size={16} /> },
    { id: "canchas", label: "Canchas", icon: <MapPin size={16} />, badge: canchas.length },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<CalendarDays className="text-lime-400" size={25} />}
        titulo="Reservas y clases"
        descripcion="Calendario del club con turnos sueltos y fijos, clases con profesores, alumnos, cupos y pagos, y sugerencias de reemplazo cuando falta un jugador."
      >
        {vista === "calendario" && <NuevoTurnoBtn data={data} canchas={canchas} sugerida={canchas.find((c) => canchasElegidas.includes(c))} onAviso={setAviso} setData={setData} onCreado={setFecha} />}
      </PageHeader>

      <Tabs items={tabs} value={vista} onChange={(v) => cambiarVista(v as Vista)} />
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      {vista === "calendario" && (
        <Calendario data={data} setData={setData} fecha={fecha} setFecha={setFecha} elegidas={canchasElegidas} setElegidas={setCanchasElegidas} onAviso={setAviso} irAClases={() => cambiarVista("clases")} irAgenda={() => go?.("agenda")} />
      )}
      {vista === "clases" && <Clases data={data} setData={setData} canchas={canchas} onAviso={setAviso} />}
      {vista === "profes" && <ProfesoresPanel data={data} setData={setData} onAviso={setAviso} />}
      {vista === "canchas" && <CanchasView data={data} setData={setData} go={go} />}
      {vista === "falta" && <FaltaUno data={data} setData={setData} onAviso={setAviso} irACalendario={() => cambiarVista("calendario")} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Calendario                                                           */
/* ------------------------------------------------------------------ */
function topHora(hora: string) { return Math.max(0, (club.horaAMin(hora) - HORA_INI * 60) / 60 * PX_HORA); }
function altoHora(ini: string, fin: string) { return Math.max(26, (club.horaAMin(fin) - club.horaAMin(ini)) / 60 * PX_HORA - 4); }

const COLOR_BLOQUE: Record<string, string> = {
  suelto: "border-lime-400/70 bg-lime-400/15 text-lime-100 hover:bg-lime-400/25",
  fijo: "border-violet-400/70 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30",
  clase: "border-sky-400/70 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30",
  pendiente: "border-amber-400/70 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25",
  jugada: "border-emerald-400/40 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/20",
};

function Calendario({ data, setData, fecha, setFecha, elegidas, setElegidas, onAviso, irAClases, irAgenda }: { irAgenda: () => void; data: AppData; setData: club.SetData; fecha: string; setFecha: (f: string) => void; elegidas: string[]; setElegidas: (c: string[]) => void; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; irAClases: () => void }) {
  const [detalle, setDetalle] = useState<ReturnType<typeof club.agendaDelDia>[number] | null>(null);
  const bloques = useMemo(() => club.agendaDelDia(data, fecha), [data, fecha]);
  // Lo que ocupa la cancha pero viene de la Agenda de torneos: partidos, actividades y bloqueos.
  const externos = useMemo(() => ocupacionDelDia(data, fecha).filter((o) => o.origen === "partido" || o.origen === "evento" || o.origen === "bloqueo"), [data, fecha]);
  const [detalleExt, setDetalleExt] = useState<Ocupacion | null>(null);
  // Columnas: las canchas activas, más las desactivadas que ese día todavía tengan algo.
  const canchas = useMemo(() => canchasDelClub(data).filter((c) => c.activa || bloques.some((b) => b.cancha === c.nombre) || externos.some((o) => o.cancha === c.nombre)).map((c) => c.nombre), [data, bloques, externos]);
  const filtro = useFiltroCanchas(canchas, [elegidas, setElegidas]);
  const bloquesVisibles = bloques.filter((b) => filtro.ver(b.cancha));
  const externosVisibles = externos.filter((o) => filtro.ver(o.cancha));
  const inicioSemana = club.sumarDias(fecha, -((club.diaSemana(fecha) + 6) % 7));
  const dias = Array.from({ length: 7 }, (_, i) => club.sumarDias(inicioSemana, i));
  const alto = (HORA_FIN - HORA_INI) * PX_HORA;
  const horas = Array.from({ length: HORA_FIN - HORA_INI }, (_, i) => HORA_INI + i);
  const turnosFijos = (data.turnos_fijos || []).filter((t) => filtro.ver(t.cancha));

  const eliminarTurno = (id: string) => {
    if (!confirm("¿Eliminar este turno fijo? Los turnos ya reservados no se borran.")) return;
    club.eliminarTurnoFijo(setData, id);
    onAviso({ tipo: "ok", texto: "Turno fijo eliminado." });
  };
  const colorDe = (b: ReturnType<typeof club.agendaDelDia>[number]) => (b.origen === "clase" ? COLOR_BLOQUE.clase : b.tipo === "fijo" ? COLOR_BLOQUE.fijo : b.estado === "pendiente" ? COLOR_BLOQUE.pendiente : b.estado === "jugada" ? COLOR_BLOQUE.jugada : COLOR_BLOQUE.suelto);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button aria-label="Semana anterior" onClick={() => setFecha(club.sumarDias(fecha, -7))} className="rounded-full bg-slate-800 p-2.5 hover:bg-slate-700"><ChevronLeft size={16} /></button>
            <button onClick={() => setFecha(club.hoyISO())} className={btnSecundario}>Hoy</button>
            <button aria-label="Semana siguiente" onClick={() => setFecha(club.sumarDias(fecha, 7))} className="rounded-full bg-slate-800 p-2.5 hover:bg-slate-700"><ChevronRight size={16} /></button>
            <div className="ml-2">
              <p className="font-display text-lg font-black capitalize text-white">{club.fechaLarga(fecha)}</p>
              <p className="text-xs text-slate-400">{bloquesVisibles.length} bloque{bloquesVisibles.length === 1 ? "" : "s"} en agenda · {filtro.todas ? `${canchas.length} cancha${canchas.length === 1 ? "" : "s"}` : filtro.visibles.join(", ")}</p>
            </div>
          </div>
          <input type="date" aria-label="Ir a una fecha" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} className={`${inputCls} w-auto`} />
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {dias.map((d) => {
            const activo = d === fecha;
            const esHoy = d === club.hoyISO();
            const cantidad = club.agendaDelDia(data, d).filter((b) => b.origen !== "clase" && filtro.ver(b.cancha)).length;
            return (
              <button key={d} onClick={() => setFecha(d)} className={`rounded-xl border px-2 py-2 text-center transition ${activo ? "border-lime-400 bg-lime-400 text-slate-950" : "border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"}`}>
                <p className="text-[10px] font-black uppercase tracking-wider opacity-80">{club.DIAS_CORTOS[club.diaSemana(d)]}</p>
                <p className="font-display text-lg font-black leading-none">{Number(d.slice(8, 10))}</p>
                <p className={`mt-1 text-[10px] font-bold ${activo ? "text-slate-900" : cantidad ? "text-lime-400" : "text-slate-600"}`}>{esHoy ? "Hoy" : `${cantidad} turno${cantidad === 1 ? "" : "s"}`}</p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="overflow-hidden">
        {canchas.length > 1 && <div className="border-b border-slate-800 px-4 py-3"><BotonesCanchas canchas={canchas} filtro={filtro} /></div>}
        <div className="overflow-x-auto p-4">
          <div className="flex" style={{ minWidth: filtro.visibles.length * 150 + 48 }}>
            <div className="w-12 shrink-0">
              <div className="h-9" />
              {horas.map((h) => <div key={h} style={{ height: PX_HORA }} className="pr-2 text-right text-[10px] font-bold text-slate-500">{String(h).padStart(2, "0")}:00</div>)}
            </div>
            {filtro.visibles.map((c) => (
              <div key={c} className="min-w-[150px] flex-1">
                <p className="mb-1 h-8 truncate text-center text-xs font-black uppercase tracking-wider text-slate-300">{c}</p>
                <div className="relative border-l border-t border-slate-800" style={{ height: alto, backgroundImage: "repeating-linear-gradient(to bottom, transparent 0, transparent 53px, rgba(30,41,59,.7) 53px, rgba(30,41,59,.7) 54px)" }}>
                  {bloques.filter((b) => b.cancha === c).map((b) => (
                    <button key={b.id} onClick={() => setDetalle(b)} style={{ top: topHora(b.inicio), height: altoHora(b.inicio, b.fin) }} className={`absolute inset-x-1 overflow-hidden rounded-lg border px-2 py-1 text-left transition ${colorDe(b)}`}>
                      <p className="truncate text-[11px] font-black">{b.inicio}–{b.fin} {b.origen === "clase" ? "· Clase" : b.tipo === "fijo" ? "· Fijo" : ""}</p>
                      <p className="truncate text-[11px] font-bold opacity-90">{b.titulo}</p>
                      {altoHora(b.inicio, b.fin) > 58 && <p className="truncate text-[10px] opacity-70">{b.detalle}</p>}
                    </button>
                  ))}
                  {externos.filter((o) => o.cancha === c).map((o) => (
                    <button key={o.id} onClick={() => setDetalleExt(o)} style={{ top: topHora(o.inicio), height: altoHora(o.inicio, o.fin) }} className={`absolute inset-x-1 overflow-hidden rounded-lg border px-2 py-1 text-left transition ${o.origen === "bloqueo" ? "border-slate-600 bg-slate-800/80 text-slate-300 hover:bg-slate-700" : "border-orange-400/70 bg-orange-500/15 text-orange-100 hover:bg-orange-500/25"}`}>
                      <p className="truncate text-[11px] font-black">{o.inicio}–{o.fin} · {o.origen === "partido" ? "Torneo" : o.origen === "evento" ? "Actividad" : "Bloqueo"}</p>
                      <p className="truncate text-[11px] font-bold opacity-90">{o.titulo}</p>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        {bloquesVisibles.length === 0 && externosVisibles.length === 0 && <p className="border-t border-slate-800 px-4 py-3 text-xs text-slate-500">No hay turnos ni clases para este día{filtro.todas ? "" : ` en ${filtro.visibles.join(", ")}`}. Usá «Nuevo turno» para reservar una cancha.</p>}
      </Card>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><Repeat size={17} className="text-violet-400" /> Turnos fijos semanales</h3>
          <span className="text-xs text-slate-500">Se repiten todas las semanas en el calendario</span>
        </div>
        {turnosFijos.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">{filtro.todas ? "Todavía no hay turnos fijos." : `No hay turnos fijos en ${filtro.visibles.join(", ")}.`} Al crear un turno, elegí «Fijo semanal» para que se repita todas las semanas.</p>
        ) : (
          <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {turnosFijos.map((t) => (
              <div key={t.id} className="flex items-center gap-3 rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{club.DIAS_SEMANA[t.dia]} {t.inicio}–{t.fin} · {t.cancha}</p>
                  <p className="truncate text-xs text-slate-400">{t.jugadores.join(" / ") || t.nota || "Sin jugadores"}</p>
                </div>
                <button aria-label={`Eliminar turno fijo ${club.DIAS_SEMANA[t.dia]} ${t.inicio}`} onClick={() => eliminarTurno(t.id)} className="rounded-lg bg-slate-900/60 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {detalleExt && (
        <Modal open onClose={() => setDetalleExt(null)} title={`${detalleExt.origen === "partido" ? "Partido de torneo" : detalleExt.origen === "evento" ? "Actividad de torneo" : "Cancha bloqueada"} · ${detalleExt.inicio}`}>
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-950 p-4">
              <p className="font-display text-lg font-black text-white">{detalleExt.titulo}</p>
              <p className="mt-1 text-sm text-slate-400">{detalleExt.detalle}</p>
              <div className="mt-3 flex flex-wrap gap-2"><Pill tono="sky"><Clock size={11} /> {detalleExt.inicio}–{detalleExt.fin}</Pill><Pill tono="lime"><MapPin size={11} /> {detalleExt.cancha}</Pill></div>
            </div>
            <Aviso tipo="info">Esta cancha está tomada por la Agenda de torneos, así que no se puede reservar a esa hora. Se modifica desde la Agenda.</Aviso>
            <button onClick={() => { setDetalleExt(null); irAgenda(); }} className={btnPrimario}><CalendarDays size={14} /> Ir a la Agenda</button>
          </div>
        </Modal>
      )}

      {detalle && (
        <Modal open onClose={() => setDetalle(null)} title={`${detalle.origen === "clase" ? "Clase" : "Turno"} · ${club.fechaCorta(fecha)} ${detalle.inicio}`}>
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-950 p-4">
              <p className="font-display text-lg font-black text-white">{detalle.titulo}</p>
              <p className="mt-1 text-sm text-slate-400">{detalle.detalle}</p>
              <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-300">
                <Pill tono="sky"><Clock size={11} /> {detalle.inicio}–{detalle.fin}</Pill>
                <Pill tono="lime"><MapPin size={11} /> {detalle.cancha}</Pill>
                {detalle.estado && <Pill tono={detalle.estado === "jugada" ? "lime" : detalle.estado === "pendiente" ? "amber" : "sky"}>{detalle.estado}</Pill>}
              </div>
            </div>
            {detalle.reserva && (
              <div className="flex flex-wrap gap-2">
                {detalle.reserva.estado !== "jugada" && (
                  <button onClick={() => { club.cobrarReserva(setData, detalle.reserva!); setDetalle(null); onAviso({ tipo: "ok", texto: `Turno jugado: ingreso de ${club.money(detalle.reserva!.monto || 0)} registrado en Caja.` }); }} className={btnPrimario}><Wallet size={14} /> Cobrar turno {club.money(detalle.reserva.monto || 0)}</button>
                )}
                <button onClick={() => { club.actualizarReserva(setData, detalle.reserva!.id, { estado: "cancelada" }); setDetalle(null); onAviso({ tipo: "info", texto: "Turno cancelado: la cancha quedó liberada." }); }} className={btnSecundario}><X size={14} /> Cancelar turno</button>
                <button onClick={() => { if (confirm("¿Eliminar el turno definitivamente?")) { setData((d) => ({ ...d, reservas: (d.reservas || []).filter((r) => r.id !== detalle.reserva!.id) })); setDetalle(null); onAviso({ tipo: "info", texto: "Turno eliminado." }); } }} className={btnPeligro}><Trash2 size={14} /> Eliminar</button>
              </div>
            )}
            {detalle.origen === "fijo" && <button onClick={() => { setDetalle(null); irAClases(); }} className={btnSecundario}>Ver clases</button>}
            {detalle.origen === "clase" && <button onClick={() => { setDetalle(null); irAClases(); }} className={btnPrimario}><GraduationCap size={14} /> Ir a Clases</button>}
          </div>
        </Modal>
      )}
    </div>
  );
}

function NuevoTurnoBtn({ data, canchas, sugerida, setData, onAviso, onCreado }: { data: AppData; canchas: string[]; sugerida?: string; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; onCreado: (fecha: string) => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormReserva>(() => ({ fecha: club.hoyISO(), inicio: "18:00", duracion: 60, cancha: canchas[0] || "Cancha 1", tipo: "suelto", jugadores: ["", "", "", ""], telefono: "", nota: "", monto: "", senia: "", metodo: "Efectivo" }));
  const set = (k: keyof FormReserva, v: string | number | string[]) => setForm((f) => ({ ...f, [k]: v }));
  const jugadores = form.jugadores.filter((n) => n.trim());
  const fin = club.sumarMin(form.inicio, Number(form.duracion) || 60);
  const guardar = () => {
    if (!form.inicio) return onAviso({ tipo: "error", texto: "Indicá la hora de inicio." });
    if (jugadores.length < 1) return onAviso({ tipo: "error", texto: "Elegí al menos un jugador para el turno." });
    // Mira turnos, turnos fijos, clases, partidos de torneo, actividades y bloqueos de la Agenda.
    const choque = form.tipo === "fijo"
      ? choqueSemanal(data, { dia: club.diaSemana(form.fecha), desde: form.fecha, inicio: form.inicio, fin, cancha: form.cancha })
      : (() => { const o = choqueCancha(data, { fecha: form.fecha, inicio: form.inicio, fin, cancha: form.cancha }); return o ? { fecha: form.fecha, ocupa: o } : undefined; })();
    if (choque) return onAviso({ tipo: "error", texto: `${mensajeChoque(choque.ocupa, choque.fecha)} Probá otra cancha u horario.` });
    club.crearReserva(setData, { fecha: form.fecha, inicio: form.inicio, fin, cancha: form.cancha, tipo: form.tipo, jugadores, telefono: form.telefono.trim(), nota: form.nota.trim(), estado: "confirmada", monto: Number(form.monto) || 0, senia: Number(form.senia) || 0, metodo: form.metodo });
    setOpen(false);
    onCreado(form.fecha);
    onAviso({ tipo: "ok", texto: `Turno ${form.tipo === "fijo" ? "fijo semanal" : "suelto"} reservado: ${club.fechaCorta(form.fecha)} ${form.inicio}–${fin} en ${form.cancha}.${Number(form.senia) > 0 ? ` Seña de ${club.money(Number(form.senia))} registrada en Caja.` : ""}` });
  };
  return (
    <>
      <button onClick={() => { if (sugerida) set("cancha", sugerida); setOpen(true); }} className={btnPrimario}><CalendarPlus size={15} /> Nuevo turno</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Nuevo turno" wide>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Fecha"><input type="date" value={form.fecha} onChange={(e) => set("fecha", e.target.value)} className={inputCls} /></Campo>
          <Campo label="Tipo de turno">
            <select value={form.tipo} onChange={(e) => set("tipo", e.target.value)} className={inputCls}>
              <option value="suelto">Suelto (solo esta fecha)</option>
              <option value="fijo">Fijo semanal (se repite cada {club.DIAS_SEMANA[club.diaSemana(form.fecha)].toLowerCase()})</option>
            </select>
          </Campo>
          <Campo label="Inicio"><input type="time" value={form.inicio} onChange={(e) => set("inicio", e.target.value)} className={inputCls} /></Campo>
          <Campo label="Duración">
            <select value={form.duracion} onChange={(e) => set("duracion", Number(e.target.value))} className={inputCls}>
              {[60, 90, 120].map((d) => <option key={d} value={d}>{d} minutos</option>)}
            </select>
          </Campo>
          <Campo label="Cancha">
            <select value={form.cancha} onChange={(e) => set("cancha", e.target.value)} className={inputCls}>{canchas.map((c) => <option key={c}>{c}</option>)}</select>
          </Campo>
          <Campo label="Teléfono de contacto"><input value={form.telefono} onChange={(e) => set("telefono", e.target.value)} placeholder="11 5555-5555" className={inputCls} /></Campo>
          <div className="sm:col-span-2">
            <p className={labelCls}>Jugadores del turno</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {form.jugadores.map((j, i) => (
                <select key={i} aria-label={`Jugador ${i + 1}`} value={j} onChange={(e) => { const copia = [...form.jugadores]; copia[i] = e.target.value; set("jugadores", copia); }} className={inputCls}>
                  <option value="">{i < 2 ? `Jugador ${i + 1}…` : `Opcional ${i + 1}…`}</option>
                  {data.jugadores_catalogo.map((p) => <option key={p.id} value={nombreCompleto(p)}>{nombreCompleto(p)}</option>)}
                </select>
              ))}
            </div>
          </div>
          <Campo label="Precio del turno ($)"><input type="number" min={0} value={form.monto} onChange={(e) => set("monto", e.target.value)} placeholder="0" className={inputCls} /></Campo>
          <Campo label="Seña ($)"><input type="number" min={0} value={form.senia} onChange={(e) => set("senia", e.target.value)} placeholder="0" className={inputCls} /></Campo>
          <Campo label="Medio de pago">
            <select value={form.metodo} onChange={(e) => set("metodo", e.target.value)} className={inputCls}>{club.METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}</select>
          </Campo>
          <Campo label="Nota"><input value={form.nota} onChange={(e) => set("nota", e.target.value)} placeholder="Ej: cumpleaños, palas de alquiler…" className={inputCls} /></Campo>
        </div>
        <p className="mt-3 text-xs text-slate-500">La seña se registra en Caja como ingreso de «Turnos»; el precio del turno se cobra desde el detalle del turno («Cobrar turno»).</p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={() => setOpen(false)} className={btnSecundario}>Cancelar</button>
          <button onClick={guardar} className={btnPrimario}><Plus size={14} /> Guardar turno {form.inicio}–{fin}</button>
        </div>
      </Modal>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Clases                                                               */
/* ------------------------------------------------------------------ */
const claseVacia = (cancha: string): Partial<Clase> => ({ nombre: "", profesor: "", nivel: "4ta", dia: 1, inicio: "18:00", fin: "19:00", cancha, cupo: 4, precio: 12000, activo: true, notas: "" });

function Clases({ data, setData, canchas, onAviso }: { data: AppData; setData: club.SetData; canchas: string[]; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void }) {
  const [form, setForm] = useState<Partial<Clase> | null>(null);
  const [alumnoSel, setAlumnoSel] = useState<Record<string, string>>({});
  const mes = club.mesISO();
  const clases = data.clases || [];
  const catalogo = data.jugadores_catalogo;

  const set = (k: keyof Clase, v: string | number | boolean) => setForm((f) => ({ ...(f || {}), [k]: v }));
  const guardar = () => {
    if (!form) return;
    if (!form.nombre?.trim() || !form.profesor?.trim()) return onAviso({ tipo: "error", texto: "La clase necesita nombre y profesor." });
    if ((form.fin || "") <= (form.inicio || "")) return onAviso({ tipo: "error", texto: "El horario de fin debe ser posterior al de inicio." });
    const choque = form.activo === false ? undefined : choqueSemanal(data, { dia: Number(form.dia) || 0, inicio: form.inicio || "", fin: form.fin || "", cancha: form.cancha || "" }, [`clase_${form.id}`]);
    if (choque) return onAviso({ tipo: "error", texto: `${mensajeChoque(choque.ocupa, choque.fecha)} Cambiá el día, el horario o la cancha de la clase.` });
    const lista = { ...form, id: form.id || uid("clase"), nombre: form.nombre.trim(), profesor: form.profesor.trim(), cupo: Number(form.cupo) || 4, precio: Number(form.precio) || 0, activo: form.activo !== false } as Clase;
    setData((d) => ({ ...d, clases: d.clases?.some((c) => c.id === lista.id) ? d.clases.map((c) => (c.id === lista.id ? lista : c)) : [...(d.clases || []), lista] }));
    setForm(null);
    onAviso({ tipo: "ok", texto: `Clase «${lista.nombre}» guardada.` });
  };
  const eliminar = (c: Clase) => {
    if (!confirm(`¿Eliminar la clase «${c.nombre}» y sus alumnos?`)) return;
    setData((d) => ({ ...d, clases: (d.clases || []).filter((x) => x.id !== c.id), clase_alumnos: (d.clase_alumnos || []).filter((a) => a.claseId !== c.id) }));
    onAviso({ tipo: "info", texto: "Clase eliminada." });
  };
  const inscribir = (c: Clase) => {
    const id = alumnoSel[c.id];
    if (!id) return;
    if (club.cupoLibre(data, c) <= 0) return onAviso({ tipo: "error", texto: `La clase «${c.nombre}» está completa (${c.cupo}/${c.cupo}).` });
    club.inscribirAlumno(setData, c.id, id);
    setAlumnoSel((s) => ({ ...s, [c.id]: "" }));
    onAviso({ tipo: "ok", texto: `${club.nombreDe(data, id)} se inscribió en «${c.nombre}».` });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-400">{clases.length} clase{clases.length === 1 ? "" : "s"} · {clases.reduce((n, c) => n + club.alumnosDeClase(data, c.id).length, 0)} alumnos inscriptos{(data.profesores || []).length === 0 ? " · Cargá el plantel en la solapa Profesores para elegir el profe de cada clase" : ""}</p>
        <button onClick={() => setForm(claseVacia(canchas[0] || "Cancha 1"))} className={btnPrimario}><Plus size={14} /> Nueva clase</button>
      </div>
      {clases.length === 0 && <Empty icon={<GraduationCap size={28} />} title="Todavía no hay clases" desc="Creá la primera clase con su profesor, día, horario, cupo y precio. Después inscribí alumnos y registrá los pagos del mes." action={<button onClick={() => setForm(claseVacia(canchas[0] || "Cancha 1"))} className={btnPrimario}><Plus size={14} /> Nueva clase</button>} />}
      <div className="grid gap-4 xl:grid-cols-2">
        {clases.map((c) => {
          const alumnos = club.alumnosDeClase(data, c.id);
          const libres = club.cupoLibre(data, c);
          const inscriptos = new Set(alumnos.map((a) => a.jugadorId));
          const disponibles = catalogo.filter((j) => !inscriptos.has(j.id));
          const pagosMes = alumnos.filter((a) => club.pagoDeClase(data, c.id, a.jugadorId, mes)).length;
          return (
            <Card key={c.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-black text-white">{c.nombre}</h3>
                  <p className="text-sm text-slate-400">{c.profesor} · Nivel {c.nivel}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Pill tono="sky"><Clock size={11} /> {club.DIAS_SEMANA[c.dia]} {c.inicio}–{c.fin}</Pill>
                    <Pill tono="lime"><MapPin size={11} /> {c.cancha}</Pill>
                    <Pill tono={libres > 0 ? "lime" : "rose"}>{alumnos.length}/{c.cupo} alumnos</Pill>
                    <Pill tono="amber">{club.money(c.precio)} / mes</Pill>
                    {!c.activo && <Pill tono="slate">Inactiva</Pill>}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button aria-label={`Editar clase ${c.nombre}`} onClick={() => setForm({ ...c })} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><Pencil size={14} /></button>
                  <button aria-label={`Eliminar clase ${c.nombre}`} onClick={() => eliminar(c)} className="rounded-lg bg-slate-800 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={14} /></button>
                </div>
              </div>

              <div className="mt-4 rounded-xl bg-slate-950/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Alumnos · pagos de {mes}</p>
                  <span className="text-[11px] font-bold text-slate-400">{pagosMes}/{alumnos.length || 0} al día</span>
                </div>
                {alumnos.length === 0 && <p className="mt-2 text-xs text-slate-500">Sin alumnos inscriptos.</p>}
                <ul className="mt-2 space-y-2">
                  {alumnos.map((a) => {
                    const j = catalogo.find((x) => x.id === a.jugadorId);
                    const pago = club.pagoDeClase(data, c.id, a.jugadorId, mes);
                    return (
                      <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-900/80 px-3 py-2">
                        <Avatar nombre={j ? nombreCompleto(j) : "?"} foto={j?.foto} size={30} />
                        <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{j ? nombreCompleto(j) : "Jugador eliminado"}</span>
                        <Pill tono={pago ? "lime" : "amber"}>{pago ? `Pagó ${club.money(pago.monto)}` : "Pendiente"}</Pill>
                        {!pago && <button onClick={() => { club.registrarPagoClase(setData, { claseId: c.id, jugadorId: a.jugadorId, mes, monto: c.precio, metodo: "Efectivo", clase: c.nombre }); onAviso({ tipo: "ok", texto: `Pago de ${club.money(c.precio)} de ${j ? nombreCompleto(j) : "alumno"} registrado en Caja.` }); }} className="rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-lime-300"><Wallet size={12} className="mr-1 inline" /> Cobrar</button>}
                        <button aria-label="Quitar alumno" onClick={() => { club.quitarAlumno(setData, a.id); onAviso({ tipo: "info", texto: "Alumno dado de baja de la clase." }); }} className="rounded-full bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-500/20"><UserMinus size={13} /></button>
                      </li>
                    );
                  })}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select aria-label={`Alumno para ${c.nombre}`} value={alumnoSel[c.id] || ""} onChange={(e) => setAlumnoSel((s) => ({ ...s, [c.id]: e.target.value }))} className={`${inputCls} min-w-0 flex-1`}>
                    <option value="">Elegir alumno para inscribir…</option>
                    {disponibles.map((j) => <option key={j.id} value={j.id}>{nombreCompleto(j)} · {j.categoria || "sin cat."}</option>)}
                  </select>
                  <button onClick={() => inscribir(c)} disabled={!alumnoSel[c.id] || libres <= 0} className={btnSecundario}><UserPlus size={14} /> Inscribir</button>
                </div>
                {libres <= 0 && <p className="mt-2 text-[11px] font-bold text-rose-300">Cupo completo: liberá un lugar para inscribir a otro alumno.</p>}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar clase" : "Nueva clase"} wide>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Nombre de la clase" className="sm:col-span-2"><input value={form.nombre || ""} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej: Escuelita 4ta turno noche" className={inputCls} /></Campo>
            <Campo label="Profesor">
              <select
                aria-label="Profesor del plantel"
                value={form.profesorId || ""}
                onChange={(e) => {
                  const p = (data.profesores || []).find((x) => x.id === e.target.value);
                  setForm((f) => ({ ...(f || {}), profesorId: p ? p.id : null, profesor: p ? p.nombre : (f?.profesor || "") }));
                }}
                className={`${inputCls} mb-2`}
              >
                <option value="">Elegir profe del plantel…</option>
                {(data.profesores || []).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {club.money(p.precioHora)}/h</option>)}
              </select>
              <input value={form.profesor || ""} onChange={(e) => setForm((f) => ({ ...(f || {}), profesor: e.target.value, profesorId: (data.profesores || []).find((p) => p.nombre.trim().toLowerCase() === e.target.value.trim().toLowerCase())?.id ?? null }))} placeholder="Nombre del profe (o escribilo si no está en el plantel)" className={inputCls} />
            </Campo>
            <Campo label="Nivel"><select value={form.nivel || "4ta"} onChange={(e) => set("nivel", e.target.value)} className={inputCls}>{NIVELES.map((n) => <option key={n}>{n}</option>)}</select></Campo>
            <Campo label="Día"><select value={form.dia ?? 1} onChange={(e) => set("dia", Number(e.target.value))} className={inputCls}>{club.DIAS_SEMANA.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Campo>
            <Campo label="Cancha"><select value={form.cancha || ""} onChange={(e) => set("cancha", e.target.value)} className={inputCls}>{canchas.map((c) => <option key={c}>{c}</option>)}</select></Campo>
            <Campo label="Inicio"><input type="time" value={form.inicio || ""} onChange={(e) => set("inicio", e.target.value)} className={inputCls} /></Campo>
            <Campo label="Fin"><input type="time" value={form.fin || ""} onChange={(e) => set("fin", e.target.value)} className={inputCls} /></Campo>
            <Campo label="Cupo de alumnos"><input type="number" min={1} value={form.cupo ?? 4} onChange={(e) => set("cupo", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Precio mensual ($)"><input type="number" min={0} value={form.precio ?? 0} onChange={(e) => set("precio", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Notas" className="sm:col-span-2"><input value={form.notas || ""} onChange={(e) => set("notas", e.target.value)} className={inputCls} /></Campo>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-200 sm:col-span-2"><input type="checkbox" checked={form.activo !== false} onChange={(e) => set("activo", e.target.checked)} className="h-4 w-4 accent-lime-400" /> Clase activa (aparece en el calendario)</label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button onClick={() => setForm(null)} className={btnSecundario}>Cancelar</button>
              <button onClick={guardar} className={btnPrimario}><Plus size={14} /> Guardar clase</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Falta uno · sugerencias de reemplazo                                 */
/* ------------------------------------------------------------------ */
function FaltaUno({ data, setData, onAviso, irACalendario }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; irACalendario: () => void }) {
  const hoy = club.hoyISO();
  const [turnoId, setTurnoId] = useState("");
  const [faltaClave, setFaltaClave] = useState("");
  const [cat, setCat] = useState("");
  const [pos, setPos] = useState("");
  const [gen, setGen] = useState("");
  const [asignado, setAsignado] = useState<string | null>(null);

  const reservas = useMemo(
    () => (data.reservas || []).filter((r) => r.estado !== "cancelada" && r.fecha >= hoy && r.jugadores.length > 0).sort((a, b) => `${a.fecha}T${a.inicio}`.localeCompare(`${b.fecha}T${b.inicio}`)).slice(0, 40),
    [data.reservas, hoy],
  );
  const reserva = reservas.find((r) => r.id === turnoId);
  const catalogo = data.jugadores_catalogo;

  const elegirTurno = (id: string) => {
    setTurnoId(id); setFaltaClave(""); setAsignado(null);
    const r = reservas.find((x) => x.id === id);
    if (r) {
      const j = buscarJugador(catalogo, r.jugadores[0]);
      setCat(j ? normalizarCategoria(j.categoria) : ""); setPos(j ? normalizarPosicion(j.posicion) : ""); setGen(j ? normalizarGenero(j.genero) : "");
    }
  };
  const elegirFalta = (clave: string) => {
    setFaltaClave(clave); setAsignado(null);
    const j = buscarJugador(catalogo, clave);
    if (j) { setCat(normalizarCategoria(j.categoria)); setPos(normalizarPosicion(j.posicion)); setGen(normalizarGenero(j.genero)); }
  };

  const sugerencias = useMemo(() => {
    if (!reserva || !faltaClave) return [];
    const excluir = [...reserva.jugadores, ...(reserva.jugadores.length ? [] : [])];
    return club.sugerirReemplazos(data, { categoria: cat || undefined, posicion: pos || undefined, genero: gen || undefined, excluir, limite: 6 });
  }, [data, reserva, faltaClave, cat, pos, gen]);

  const asignar = (nombreNuevo: string, jugadorId: string) => {
    if (!reserva || !faltaClave) return;
    club.reemplazarEnReserva(setData, reserva.id, faltaClave, nombreNuevo);
    setAsignado(nombreNuevo);
    const j = catalogo.find((x) => x.id === jugadorId);
    onAviso({ tipo: "ok", texto: `${nombreNuevo} entra en lugar de ${faltaClave} en el turno del ${club.fechaCorta(reserva.fecha)} ${reserva.inicio} (${reserva.cancha}).${j?.telefono ? ` Contactalo al ${j.telefono} para confirmar.` : ""}` });
  };

  const mensajeWa = (nombreNuevo: string) => {
    const texto = `Hola ${nombreNuevo.split(" ")[0]}! Se bajó ${faltaClave} del turno del ${club.fechaCorta(reserva?.fecha || "")} a las ${reserva?.inicio} en ${reserva?.cancha}. ¿Te sumás?`;
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><UserX size={18} className="text-lime-400" /> Se bajó un jugador: ¿a quién llamamos?</h3>
        <p className="mt-1 text-sm text-slate-400">Elegí el turno y quién se baja. El sistema sugiere reemplazos por categoría y posición (primero los de la misma categoría y mismo lado de la cancha). Podés ajustar los filtros y asignarlo con un clic.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Campo label="Turno con lugar libre">
            <select value={turnoId} onChange={(e) => elegirTurno(e.target.value)} className={inputCls}>
              <option value="">Elegir turno…</option>
              {reservas.map((r) => <option key={r.id} value={r.id}>{club.fechaCorta(r.fecha)} {r.inicio} · {r.cancha} · {r.jugadores.join(" / ")}</option>)}
            </select>
          </Campo>
          <Campo label="Jugador que se baja">
            <select value={faltaClave} onChange={(e) => elegirFalta(e.target.value)} className={inputCls} disabled={!reserva}>
              <option value="">{reserva ? "Elegir jugador…" : "Primero elegí el turno"}</option>
              {(reserva?.jugadores || []).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </Campo>
          <Campo label="Categoría buscada">
            <select value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>
              <option value="">Cualquiera</option>
              {["8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra"].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Campo>
          <div className="grid grid-cols-2 gap-2">
            <Campo label="Posición">
              <select value={pos} onChange={(e) => setPos(e.target.value)} className={inputCls}>
                <option value="">Cualquiera</option>
                <option>Drive</option><option>Revés</option><option>Ambos</option>
              </select>
            </Campo>
            <Campo label="Género">
              <select value={gen} onChange={(e) => setGen(e.target.value)} className={inputCls}>
                <option value="">Cualquiera</option>
                <option>Dama</option><option>Caballero</option>
              </select>
            </Campo>
          </div>
        </div>
        {reservas.length === 0 && (
          <p className="mt-3 text-sm text-slate-400">No hay turnos próximos con jugadores anotados. <button onClick={irACalendario} className="font-bold text-lime-400 underline">Cargá un turno en el calendario</button>.</p>
        )}
      </Card>

      {reserva && faltaClave && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-black text-white">Reemplazos sugeridos para {faltaClave}</h3>
            <span className="text-xs text-slate-500">Ordenados por compatibilidad de categoría y posición</span>
          </div>
          {sugerencias.length === 0 && <Empty icon={<Users size={28} />} title="Sin candidatos" desc="No hay jugadores del catálogo que coincidan. Probá ampliar la categoría o la posición." />}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {sugerencias.map((s) => {
              return (
                <Card key={s.jugador.id} className={`p-4 ${asignado === club.nombreDe(data, s.jugador.nombre) ? "border-lime-400/60" : ""}`}>
                  <div className="flex items-start gap-3">
                    <Avatar nombre={nombreCompleto(s.jugador)} foto={s.jugador.foto} size={44} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display font-black text-white">{nombreCompleto(s.jugador)}</p>
                      <p className="text-xs text-slate-400">{s.jugador.categoria || "sin categoría"} · {s.jugador.posicion || "sin posición"} · {s.jugador.genero || "—"}</p>
                    </div>
                    <span className="rounded-full bg-lime-400/15 px-2 py-1 text-[11px] font-black text-lime-300">{s.puntaje} pts</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">{s.motivos.map((m) => <span key={m} className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">{m}</span>)}</div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => asignar(club.nombreDe(data, s.jugador.nombre), s.jugador.id)} disabled={!!asignado} className={btnPrimario}><UserPlus size={14} /> {asignado ? "Asignado" : "Asignar reemplazo"}</button>
                    <a href={s.jugador.telefono ? `https://wa.me/${s.jugador.telefono.replace(/\D/g, "")}?text=${encodeURIComponent(mensajeWa(club.nombreDe(data, s.jugador.nombre)))}` : mensajeWa(club.nombreDe(data, s.jugador.nombre))} target="_blank" rel="noreferrer" className={btnSecundario}><MessageCircle size={14} /> WhatsApp{s.jugador.telefono ? "" : " (elegir contacto)"}</a>
                  </div>
                </Card>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">Al asignar, el turno conserva fecha, hora y cancha: solo cambia el nombre del jugador que se bajó.</p>
        </div>
      )}
    </div>
  );
}
