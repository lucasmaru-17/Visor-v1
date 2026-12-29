import { logrosJugador } from "../lib/competicion";
import { useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Award, Camera, CheckCircle2, ChevronRight, Crown, Eye, Info, Medal,
  NotebookPen, Pencil, Phone, Plus, Search, ShieldCheck, Trash2, TrendingDown, TrendingUp,
  Trophy, UserPlus, Users, X,
} from "lucide-react";
import type { AppData, AjusteRanking, CategoriaJugador, GeneroJugador, Jugador, Torneo } from "../lib/logic";
import { CATEGORIAS_JUGADOR, GENEROS_JUGADOR, POSICIONES_JUGADOR, uid } from "../lib/logic";
import {
  aplicarMovimientos, buscarJugador, categoriaAscenso, categoriaDescenso, estadisticasJugadores, etiquetaGenero,
  MIN_PARTIDOS_RANKING, movimientosSugeridos, actualizarNombresParejas, nombreCompleto, nombreMostrar, nombreVisible, normalizarCategoria,
  normalizarGenero, normalizarJugador, normalizarPosicion, rankingCategoria, type MovimientoSugerido,
} from "../lib/players";
import { Avatar, Badge, Card, Empty, Modal, StatCard, inputCls, labelCls } from "./ui";
import { updateTorneo } from "./views";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";

interface FormState {
  id?: string;
  nombre: string;
  apellido: string;
  apodo: string;
  usarApodo: boolean;
  foto: string | null;
  posicion: string;
  categoria: CategoriaJugador;
  telefono: string;
  genero: string;
  notas: string;
}

const emptyForm: FormState = { nombre: "", apellido: "", apodo: "", usarApodo: false, foto: null, posicion: "Drive", categoria: "8va", telefono: "", genero: "Dama", notas: "" };

function formDesde(j: Jugador): FormState {
  const n = normalizarJugador(j);
  return { id: j.id, nombre: n.nombre, apellido: n.apellido || "", apodo: n.apodo || "", usarApodo: !!n.usarApodo, foto: n.foto || null, posicion: n.posicion || "Drive", categoria: normalizarCategoria(n.categoria), telefono: n.telefono || "", genero: normalizarGenero(n.genero), notas: n.notas || "" };
}

async function procesarFoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El archivo tiene que ser una imagen.");
  if (file.size > 8 * 1024 * 1024) throw new Error("La foto no puede superar los 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    const max = 512;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo procesar la foto.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function guardarJugador(setData: SetData, form: FormState) {
  const jugador = normalizarJugador({
    id: form.id || uid("jug"),
    nombre: form.nombre.trim(), apellido: form.apellido.trim(), apodo: form.apodo.trim(), usarApodo: form.usarApodo && !!form.apodo.trim(), foto: form.foto,
    categoria: form.categoria, genero: form.genero, posicion: form.posicion, telefono: form.telefono.trim(), notas: form.notas,
    historialCategorias: [],
  });
  setData((d) => actualizarNombresParejas((() => {
    const anterior = form.id ? d.jugadores_catalogo.find((j) => j.id === form.id) : undefined;
    const completo = anterior ? { ...jugador, historialCategorias: anterior.historialCategorias || [] } : jugador;
    const catalogo = anterior ? d.jugadores_catalogo.map((j) => (j.id === completo.id ? completo : j)) : [...d.jugadores_catalogo, completo];
    const clavesViejas = anterior ? [anterior.nombre, nombreCompleto(anterior), anterior.apodo || ""].filter(Boolean) : [];
    return {
      ...d,
      jugadores_catalogo: catalogo,
      torneos: d.torneos.map((t) => ({
        ...t,
        jugadores: t.jugadores.map((j) => (j.id === completo.id ? completo : j)),
        parejas: anterior && anterior.nombre !== completo.nombre
          ? t.parejas.map((p) => {
              const j1 = clavesViejas.includes(p.jugador1) ? completo.nombre : p.jugador1;
              const j2 = clavesViejas.includes(p.jugador2) ? completo.nombre : p.jugador2;
              return { ...p, jugador1: j1, jugador2: j2, nombre: `${j1} / ${j2}` };
            })
          : t.parejas,
      })),
    };
  })()));
  return jugador;
}

