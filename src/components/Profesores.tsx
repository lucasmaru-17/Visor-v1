import { useMemo, useState } from "react";
import {
  GraduationCap, Plus, Pencil, Trash2, Clock, MapPin, CalendarDays, Wallet, Users,
  MessageCircle, Save, CheckCircle2, CalendarPlus, AlertTriangle,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { Clase, Profesor } from "../lib/tipos";
import { nombreCompleto } from "../lib/players";
import { Avatar, Card, Empty, Modal, inputCls } from "./ui";
import { Campo, PageHeader, Pill, btnPeligro, btnPrimario, btnSecundario } from "./comunes";
import * as club from "../lib/club";
import { nombresCanchas } from "../lib/canchas";
import { choqueSemanal, mensajeChoque } from "../lib/ocupacion";

type Props = { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void };

export const NIVELES_PROFE = ["Iniciación", "8va", "7ma", "6ta", "5ta", "4ta", "3ra", "2da", "1ra", "Libre", "Damas", "Caballeros", "Mixto", "Menores"];

const profeVacio = (): Profesor => ({ id: "", nombre: "", telefono: "", niveles: [], precioHora: 15000, porcentaje: 50, activo: true, notas: "" });

/** Clases que dicta un profe: por id o, si la clase es vieja, por nombre. */
export function clasesDeProfesor(data: AppData, p: Profesor): Clase[] {
  return (data.clases || []).filter((c) => (c.profesorId ? c.profesorId === p.id : (c.profesor || "").trim().toLowerCase() === p.nombre.trim().toLowerCase()));
}

export function horasDeProfesor(data: AppData, p: Profesor): number {
  return clasesDeProfesor(data, p).reduce((n, c) => n + Math.max(0, club.horaAMin(c.fin) - club.horaAMin(c.inicio)) / 60, 0);
}

export default function ProfesoresPanel({ data, setData, onAviso }: Props) {
  const profesores = data.profesores || [];
  const [form, setForm] = useState<Profesor | null>(null);
  const [claseForm, setClaseForm] = useState<{ profe: Profesor; clase: Partial<Clase> } | null>(null);
  const [verAgenda, setVerAgenda] = useState(true);

  const canchas = useMemo(() => nombresCanchas(data), [data]);

  const set = (k: keyof Profesor, v: string | number | boolean | string[] | undefined) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const guardarProfe = () => {
    if (!form) return;
    if (!form.nombre.trim()) return onAviso({ tipo: "error", texto: "El profesor necesita un nombre." });
    if (!Number.isFinite(Number(form.precioHora)) || Number(form.precioHora) < 0) return onAviso({ tipo: "error", texto: "El precio por hora debe ser un número mayor o igual a 0." });
    const nuevo: Profesor = {
      ...form, id: form.id || uid("profe"), nombre: form.nombre.trim(), telefono: (form.telefono || "").trim(),
      niveles: form.niveles || [], precioHora: Number(form.precioHora) || 0, porcentaje: Math.min(100, Math.max(0, Number(form.porcentaje) || 0)),
      activo: form.activo !== false, notas: (form.notas || "").trim(),
    };
    setData((d) => ({ ...d, profesores: (d.profesores || []).some((p) => p.id === nuevo.id) ? (d.profesores || []).map((p) => (p.id === nuevo.id ? nuevo : p)) : [...(d.profesores || []), nuevo] }));
    setForm(null);
    onAviso({ tipo: "ok", texto: `Profesor ${nuevo.nombre} guardado: ${club.money(nuevo.precioHora)} por hora${nuevo.niveles?.length ? ` · niveles ${nuevo.niveles.join(", ")}` : ""}.` });
  };

  const eliminarProfe = (p: Profesor) => {
    const clases = clasesDeProfesor(data, p);
    if (!confirm(`¿Eliminar a ${p.nombre} del plantel?${clases.length ? ` Sus ${clases.length} clase(s) quedan sin profe asignado.` : ""}`)) return;
    setData((d) => ({
      ...d,
      profesores: (d.profesores || []).filter((x) => x.id !== p.id),
      clases: (d.clases || []).map((c) => ((c.profesorId === p.id) ? { ...c, profesorId: null } : c)),
    }));
    onAviso({ tipo: "info", texto: "Profesor eliminado del plantel." });
  };

  const dictarClase = (p: Profesor) => {
    setClaseForm({
      profe: p,
      clase: { nombre: "", nivel: p.niveles?.[0] || "4ta", dia: 1, inicio: "18:00", fin: "19:00", cancha: canchas[0] || "Cancha 1", cupo: 4, precio: p.precioHora, activo: true },
    });
  };
  const guardarClase = () => {
    if (!claseForm) return;
    const c = claseForm.clase;
    if (!c.nombre?.trim()) return onAviso({ tipo: "error", texto: "La clase necesita un nombre." });
    if ((c.fin || "") <= (c.inicio || "")) return onAviso({ tipo: "error", texto: "El horario de fin debe ser posterior al de inicio." });
    const choque = choqueSemanal(data, { dia: Number(c.dia) || 0, inicio: c.inicio || "18:00", fin: c.fin || "19:00", cancha: c.cancha || canchas[0] || "" });
    if (choque) return onAviso({ tipo: "error", texto: `${mensajeChoque(choque.ocupa, choque.fecha)} Elegí otro día, horario o cancha.` });
    const nueva: Clase = {
      id: uid("clase"), nombre: c.nombre.trim(), profesor: claseForm.profe.nombre, profesorId: claseForm.profe.id,
      nivel: c.nivel || "Libre", dia: Number(c.dia) || 0, inicio: c.inicio || "18:00", fin: c.fin || "19:00",
      cancha: c.cancha || canchas[0] || "Cancha 1", cupo: Math.max(1, Number(c.cupo) || 4), precio: Math.max(0, Number(c.precio) || 0), activo: true, notas: "",
    };
    setData((d) => ({ ...d, clases: [...(d.clases || []), nueva] }));
    setClaseForm(null);
    onAviso({ tipo: "ok", texto: `Clase «${nueva.nombre}» asignada a ${claseForm.profe.nombre}: ${club.DIAS_SEMANA[nueva.dia]} ${nueva.inicio}–${nueva.fin} en ${nueva.cancha}.` });
  };

  // Ocupación semanal: todas las clases del club agrupadas por día, con su profe.
  const agendaSemanal = useMemo(() => club.DIAS_SEMANA.map((dia, i) => ({
    dia, i,
    bloques: (data.clases || []).filter((c) => c.activo && c.dia === i).sort((a, b) => a.inicio.localeCompare(b.inicio)),
  })), [data.clases]);

  const horasTotales = profesores.reduce((n, p) => n + horasDeProfesor(data, p), 0);
  const ingresoEstimado = profesores.reduce((n, p) => n + horasDeProfesor(data, p) * 4 * (Number(p.precioHora) || 0), 0);
  const clasesSinProfe = (data.clases || []).filter((c) => !profesores.some((p) => (c.profesorId ? c.profesorId === p.id : (c.profesor || "").trim().toLowerCase() === p.nombre.trim().toLowerCase())));

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<GraduationCap className="text-lime-400" size={23} />}
        titulo="Profesores"
        descripcion="Plantel de profesores del club: sus datos, el precio de cada hora, los niveles que enseñan, las clases que dictan y los horarios que ocupan en la semana."
      >
        <button onClick={() => setForm(profeVacio())} className={btnPrimario}><Plus size={15} /> Nuevo profesor</button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="p-5"><p className="font-display text-3xl font-black text-white">{profesores.filter((p) => p.activo !== false).length}</p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">Profes activos</p><p className="mt-1 text-xs text-slate-500">{profesores.length} en el plantel</p></Card>
        <Card className="p-5"><p className="font-display text-3xl font-black text-sky-300">{horasTotales.toLocaleString("es-AR")} <span className="text-base text-slate-500">hs</span></p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">Horas de clase por semana</p><p className="mt-1 text-xs text-slate-500">{(data.clases || []).filter((c) => c.activo).length} clases activas</p></Card>
        <Card className="p-5"><p className="font-display text-3xl font-black text-lime-400">{club.money(ingresoEstimado)}</p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">Costo mensual estimado</p><p className="mt-1 text-xs text-slate-500">Horas semanales × 4 × precio hora</p></Card>
        <Card className="p-5"><p className="font-display text-3xl font-black text-amber-300">{clasesSinProfe.length}</p><p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">Clases sin profe del plantel</p><p className="mt-1 text-xs text-slate-500">Asignalas desde la solapa Clases</p></Card>
      </div>

      {profesores.length === 0 ? (
        <Empty
          icon={<GraduationCap size={28} />}
          title="Todavía no hay profesores cargados"
          desc="Cargá el plantel: nombre, teléfono, niveles que enseña y el precio de cada hora. Después creá sus clases y mirá los horarios que ocupa en la semana."
          action={<button onClick={() => setForm(profeVacio())} className={btnPrimario}><Plus size={14} /> Cargar primer profesor</button>}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {profesores.map((p) => {
            const clases = clasesDeProfesor(data, p);
            const horas = horasDeProfesor(data, p);
            const alumnos = clases.reduce((n, c) => n + club.alumnosDeClase(data, c.id).length, 0);
            const wa = p.telefono ? `https://wa.me/${p.telefono.replace(/\D/g, "")}?text=${encodeURIComponent(`Hola ${p.nombre.split(" ")[0]}! Te escribo por las clases del club.`)}` : null;
            return (
              <Card key={p.id} className={`p-5 ${p.activo === false ? "opacity-70" : ""}`}>
                <div className="flex flex-wrap items-start gap-3">
                  <Avatar nombre={p.nombre} size={48} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-lg font-black text-white">{p.nombre}</p>
                    <p className="text-xs text-slate-400">{p.telefono || "Sin teléfono"} {p.activo === false ? "· Inactivo" : ""}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Pill tono="amber"><Wallet size={11} /> {club.money(p.precioHora)} / hora</Pill>
                      <Pill tono="sky"><Clock size={11} /> {horas.toLocaleString("es-AR")} hs/sem</Pill>
                      <Pill tono="lime"><CalendarDays size={11} /> {clases.length} clase{clases.length === 1 ? "" : "s"}</Pill>
                      <Pill tono="violet"><Users size={11} /> {alumnos} alumno{alumnos === 1 ? "" : "s"}</Pill>
                    </div>
                    {(p.niveles || []).length > 0 && <p className="mt-2 text-[11px] text-slate-400"><span className="font-bold uppercase tracking-wider text-slate-500">Niveles:</span> {(p.niveles || []).join(", ")}</p>}
                    {p.notas && <p className="mt-1 text-[11px] text-slate-500">{p.notas}</p>}
                  </div>
                  <div className="flex gap-1.5">
                    <button aria-label={`Editar profesor ${p.nombre}`} onClick={() => setForm({ ...p, niveles: [...(p.niveles || [])] })} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><Pencil size={14} /></button>
                    <button aria-label={`Eliminar profesor ${p.nombre}`} onClick={() => eliminarProfe(p)} className="rounded-lg bg-slate-800 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={14} /></button>
                  </div>
                </div>

                <div className="mt-4 rounded-xl bg-slate-950/70 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Sus clases y horarios</p>
                  {clases.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">Todavía no tiene clases asignadas.</p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {[...clases].sort((a, b) => a.dia - b.dia || a.inicio.localeCompare(b.inicio)).map((c) => (
                        <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-900/80 px-3 py-2 text-xs">
                          <span className="w-20 shrink-0 font-bold text-slate-200">{club.DIAS_CORTOS[c.dia]} {c.inicio}–{c.fin}</span>
                          <span className="min-w-0 flex-1 truncate font-bold text-white">{c.nombre}</span>
                          <span className="inline-flex items-center gap-1 text-slate-400"><MapPin size={11} /> {c.cancha}</span>
                          <span className="text-slate-400">{club.alumnosDeClase(data, c.id).length}/{c.cupo}</span>
                          <span className="font-bold text-lime-300">{club.money(c.precio)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button onClick={() => dictarClase(p)} className={btnSecundario}><CalendarPlus size={14} /> Dar clase</button>
                    {wa && <a href={wa} target="_blank" rel="noreferrer" className={btnSecundario}><MessageCircle size={14} /> WhatsApp</a>}
                    <span className="ml-auto text-[11px] text-slate-500">Ingreso estimado: <strong className="text-lime-300">{club.money(horas * 4 * (Number(p.precioHora) || 0))}</strong> / mes</span>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><CalendarDays size={17} className="text-lime-400" /> Horarios ocupados en la semana</h3>
            <p className="mt-1 text-xs text-slate-500">Todas las clases del club por día, con su profe, cancha y horario. El calendario de Reservas muestra lo mismo sobre la grilla de canchas.</p>
          </div>
          <button onClick={() => setVerAgenda((v) => !v)} className={btnSecundario}>{verAgenda ? "Ocultar" : "Ver agenda semanal"}</button>
        </div>
        {verAgenda && (
          <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {agendaSemanal.map((d) => (
              <div key={d.dia} className={`rounded-2xl border p-3 ${d.bloques.length ? "border-slate-700 bg-slate-950/70" : "border-slate-800 bg-slate-950/40"}`}>
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{d.dia}</p>
                {d.bloques.length === 0 ? <p className="mt-2 text-xs text-slate-500">Sin clases</p> : (
                  <ul className="mt-2 space-y-1.5">
                    {d.bloques.map((c) => (
                      <li key={c.id} className="rounded-lg bg-slate-900/80 px-2.5 py-1.5 text-[11px]">
                        <p className="font-bold text-white">{c.inicio}–{c.fin} · {c.cancha}</p>
                        <p className="truncate text-slate-300">{c.nombre}</p>
                        <p className="truncate text-slate-500">{c.profesor || "Sin profe"}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
        {clasesSinProfe.length > 0 && (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200"><AlertTriangle size={14} className="mt-0.5 shrink-0" /><span>Hay {clasesSinProfe.length} clase(s) cuyo profe no está en el plantel: {clasesSinProfe.map((c) => `«${c.nombre}» (${c.profesor || "sin nombre"})`).join(", ")}. Podés asignárselas desde la solapa Clases.</span></p>
        )}
      </Card>

      {/* Modal profesor */}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar profesor" : "Nuevo profesor"} wide>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Nombre y apellido" className="sm:col-span-2"><input value={form.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej: Santi Pérez" className={inputCls} /></Campo>
            <Campo label="Teléfono / WhatsApp"><input value={form.telefono || ""} onChange={(e) => set("telefono", e.target.value)} placeholder="11 5555-5555" className={inputCls} /></Campo>
            <Campo label="Precio por hora ($)"><input type="number" min={0} value={form.precioHora} onChange={(e) => set("precioHora", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Porcentaje que se lleva (%)"><input type="number" min={0} max={100} value={form.porcentaje ?? 0} onChange={(e) => set("porcentaje", Number(e.target.value))} className={inputCls} /></Campo>
            <div className="flex items-end">
              <label className="flex w-full items-center gap-2 rounded-xl bg-slate-950 px-3 py-2.5 text-sm font-bold text-slate-200"><input type="checkbox" checked={form.activo !== false} onChange={(e) => set("activo", e.target.checked)} className="h-4 w-4 accent-lime-400" /> Profesor activo</label>
            </div>
            <div className="sm:col-span-2">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Niveles que enseña</p>
              <div className="flex flex-wrap gap-2">
                {NIVELES_PROFE.map((n) => {
                  const activo = (form.niveles || []).includes(n);
                  return (
                    <button key={n} type="button" onClick={() => set("niveles", activo ? (form.niveles || []).filter((x) => x !== n) : [...(form.niveles || []), n])} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${activo ? "border-lime-400 bg-lime-400/15 text-lime-200" : "border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500"}`}>{n}</button>
                  );
                })}
              </div>
            </div>
            <Campo label="Notas" className="sm:col-span-2"><input value={form.notas || ""} onChange={(e) => set("notas", e.target.value)} placeholder="Ej: disponible martes y jueves a la tarde" className={inputCls} /></Campo>
            <div className="flex justify-end gap-2 sm:col-span-2">
              {form.id && <button onClick={() => eliminarProfe(form)} className={btnPeligro}><Trash2 size={14} /> Eliminar</button>}
              <button onClick={() => setForm(null)} className={btnSecundario}>Cancelar</button>
              <button onClick={guardarProfe} className={btnPrimario}><Save size={14} /> Guardar profesor</button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal clase del profe */}
      <Modal open={!!claseForm} onClose={() => setClaseForm(null)} title={claseForm ? `Nueva clase de ${claseForm.profe.nombre}` : "Nueva clase"} wide>
        {claseForm && (() => {
          const c = claseForm.clase; const s = (k: keyof Clase, v: string | number) => setClaseForm((f) => (f ? { ...f, clase: { ...f.clase, [k]: v } } : f));
          return (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 rounded-xl bg-slate-950 px-3 py-2.5 text-xs text-slate-300">Profesor: <strong className="text-white">{claseForm.profe.nombre}</strong> · {club.money(claseForm.profe.precioHora)} por hora</div>
              <Campo label="Nombre de la clase" className="sm:col-span-2"><input value={c.nombre || ""} onChange={(e) => s("nombre", e.target.value)} placeholder="Ej: Escuelita 4ta turno noche" className={inputCls} /></Campo>
              <Campo label="Nivel"><select value={c.nivel || "Libre"} onChange={(e) => s("nivel", e.target.value)} className={inputCls}>{NIVELES_PROFE.map((n) => <option key={n}>{n}</option>)}</select></Campo>
              <Campo label="Día"><select value={c.dia ?? 1} onChange={(e) => s("dia", Number(e.target.value))} className={inputCls}>{club.DIAS_SEMANA.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></Campo>
              <Campo label="Inicio"><input type="time" value={c.inicio || "18:00"} onChange={(e) => s("inicio", e.target.value)} className={inputCls} /></Campo>
              <Campo label="Fin"><input type="time" value={c.fin || "19:00"} onChange={(e) => s("fin", e.target.value)} className={inputCls} /></Campo>
              <Campo label="Cancha"><select value={c.cancha || canchas[0]} onChange={(e) => s("cancha", e.target.value)} className={inputCls}>{canchas.map((x) => <option key={x}>{x}</option>)}</select></Campo>
              <Campo label="Cupo de alumnos"><input type="number" min={1} value={c.cupo ?? 4} onChange={(e) => s("cupo", Number(e.target.value))} className={inputCls} /></Campo>
              <Campo label="Precio mensual por alumno ($)" className="sm:col-span-2"><input type="number" min={0} value={c.precio ?? 0} onChange={(e) => s("precio", Number(e.target.value))} className={inputCls} /></Campo>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <button onClick={() => setClaseForm(null)} className={btnSecundario}>Cancelar</button>
                <button onClick={guardarClase} className={btnPrimario}><CheckCircle2 size={14} /> Crear clase</button>
              </div>
            </div>
          );
        })()}
      </Modal>
      <p className="text-xs text-slate-500">Los alumnos y pagos de cada clase se gestionan en <strong className="text-slate-300">Reservas → Clases</strong>. Los alumnos del club se eligen del padrón de <strong className="text-slate-300">Jugadores</strong> ({data.jugadores_catalogo.length} cargados{data.jugadores_catalogo.length ? `, por ejemplo ${nombreCompleto(data.jugadores_catalogo[0])}` : ""}).</p>
    </div>
  );
}
