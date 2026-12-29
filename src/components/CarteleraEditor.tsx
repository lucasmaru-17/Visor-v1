import { useRef, useState } from "react";
import { Megaphone, Plus, Trash2, Pencil, ImagePlus, Video, Save, X, CheckCircle2 } from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { Cartel, TipoCartel } from "../lib/tipos";
import { getVisorConfig } from "../lib/visor";
import { Badge, Card, inputCls, labelCls } from "./ui";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;

const TIPOS: { id: TipoCartel; label: string; ayuda: string }[] = [
  { id: "promo", label: "Promo", ayuda: "Descuentos, torneos, clases, inscripciones abiertas" },
  { id: "aviso", label: "Aviso", ayuda: "Mensajes del club, cumpleaños, cambios de horario" },
  { id: "sponsor", label: "Sponsor", ayuda: "Marcas amigas: logo o video con su nombre" },
];

const vacio = (): Cartel => ({ id: "", tipo: "promo", titulo: "", texto: "", imagen: null, video: null, activo: true, desde: "", hasta: "" });

/** Editor de la Cartelera del Visor TV: promos, avisos y sponsors con logo o video. */
export default function CarteleraEditor({ data, setData }: { data: AppData; setData: SetData }) {
  const carteles = getVisorConfig(data).cartelera || [];
  const [form, setForm] = useState<Cartel | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const guardarLista = (lista: Cartel[]) => {
    setData((d) => ({ ...d, visor_config: { ...getVisorConfig(d), cartelera: lista } }));
  };
  const set = (k: keyof Cartel, v: string | boolean | null) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const abrirNuevo = () => { setForm(vacio()); setAviso(null); };
  const abrirEditar = (c: Cartel) => { setForm({ ...c }); setAviso(null); };

  const guardar = () => {
    if (!form) return;
    if (!form.titulo.trim() && !form.texto.trim() && !form.imagen && !form.video) {
      setAviso({ tipo: "error", texto: "Cargá al menos un título, un texto, una imagen o un video." });
      return;
    }
    const limpio: Cartel = {
      ...form, id: form.id || uid("cartel"), titulo: form.titulo.trim(), texto: form.texto.trim(),
      imagen: form.imagen || null, video: form.video?.trim() || null, desde: form.desde || "", hasta: form.hasta || "",
    };
    guardarLista(carteles.some((c) => c.id === limpio.id) ? carteles.map((c) => (c.id === limpio.id ? limpio : c)) : [...carteles, limpio]);
    setForm(null);
    setAviso({ tipo: "ok", texto: `Cartel «${limpio.titulo || "sin título"}» guardado. Se muestra en la diapositiva Cartelera del Visor TV.` });
  };
  const eliminar = (c: Cartel) => {
    if (!confirm(`¿Eliminar el cartel «${c.titulo || "sin título"}»?`)) return;
    guardarLista(carteles.filter((x) => x.id !== c.id));
    setAviso({ tipo: "ok", texto: "Cartel eliminado." });
  };
  const alternar = (c: Cartel) => guardarLista(carteles.map((x) => (x.id === c.id ? { ...x, activo: !x.activo } : x)));
  const subirImagen = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_800_000) { setAviso({ tipo: "error", texto: "La imagen pesa más de 1,8 MB. Usá una más liviana o pegalá como URL." }); return; }
    const reader = new FileReader();
    reader.onload = () => set("imagen", String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Megaphone size={18} className="text-lime-400" /> Cartelera del Visor TV</h3>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Promos, avisos y sponsors que rotan en el Visor como una diapositiva más. Cada cartel puede tener una imagen (logo o flyer) o un video (URL .mp4/.webm) y fechas de vigencia.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge color="#1e293b">{carteles.filter((c) => c.activo).length} activos</Badge>
          <button type="button" onClick={abrirNuevo} className="inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-lime-300"><Plus size={14} /> Nuevo cartel</button>
        </div>
      </div>

      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${aviso.tipo === "error" ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>
          {aviso.tipo === "error" ? <X size={15} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={15} className="mt-0.5 shrink-0" />}<span>{aviso.texto}</span>
        </p>
      )}

      {carteles.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-6 text-center text-sm text-slate-400">Todavía no hay carteles. Creá una promo con imagen, un aviso del club o el logo de un sponsor, y activá la diapositiva «Cartelera» en la lista de arriba.</p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {carteles.map((c) => {
            const hoy = new Date().toISOString().slice(0, 10);
            const vencido = (c.hasta && c.hasta < hoy) || (c.desde && c.desde > hoy);
            return (
              <div key={c.id} className={`overflow-hidden rounded-2xl border bg-slate-950 ${c.activo ? "border-slate-700" : "border-slate-800 opacity-60"}`}>
                <div className="relative aspect-video bg-slate-900">
                  {c.video ? <video src={c.video} className="h-full w-full object-cover" muted loop playsInline autoPlay /> : c.imagen ? <img src={c.imagen} alt={c.titulo || "Cartel"} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center px-4 text-center font-display text-xl font-black text-white/70">{c.titulo || "Cartel"}</div>}
                  <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">{c.tipo}</span>
                  {c.video && <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white"><Video size={11} /> Video</span>}
                </div>
                <div className="p-3">
                  <p className="truncate font-bold text-white">{c.titulo || "Sin título"}</p>
                  <p className="line-clamp-2 text-xs text-slate-400">{c.texto || "—"}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-bold">
                    {c.desde && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">Desde {c.desde}</span>}
                    {c.hasta && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-slate-300">Hasta {c.hasta}</span>}
                    {vencido && <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-amber-300">Fuera de vigencia</span>}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <label className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200">
                      <input type="checkbox" checked={c.activo} onChange={() => alternar(c)} className="h-3.5 w-3.5 accent-lime-400" /> Activo
                    </label>
                    <button type="button" aria-label={`Editar cartel ${c.titulo}`} onClick={() => abrirEditar(c)} className="rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><Pencil size={13} /></button>
                    <button type="button" aria-label={`Eliminar cartel ${c.titulo}`} onClick={() => eliminar(c)} className="rounded-full bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-500/20"><Trash2 size={13} /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-950 p-4">
          <div className="flex items-center justify-between">
            <p className="font-display font-bold text-white">{form.id ? "Editar cartel" : "Nuevo cartel"}</p>
            <button type="button" aria-label="Cerrar formulario de cartel" onClick={() => setForm(null)} className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><X size={15} /></button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <p className={labelCls}>Tipo de cartel</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {TIPOS.map((t) => (
                  <button key={t.id} type="button" onClick={() => set("tipo", t.id)} className={`rounded-xl border px-3 py-2 text-left text-xs font-bold ${form.tipo === t.id ? "border-lime-400 bg-lime-400/10 text-lime-200" : "border-slate-800 bg-slate-900 text-slate-300"}`}>
                    {t.label}
                    <span className="mt-0.5 block text-[10px] font-normal text-slate-500">{t.ayuda}</span>
                  </button>
                ))}
              </div>
            </div>
            <div><label className={labelCls} htmlFor="cartel-titulo">Título</label><input id="cartel-titulo" value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej: 2x1 en turnos de día" className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="cartel-texto">Texto</label><input id="cartel-texto" value={form.texto} onChange={(e) => set("texto", e.target.value)} placeholder="Detalle corto del aviso o promo" className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="cartel-imagen">Imagen o logo (URL)</label><input id="cartel-imagen" value={form.imagen?.startsWith("data:") ? "" : form.imagen || ""} onChange={(e) => set("imagen", e.target.value || null)} placeholder="https://…/logo.png" className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="cartel-video">Video (URL .mp4 o .webm)</label><input id="cartel-video" value={form.video || ""} onChange={(e) => set("video", e.target.value)} placeholder="https://…/video.mp4" className={inputCls} /></div>
            <div className="flex flex-wrap items-center gap-2 md:col-span-2">
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700"><ImagePlus size={14} /> Subir imagen desde el equipo</button>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { subirImagen(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              {form.imagen && <span className="text-[11px] text-lime-300">Imagen cargada {form.imagen.startsWith("data:") ? "(archivo)" : ""}</span>}
              {form.imagen && <button type="button" onClick={() => set("imagen", null)} className="text-[11px] font-bold text-rose-300 underline">Quitar imagen</button>}
            </div>
            <div><label className={labelCls} htmlFor="cartel-desde">Vigente desde (opcional)</label><input id="cartel-desde" type="date" value={form.desde || ""} onChange={(e) => set("desde", e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="cartel-hasta">Vigente hasta (opcional)</label><input id="cartel-hasta" type="date" value={form.hasta || ""} onChange={(e) => set("hasta", e.target.value)} className={inputCls} /></div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-200 md:col-span-2"><input type="checkbox" checked={form.activo} onChange={(e) => set("activo", e.target.checked)} className="h-4 w-4 accent-lime-400" /> Mostrar en el Visor TV</label>
          </div>
          {(form.imagen || form.video) && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              {form.video ? <video src={form.video} className="aspect-video w-full object-cover" muted loop playsInline autoPlay /> : form.imagen ? <img src={form.imagen} alt="Vista previa del cartel" className="aspect-video w-full object-cover" /> : null}
            </div>
          )}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setForm(null)} className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700">Cancelar</button>
            <button type="button" onClick={guardar} className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><Save size={14} /> Guardar cartel</button>
          </div>
        </div>
      )}
    </Card>
  );
}