export function JugadoresView({ data, setData, torneo, go }: { data: AppData; setData: SetData; torneo?: Torneo; go?: (v: string) => void }) {
  const [q, setQ] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useState("");
  const [filtroGenero, setFiltroGenero] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [detalleId, setDetalleId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const stats = useMemo(() => estadisticasJugadores(data), [data]);
  const lista = data.jugadores_catalogo.filter((j) => {
    const n = normalizarJugador(j);
    const texto = `${nombreCompleto(n)} ${n.apodo || ""} ${n.telefono || ""}`.toLowerCase();
    return texto.includes(q.toLowerCase()) && (!filtroCategoria || normalizarCategoria(n.categoria) === filtroCategoria) && (!filtroGenero || normalizarGenero(n.genero) === filtroGenero);
  });
  const detalle = detalleId ? data.jugadores_catalogo.find((j) => j.id === detalleId) : undefined;
  const enTorneo = (j: Jugador) => !!torneo && torneo.jugadores.some((x) => x.id === j.id);

  const abrirNuevo = () => { setForm({ ...emptyForm }); setErrors({}); };
  const abrirEditar = (j: Jugador) => { setForm(formDesde(j)); setErrors({}); };
  const cambiarFoto = async (file?: File) => {
    if (!file || !form) return;
    try {
      const foto = await procesarFoto(file);
      setForm({ ...form, foto });
      setErrors((e) => ({ ...e, foto: "" }));
    } catch (e) {
      setErrors((prev) => ({ ...prev, foto: e instanceof Error ? e.message : "No se pudo cargar la foto." }));
    }
  };
  const guardar = () => {
    if (!form) return;
    const next: Record<string, string> = {};
    if (!form.nombre.trim()) next.nombre = "El nombre es obligatorio.";
    if (!form.apellido.trim()) next.apellido = "El apellido es obligatorio.";
    const duplicado = data.jugadores_catalogo.find((j) => j.id !== form.id && nombreCompleto(normalizarJugador(j)).toLowerCase() === `${form.nombre.trim()} ${form.apellido.trim()}`.toLowerCase());
    if (duplicado) next.general = "Ya existe un jugador con ese nombre y apellido.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const jugador = guardarJugador(setData, form);
    setForm(null);
    setNotice(form.id ? `Ficha de ${nombreCompleto(jugador)} actualizada.` : `${nombreCompleto(jugador)} se agregó al catálogo.`);
  };
  const eliminar = (j: Jugador) => {
    if (!confirm(`¿Eliminar a ${nombreCompleto(j)} del catálogo? También se quitará de los jugadores cargados en torneos.`)) return;
    setData((d) => ({ ...d, jugadores_catalogo: d.jugadores_catalogo.filter((x) => x.id !== j.id), torneos: d.torneos.map((t) => ({ ...t, jugadores: t.jugadores.filter((x) => x.id !== j.id) })) }));
    setNotice("Jugador eliminado del catálogo.");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black text-white">Jugadores</h2>
          <p className="mt-1 text-sm text-slate-400">Fichas completas del club: foto, contacto, categoría, ranking y notas privadas. {torneo ? `Torneo activo: ${torneo.nombre}.` : "Todavía no hay torneos: igual podés cargar jugadores y sumarlos después."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {go && <button onClick={() => go("ranking")} className={secondary}><Trophy size={16} /> Ranking por categoría</button>}
          <button onClick={abrirNuevo} className={primary}><UserPlus size={18} /> Nuevo jugador</button>
        </div>
      </div>
      {notice && <p role="status" className="flex items-center gap-2 rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-3 text-sm text-lime-300"><CheckCircle2 size={16} />{notice}</p>}

      <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_180px_auto]">
        <div className="relative"><Search className="absolute left-3 top-3 text-slate-500" size={18} /><input aria-label="Buscar jugador" className={`${inputCls} pl-10`} placeholder="Buscar por nombre, apodo o teléfono…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <select aria-label="Filtrar por categoría" className={inputCls} value={filtroCategoria} onChange={(e) => setFiltroCategoria(e.target.value)}><option value="">Todas las categorías</option>{CATEGORIAS_JUGADOR.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select aria-label="Filtrar por género" className={inputCls} value={filtroGenero} onChange={(e) => setFiltroGenero(e.target.value)}><option value="">Damas y Caballeros</option>{GENEROS_JUGADOR.map((g) => <option key={g}>{g}</option>)}</select>
        <span className="inline-flex items-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-slate-400">{lista.length} jugador{lista.length === 1 ? "" : "es"}</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((raw) => {
          const j = normalizarJugador(raw);
          const s = stats.get(j.id);
          const completo = nombreCompleto(j);
          const visible = nombreMostrar(j);
          return (
            <Card key={j.id} className="overflow-hidden p-5">
              <div className="flex items-start gap-3">
                <Avatar nombre={completo || j.nombre} foto={j.foto} size={64} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-black text-white">{visible || j.nombre}</p>
                  {j.usarApodo && j.apodo ? <p className="text-xs font-bold text-slate-400">{completo} · <span className="text-lime-400">apodo activo</span></p> : j.apodo && <p className="text-xs font-bold text-lime-400">“{j.apodo}”</p>}
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-400"><Phone size={12} />{j.telefono || "Sin teléfono"}</p>
                </div>
                {enTorneo(j) && <Badge color="#a3e635" text="#0b1220">En torneo</Badge>}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge color="#1e3a8a" text="#bfdbfe">{normalizarCategoria(j.categoria)}</Badge>
                <Badge>{normalizarGenero(j.genero)}</Badge>
                <Badge>{normalizarPosicion(j.posicion)}</Badge>
                <Badge color="#172554" text="#93c5fd">{s?.puntos || 0} pts ranking</Badge>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-950/70 p-2"><p className="font-display font-black text-white">{s?.pj || 0}</p><p className="text-[10px] uppercase text-slate-500">PJ</p></div>
                <div className="rounded-xl bg-slate-950/70 p-2"><p className="font-display font-black text-lime-400">{s?.pg || 0}</p><p className="text-[10px] uppercase text-slate-500">PG</p></div>
                <div className="rounded-xl bg-slate-950/70 p-2"><p className="font-display font-black text-white">{s?.rendimiento || 0}%</p><p className="text-[10px] uppercase text-slate-500">Victorias</p></div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => setDetalleId(j.id)} className={`${secondary} flex-1`}><Eye size={14} /> Ver ficha{j.notas ? " y nota" : ""}</button>
                <button aria-label={`Editar a ${completo}`} onClick={() => abrirEditar(j)} className="rounded-full bg-lime-400 px-3.5 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><Pencil size={14} className="mr-1 inline" />Editar</button>
                <button aria-label={`Eliminar a ${completo}`} onClick={() => eliminar(j)} className="rounded-full bg-slate-800 px-3 py-2.5 text-rose-400 hover:bg-slate-700"><Trash2 size={14} /></button>
              </div>
              {torneo && <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, jugadores: enTorneo(j) ? t.jugadores.filter((x) => x.id !== j.id) : [...t.jugadores, j] }))} className={`mt-2 w-full rounded-full py-2.5 text-xs font-bold ${enTorneo(j) ? "bg-rose-400/10 text-rose-300" : "bg-slate-800 text-white hover:bg-slate-700"}`}>
                {enTorneo(j) ? "Quitar del torneo activo" : "+ Agregar al torneo activo"}
              </button>}
            </Card>
          );
        })}
      </div>
      {lista.length === 0 && <Empty icon={<Users size={28} />} title="Sin jugadores para estos filtros" desc="Probá con otra búsqueda o agregá un jugador nuevo." action={<button onClick={abrirNuevo} className={primary}><Plus size={16} /> Nuevo jugador</button>} />}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar jugador" : "Nuevo jugador"} wide>
        {form && (
          <form onSubmit={(e) => { e.preventDefault(); guardar(); }} className="space-y-5" noValidate>
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-700 bg-slate-950 p-4">
              <Avatar nombre={`${form.nombre} ${form.apellido}`} foto={form.foto} size={84} />
              <div className="min-w-[220px] flex-1">
                <p className="font-display font-black text-white">Foto del jugador <span className="text-xs font-normal text-slate-500">(opcional)</span></p>
                <p className="mt-1 text-xs text-slate-400">Se recorta y guarda en la ficha. Si no cargás foto, se muestran las iniciales.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => fileRef.current?.click()} className={secondary}><Camera size={15} />{form.foto ? "Cambiar foto" : "Subir foto"}</button>
                  {form.foto && <button type="button" onClick={() => setForm({ ...form, foto: null })} className="inline-flex items-center gap-1 rounded-full bg-rose-400/10 px-4 py-2.5 text-xs font-bold text-rose-300"><X size={14} /> Quitar</button>}
                </div>
                <input ref={fileRef} aria-label="Subir foto del jugador" className="hidden" type="file" accept="image/*" onChange={(e) => { void cambiarFoto(e.target.files?.[0]); e.target.value = ""; }} />
                {errors.foto && <p className="mt-2 text-xs font-bold text-rose-400">{errors.foto}</p>}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="jug-nombre">Nombre *</label>
                <input id="jug-nombre" aria-invalid={!!errors.nombre} className={`${inputCls} ${errors.nombre ? "border-rose-400" : ""}`} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Ej.: Martina" autoComplete="given-name" />
                {errors.nombre && <p role="alert" className="mt-1 text-xs font-bold text-rose-400">{errors.nombre}</p>}
              </div>
              <div>
                <label className={labelCls} htmlFor="jug-apellido">Apellido *</label>
                <input id="jug-apellido" aria-invalid={!!errors.apellido} className={`${inputCls} ${errors.apellido ? "border-rose-400" : ""}`} value={form.apellido} onChange={(e) => setForm({ ...form, apellido: e.target.value })} placeholder="Ej.: González" autoComplete="family-name" />
                {errors.apellido && <p role="alert" className="mt-1 text-xs font-bold text-rose-400">{errors.apellido}</p>}
              </div>
              <div>
                <label className={labelCls} htmlFor="jug-apodo">Apodo <span className="normal-case text-slate-500">(opcional)</span></label>
                <input id="jug-apodo" className={inputCls} value={form.apodo} onChange={(e) => setForm({ ...form, apodo: e.target.value, usarApodo: e.target.value.trim() ? form.usarApodo : false })} placeholder="Ej.: La Zurda" />
                <label className={`mt-2 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs ${form.apodo.trim() ? "cursor-pointer border-slate-700 bg-slate-950 text-slate-200" : "cursor-not-allowed border-slate-800 bg-slate-950/50 text-slate-500"}`}>
                  <input type="checkbox" aria-label="Mostrar apodo en lugar de nombre y apellido" className="mt-0.5 h-4 w-4 accent-lime-400" disabled={!form.apodo.trim()} checked={form.usarApodo && !!form.apodo.trim()} onChange={(e) => setForm({ ...form, usarApodo: e.target.checked })} />
                  <span><strong className="text-white">Mostrar apodo</strong> en lugar de nombre y apellido (parejas, tablas, visor TV y tanteador).</span>
                </label>
              </div>
              <div>
                <label className={labelCls} htmlFor="jug-telefono">Teléfono <span className="normal-case text-slate-500">(opcional)</span></label>
                <input id="jug-telefono" type="tel" className={inputCls} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="Ej.: 261 555 1234" autoComplete="tel" />
              </div>
              <div>
                <label className={labelCls} htmlFor="jug-categoria">Categoría <span className="normal-case text-slate-500">(opcional)</span></label>
                <select id="jug-categoria" className={inputCls} value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value as CategoriaJugador })}>
                  {CATEGORIAS_JUGADOR.map((c) => <option key={c} value={c}>{c}{c === "8va" ? " · inicial" : c === "1ra" ? " · máxima" : ""}</option>)}
                </select>
              </div>
              <div>
                <span className={labelCls}>Género <span className="normal-case text-slate-500">(opcional)</span></span>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Género">
                  {GENEROS_JUGADOR.map((g) => <button key={g} type="button" aria-pressed={form.genero === g} onClick={() => setForm({ ...form, genero: g })} className={`rounded-xl px-3 py-2.5 text-sm font-bold ${form.genero === g ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{g}</button>)}
                </div>
              </div>
              <div className="sm:col-span-2">
                <span className={labelCls}>Posición <span className="normal-case text-slate-500">(opcional)</span></span>
                <div className="grid grid-cols-3 gap-2" role="group" aria-label="Posición">
                  {POSICIONES_JUGADOR.map((p) => <button key={p} type="button" aria-pressed={form.posicion === p} onClick={() => setForm({ ...form, posicion: p })} className={`rounded-xl px-3 py-2.5 text-sm font-bold ${form.posicion === p ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{p}</button>)}
                </div>
                <p className="mt-1 text-xs text-slate-500">Drive = derecha · Revés = izquierda · Ambos = puede jugar de los dos lados.</p>
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="jug-notas">Nota / información extra <span className="normal-case text-slate-500">(opcional)</span></label>
                <textarea id="jug-notas" rows={3} className={inputCls} value={form.notas} onChange={(e) => setForm({ ...form, notas: e.target.value })} placeholder="Ej.: viene de una lesión, prefiere jugar a la mañana, necesita compañero de revés…" />
                <p className="mt-1 text-xs text-slate-500">La nota no se muestra en la tarjeta: se consulta desde “Ver ficha y nota”.</p>
              </div>
            </div>
            {errors.general && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm font-semibold text-rose-300">{errors.general}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
              <p className="text-xs text-slate-500"><span className="font-bold text-rose-300">*</span> Nombre y apellido son obligatorios.</p>
              <div className="flex gap-2"><button type="button" onClick={() => setForm(null)} className={secondary}>Cancelar</button><button type="submit" className={primary}><CheckCircle2 size={16} />{form.id ? "Guardar cambios" : "Agregar jugador"}</button></div>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!detalle} onClose={() => setDetalleId(null)} title={detalle ? `Ficha de ${nombreCompleto(normalizarJugador(detalle))}` : "Ficha"} wide>
        {detalle && (() => {
          const j = normalizarJugador(detalle);
          const s = stats.get(j.id);
          return (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                <Avatar nombre={nombreCompleto(j)} foto={j.foto} size={96} />
                <div>
                  <p className="font-display text-2xl font-black text-white">{nombreVisible(j)}</p>
                  <div className="mt-2 flex flex-wrap gap-2"><Badge color="#1e3a8a" text="#bfdbfe">{normalizarCategoria(j.categoria)}</Badge><Badge>{normalizarGenero(j.genero)}</Badge><Badge>{normalizarPosicion(j.posicion)}</Badge></div>
                  <p className="mt-2 flex items-center gap-1 text-sm text-slate-300"><Phone size={14} />{j.telefono || "Sin teléfono cargado"}</p>
                </div>
                <button onClick={() => { setDetalleId(null); abrirEditar(j); }} className={`${primary} ml-auto`}><Pencil size={15} /> Editar ficha</button>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-950 p-3 text-center"><p className="font-display text-xl font-black text-white">{s?.pj || 0}</p><p className="text-[10px] uppercase text-slate-500">Partidos</p></div>
                <div className="rounded-xl bg-slate-950 p-3 text-center"><p className="font-display text-xl font-black text-lime-400">{s?.pg || 0}</p><p className="text-[10px] uppercase text-slate-500">Ganados</p></div>
                <div className="rounded-xl bg-slate-950 p-3 text-center"><p className="font-display text-xl font-black text-white">{s?.rendimiento || 0}%</p><p className="text-[10px] uppercase text-slate-500">Rendimiento</p></div>
                <div className="rounded-xl bg-slate-950 p-3 text-center"><p className="font-display text-xl font-black text-sky-400">{s?.puntos || 0}</p><p className="text-[10px] uppercase text-slate-500">Pts ranking</p></div>
              </div>
              <div className="rounded-2xl border border-amber-300/20 bg-amber-300/5 p-4">
                <p className="flex items-center gap-2 font-display font-bold text-amber-200"><NotebookPen size={17} /> Nota / información extra</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-200">{j.notas?.trim() || "Este jugador todavía no tiene una nota cargada. Podés agregarla desde Editar ficha."}</p>
              </div>
              <div>
                <p className="font-display font-bold text-white">Logros y medallas</p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {logrosJugador(data, j.id).map((l) => (
                    <div key={l.id} title={l.descripcion} className={`rounded-xl border px-3 py-2 ${l.logrado ? "border-amber-300/40 bg-amber-300/10" : "border-slate-800 bg-slate-950/60 opacity-50"}`}>
                      <p className="text-lg leading-none">{l.emoji}</p>
                      <p className="mt-1 truncate text-xs font-black text-white">{l.nombre}</p>
                      <p className="truncate text-[10px] text-slate-400">{l.logrado ? "Conseguido" : l.progreso}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-display font-bold text-white">Historial de categoría</p>
                {(j.historialCategorias || []).length ? <div className="mt-3 space-y-2">{[...(j.historialCategorias || [])].reverse().map((h, i) => <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-950 px-3 py-2 text-xs text-slate-300"><Badge>{h.desde}</Badge><ChevronRight size={13} /><Badge color="#a3e635" text="#0b1220">{h.hasta}</Badge><span>{new Date(h.fecha).toLocaleDateString("es-AR")}</span><span className="text-slate-500">{h.motivo}</span></div>)}</div> : <p className="mt-2 text-sm text-slate-500">Sin movimientos registrados. Los ascensos y descensos aplicados quedan guardados acá.</p>}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

function statusBadge(estado: string) {
  if (estado === "ascenso") return <Badge color="#a3e635" text="#0b1220"><TrendingUp size={12} /> Ascenso</Badge>;
  if (estado === "descenso") return <Badge color="#fb7185" text="#0b1220"><TrendingDown size={12} /> Descenso</Badge>;
  if (estado === "sin-datos") return <Badge color="#334155" text="#cbd5e1">Sin datos</Badge>;
  return <Badge><ShieldCheck size={12} /> Mantiene</Badge>;
}

export function RankingView({ data, setData, go }: { data: AppData; setData: SetData; go?: (v: string) => void }) {
  const [genero, setGenero] = useState<GeneroJugador>("Caballero");
  const [categoria, setCategoria] = useState<CategoriaJugador>("3ra");
  const [confirmar, setConfirmar] = useState(false);
  const [ajusteJugador, setAjusteJugador] = useState<Jugador | null>(null);
  const [explicacionJugador, setExplicacionJugador] = useState<Jugador | null>(null);
  const [ajustePuntos, setAjustePuntos] = useState("");
  const [ajusteMotivo, setAjusteMotivo] = useState("");
  const [ajusteError, setAjusteError] = useState("");
  const [notice, setNotice] = useState("");
  const rows = useMemo(() => rankingCategoria(data, categoria, genero), [data, categoria, genero]);
  const movimientos = useMemo(() => movimientosSugeridos(data), [data]);
  const deCategoria = movimientos.filter((m) => m.desde === categoria && m.genero === genero);
  const elegibles = rows.filter((r) => r.elegible).length;
  const recientes = data.jugadores_catalogo.flatMap((j) => (j.historialCategorias || []).map((h) => ({ jugador: normalizarJugador(j), ...h }))).sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);

  const moverManual = (jugador: Jugador, direccion: "ascenso" | "descenso") => {
    const desde = normalizarCategoria(jugador.categoria);
    const hasta = direccion === "ascenso" ? categoriaAscenso(desde) : categoriaDescenso(desde);
    if (!hasta) return;
    const fila = rows.find((r) => r.jugador.id === jugador.id) || rankingCategoria(data, desde, normalizarGenero(jugador.genero)).find((r) => r.jugador.id === jugador.id);
    if (!fila) return;
    setData((d) => aplicarMovimientos(d, [{ jugador, genero: normalizarGenero(jugador.genero), desde, hasta, tipo: direccion, motivo: `Ajuste manual realizado desde el ranking de ${desde}.`, fila }]));
    setNotice(`${nombreCompleto(jugador)} pasó de ${desde} a ${hasta}.`);
  };
  const aplicar = (lista: MovimientoSugerido[]) => {
    if (!lista.length) return;
    setData((d) => aplicarMovimientos(d, lista));
    setConfirmar(false);
    setNotice(`Se aplicaron ${lista.length} movimiento${lista.length === 1 ? "" : "s"} de categoría.`);
  };
  const abrirAjuste = (jugador: Jugador) => {
    setAjusteJugador(jugador);
    setAjustePuntos("");
    setAjusteMotivo("");
    setAjusteError("");
  };
  const guardarAjuste = () => {
    if (!ajusteJugador) return;
    const puntos = Number(ajustePuntos);
    if (!Number.isInteger(puntos) || puntos === 0) { setAjusteError("Ingresá puntos distintos de cero. Usá negativos para restar."); return; }
    if (!ajusteMotivo.trim()) { setAjusteError("El motivo es obligatorio para que la explicación quede registrada."); return; }
    const ajuste: AjusteRanking = { id: uid("ajuste"), jugadorId: ajusteJugador.id, puntos, motivo: ajusteMotivo.trim(), fecha: new Date().toISOString() };
    setData((d) => ({ ...d, ajustes_ranking: [...(d.ajustes_ranking || []), ajuste] }));
    setAjusteJugador(null);
    setNotice(`Se sumaron ${puntos > 0 ? "+" : ""}${puntos} pts a ${nombreCompleto(ajusteJugador)}.`);
  };
  const eliminarAjuste = (id: string) => {
    if (!confirm("¿Eliminar este ajuste manual del ranking?")) return;
    setData((d) => ({ ...d, ajustes_ranking: (d.ajustes_ranking || []).filter((a) => a.id !== id) }));
    setNotice("Ajuste manual eliminado.");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><Trophy className="text-lime-400" size={25} /> Ranking por categoría y género</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Caballeros y damas tienen cada uno su propio ranking, con sus categorías y sus ascensos y descensos. Cada jugador suma puntos con los partidos finalizados de todos los torneos y se sugiere el movimiento de una categoría por vez.</p>
        </div>
        {go && <button onClick={() => go("jugadores")} className={secondary}><Users size={16} /> Ir a Jugadores</button>}
      </div>
      {notice && <p role="status" className="flex items-center gap-2 rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-3 text-sm text-lime-300"><CheckCircle2 size={16} />{notice}</p>}

      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Info size={18} className="text-lime-400" /> ¿Cómo funciona el ascenso y descenso?</h3>
            <div className="mt-3 grid gap-3 text-xs leading-relaxed text-slate-300 md:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-bold text-white">1 · Puntos de ranking</p><p className="mt-1">100 pts por partido ganado + 10 por jugar + 25 por cada set de diferencia + 2 por cada game de diferencia.</p></div>
              <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-bold text-white">2 · Elegibilidad</p><p className="mt-1">Recién se evalúa con {MIN_PARTIDOS_RANKING} o más partidos finalizados. Sin esa base, queda como “Sin datos”.</p></div>
              <div className="rounded-xl bg-lime-400/10 p-3"><p className="font-bold text-lime-300">3 · Ascenso</p><p className="mt-1">Los primeros del ranking suben si ganan al menos el 55% o superan por 15% el promedio. Ej.: de 4ta pasa a 3ra.</p></div>
              <div className="rounded-xl bg-rose-400/10 p-3"><p className="font-bold text-rose-300">4 · Descenso</p><p className="mt-1">Los últimos bajan si ganan 45% o menos, o quedan 15% debajo del promedio. Ej.: de 4ta pasa a 5ta.</p></div>
            </div>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-xs text-slate-300">
            <p><strong className="text-white">Escala:</strong> 8va → 7ma → 6ta → 5ta → 4ta → 3ra → 2da → 1ra</p>
            <p className="mt-1">1ra es la máxima y 8va la inicial. Ningún movimiento salta más de una categoría.</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:max-w-md" role="tablist" aria-label="Género del ranking">
        {(["Caballero", "Dama"] as GeneroJugador[]).map((g) => {
          const total = data.jugadores_catalogo.filter((j) => normalizarGenero(j.genero) === g).length;
          const activo = genero === g;
          return (
            <button key={g} role="tab" aria-selected={activo} onClick={() => setGenero(g)} className={`rounded-2xl border px-4 py-3 text-left transition ${activo ? "border-lime-400 bg-lime-400 text-slate-950" : "border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500"}`}>
              <span className="block font-display text-lg font-black">{g === "Caballero" ? "🎾 Caballeros" : "🎾 Damas"}</span>
              <span className={`text-xs font-bold ${activo ? "text-slate-800" : "text-slate-500"}`}>{total} jugador{total === 1 ? "" : "es"}</span>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={`Categorías del ranking de ${etiquetaGenero(genero)}`}>
        {CATEGORIAS_JUGADOR.map((c) => {
          const cantidad = data.jugadores_catalogo.filter((j) => normalizarCategoria(j.categoria) === c && normalizarGenero(j.genero) === genero).length;
          return <button key={c} role="tab" aria-selected={categoria === c} onClick={() => setCategoria(c)} className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-black ${categoria === c ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>{c} <span className="text-xs opacity-70">({cantidad})</span></button>;
        })}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={`${etiquetaGenero(genero)} en ${categoria}`} value={rows.length} sub={`Categoría ${categoria} · ${etiquetaGenero(genero)}`} />
        <StatCard label="Elegibles" value={elegibles} sub={`${MIN_PARTIDOS_RANKING}+ partidos finalizados`} accent="#38bdf8" />
        <StatCard label="Ascensos sugeridos" value={deCategoria.filter((m) => m.tipo === "ascenso").length} sub={categoriaAscenso(categoria) ? `Pasan a ${categoriaAscenso(categoria)}` : "Categoría máxima"} accent="#a3e635" />
        <StatCard label="Descensos sugeridos" value={deCategoria.filter((m) => m.tipo === "descenso").length} sub={categoriaDescenso(categoria) ? `Pasan a ${categoriaDescenso(categoria)}` : "Categoría inicial"} accent="#fb7185" />
      </div>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div><h3 className="font-display font-bold text-white">Ranking {etiquetaGenero(genero)} · {categoria}</h3><p className="text-xs text-slate-500">Orden: puntos de ranking, rendimiento y diferencia de games.</p></div>
          <div className="flex flex-wrap gap-2">
            {deCategoria.length > 0 && <button onClick={() => aplicar(deCategoria)} className={secondary}>Aplicar sugeridos de {etiquetaGenero(genero)} {categoria}</button>}
            {movimientos.length > 0 && <button onClick={() => setConfirmar(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><Award size={15} /> Revisar y aplicar todos ({movimientos.length})</button>}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Jugador</th><th className="px-3 py-3 text-center">PJ</th><th className="px-3 py-3 text-center">PG</th><th className="px-3 py-3 text-center">PP</th><th className="px-3 py-3 text-center">Sets</th><th className="px-3 py-3 text-center">Games</th><th className="px-3 py-3 text-center">Rend.</th><th className="px-3 py-3 text-center">Puntos</th><th className="px-3 py-3 text-center">Ajustes</th><th className="px-4 py-3">Estado</th><th className="px-3 py-3 text-center">Acciones</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.jugador.id} className={`border-t border-slate-800 ${r.posicion === 1 ? "bg-lime-400/5" : "hover:bg-slate-800/40"}`}>
                  <td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${r.posicion === 1 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{r.posicion}</span></td>
                  <td className="px-4 py-3"><div className="flex items-center gap-2"><Avatar nombre={nombreMostrar(r.jugador)} foto={r.jugador.foto} size={36} /><div><p className="font-bold text-white">{nombreMostrar(r.jugador)} {r.posicion === 1 && <Crown size={14} className="inline text-amber-400" />}</p><p className="text-[11px] text-slate-500">{r.jugador.apodo ? `“${r.jugador.apodo}” · ` : ""}{normalizarGenero(r.jugador.genero)} · {normalizarPosicion(r.jugador.posicion)}</p></div></div></td>
                  <td className="px-3 py-3 text-center text-slate-300">{r.pj}</td><td className="px-3 py-3 text-center font-bold text-lime-400">{r.pg}</td><td className="px-3 py-3 text-center text-rose-400">{r.pp}</td>
                  <td className="px-3 py-3 text-center text-slate-300">{r.setsFavor}-{r.setsContra}</td><td className="px-3 py-3 text-center text-slate-300">{r.gamesFavor}-{r.gamesContra}</td><td className="px-3 py-3 text-center text-slate-300">{r.rendimiento}%</td>
                  <td className="px-3 py-3 text-center"><p className="font-display text-lg font-black text-white">{r.puntos}</p><p className="text-[10px] text-slate-500">base {r.puntosBase}</p></td>
                  <td className="px-3 py-3 text-center"><span className={`font-bold ${r.puntosAjustes > 0 ? "text-lime-400" : r.puntosAjustes < 0 ? "text-rose-400" : "text-slate-500"}`}>{r.puntosAjustes > 0 ? "+" : ""}{r.puntosAjustes}</span><p className="text-[10px] text-slate-500">{r.cantidadAjustes} ajuste{r.cantidadAjustes === 1 ? "" : "s"}</p></td>
                  <td className="px-4 py-3">{statusBadge(r.estado)}<p className="mt-1 max-w-[240px] text-[10px] leading-snug text-slate-500">{r.motivo}</p></td>
                  <td className="px-3 py-3"><div className="flex flex-wrap justify-center gap-1"><button aria-label={`Ascender a ${categoriaAscenso(categoria) || ""} a ${nombreCompleto(r.jugador)}`} disabled={!categoriaAscenso(categoria)} onClick={() => moverManual(r.jugador, "ascenso")} className="rounded-lg bg-slate-800 p-2 text-lime-400 disabled:opacity-30" title="Ascender una categoría"><ArrowUp size={15} /></button><button aria-label={`Descender a ${categoriaDescenso(categoria) || ""} a ${nombreCompleto(r.jugador)}`} disabled={!categoriaDescenso(categoria)} onClick={() => moverManual(r.jugador, "descenso")} className="rounded-lg bg-slate-800 p-2 text-rose-400 disabled:opacity-30" title="Descender una categoría"><ArrowDown size={15} /></button><button aria-label={`Ajustar puntos de ${nombreCompleto(r.jugador)}`} onClick={() => abrirAjuste(r.jugador)} className="rounded-lg bg-slate-800 p-2 text-sky-400" title="Agregar o restar puntos manualmente"><Plus size={15} /></button><button aria-label={`Ver explicación de puntos de ${nombreCompleto(r.jugador)}`} onClick={() => setExplicacionJugador(r.jugador)} className="rounded-lg bg-slate-800 p-2 text-slate-300" title="Ver explicación de puntos"><Eye size={15} /></button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <div className="p-6"><Empty icon={<Medal size={28} />} title={`Sin ${etiquetaGenero(genero).toLowerCase()} en ${categoria}`} desc={`Cuando un jugador de género ${genero === "Caballero" ? "Caballero" : "Dama"} tenga la categoría ${categoria} cargada en su ficha, aparecerá en este ranking.`} action={go ? <button onClick={() => go("jugadores")} className={secondary}>Cargar jugadores</button> : undefined} /></div>}
      </Card>

      {recientes.length > 0 && (
        <Card className="p-5">
          <h3 className="font-display font-bold text-white">Últimos movimientos de categoría</h3>
          <div className="mt-3 grid gap-2 md:grid-cols-2">{recientes.map((m, i) => <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2.5"><Avatar nombre={nombreCompleto(m.jugador)} foto={m.jugador.foto} size={34} /><p className="flex-1 text-xs text-slate-300"><strong className="text-white">{nombreCompleto(m.jugador)}</strong> · {m.desde} → {m.hasta}</p><span className="text-[10px] text-slate-500">{new Date(m.fecha).toLocaleDateString("es-AR")}</span></div>)}</div>
        </Card>
      )}

      <Modal open={confirmar} onClose={() => setConfirmar(false)} title="Aplicar ascensos y descensos" wide>
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-slate-300">Se van a aplicar <strong className="text-white">{movimientos.length} movimiento{movimientos.length === 1 ? "" : "s"}</strong> sugeridos por el ranking. Cada jugador cambia solo una categoría y el motivo queda guardado en su historial.</p>
          <div className="space-y-2">{movimientos.map((m) => <div key={m.jugador.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950 p-3"><Avatar nombre={nombreCompleto(m.jugador)} foto={m.jugador.foto} size={38} /><div className="min-w-0 flex-1"><p className="text-sm font-bold text-white">{nombreCompleto(m.jugador)}</p><p className="text-xs text-slate-500">{m.motivo}</p></div><Badge color="#1e293b">{etiquetaGenero(m.genero)}</Badge><Badge>{m.desde}</Badge><ChevronRight size={14} className="text-slate-500" /><Badge color={m.tipo === "ascenso" ? "#a3e635" : "#fb7185"} text="#0b1220">{m.hasta}</Badge></div>)}</div>
          <div className="flex justify-end gap-2"><button onClick={() => setConfirmar(false)} className={secondary}>Cancelar</button><button onClick={() => aplicar(movimientos)} className={primary}><CheckCircle2 size={16} /> Aplicar movimientos</button></div>
        </div>
      </Modal>

      <Modal open={!!ajusteJugador} onClose={() => setAjusteJugador(null)} title={ajusteJugador ? `Ajustar puntos de ${nombreCompleto(ajusteJugador)}` : "Ajustar puntos"}>
        {ajusteJugador && (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-slate-300">Podés sumar o restar puntos manualmente. El motivo queda guardado y se puede consultar cuando quieras desde “Ver explicación”.</p>
            <div><label className={labelCls} htmlFor="ajuste-puntos">Puntos a sumar o restar</label><input id="ajuste-puntos" type="number" step={1} className={inputCls} value={ajustePuntos} onChange={(e) => setAjustePuntos(e.target.value)} placeholder="Ej.: 50 o -20" /></div>
            <div><label className={labelCls} htmlFor="ajuste-motivo">Motivo *</label><textarea id="ajuste-motivo" rows={3} className={inputCls} value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)} placeholder="Ej.: ganó un desafío fuera de torneo / sanción por inasistencia…" /></div>
            {ajusteError && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm font-semibold text-rose-300">{ajusteError}</p>}
            <div className="flex justify-end gap-2"><button onClick={() => setAjusteJugador(null)} className={secondary}>Cancelar</button><button onClick={guardarAjuste} className={primary}><Plus size={16} /> Guardar ajuste</button></div>
          </div>
        )}
      </Modal>

      <Modal open={!!explicacionJugador} onClose={() => setExplicacionJugador(null)} title={explicacionJugador ? `Explicación de puntos · ${nombreCompleto(explicacionJugador)}` : "Explicación de puntos"} wide>
        {explicacionJugador && (() => {
          const fila = rankingCategoria(data, normalizarCategoria(explicacionJugador.categoria), normalizarGenero(explicacionJugador.genero)).find((r) => r.jugador.id === explicacionJugador.id);
          const ajustes = (data.ajustes_ranking || []).filter((a) => a.jugadorId === explicacionJugador.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
          return (
            <div className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-950 p-4 text-center"><p className="font-display text-2xl font-black text-white">{fila?.puntosBase || 0}</p><p className="text-xs text-slate-500">Puntos por partidos</p></div>
                <div className="rounded-xl bg-slate-950 p-4 text-center"><p className="font-display text-2xl font-black text-sky-400">{fila?.puntosAjustes || 0}</p><p className="text-xs text-slate-500">Ajustes manuales</p></div>
                <div className="rounded-xl bg-lime-400/10 p-4 text-center"><p className="font-display text-2xl font-black text-lime-400">{fila?.puntos || 0}</p><p className="text-xs text-slate-500">Total ranking</p></div>
              </div>
              <div className="rounded-2xl border border-slate-700 bg-slate-950 p-4 text-sm leading-relaxed text-slate-300">
                <p className="font-bold text-white">¿De dónde salen los puntos base?</p>
                <p className="mt-1">100 pts por partido ganado + 10 por partido jugado + 25 por cada set de diferencia + 2 por cada game de diferencia. Se calculan con los partidos finalizados de todos los torneos.</p>
              </div>
              <div>
                <p className="font-display font-bold text-white">Ajustes manuales y motivo</p>
                {ajustes.length ? <div className="mt-3 space-y-2">{ajustes.map((a) => <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950 p-3"><span className={`font-display text-lg font-black ${a.puntos >= 0 ? "text-lime-400" : "text-rose-400"}`}>{a.puntos > 0 ? "+" : ""}{a.puntos} pts</span><div className="min-w-0 flex-1"><p className="text-sm font-bold text-white">{a.motivo}</p><p className="text-xs text-slate-500">{new Date(a.fecha).toLocaleString("es-AR")}</p></div><button aria-label={`Eliminar ajuste de ${a.puntos} puntos`} onClick={() => eliminarAjuste(a.id)} className="rounded-lg bg-slate-800 p-2 text-rose-400"><Trash2 size={14} /></button></div>)}</div> : <p className="mt-2 text-sm text-slate-500">Este jugador todavía no tiene ajustes manuales. Usá el botón + en la tabla para agregar o restar puntos con un motivo.</p>}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

// La búsqueda por nombre se reutiliza en otros módulos si hace falta.
export { buscarJugador };
