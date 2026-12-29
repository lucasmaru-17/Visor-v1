import { useRef, useState } from "react";
import { CheckCircle2, Clapperboard, Pencil, Plus, Save, Trash2, Upload, X } from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { VideoVisor } from "../lib/tipos";
import { getVisorConfig } from "../lib/visor";
import { Badge, Card, inputCls, labelCls } from "./ui";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;

const vacio = (): VideoVisor => ({ id: "", titulo: "", video: "", activo: true });

/** Editor de los Videos del Visor TV: clips y grabaciones de la cancha a pantalla completa. */
export default function VideosVisorEditor({ data, setData }: { data: AppData; setData: SetData }) {
  const videos = getVisorConfig(data).videos || [];
  const [form, setForm] = useState<VideoVisor | null>(null);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const guardarLista = (lista: VideoVisor[]) => {
    setData((d) => ({ ...d, visor_config: { ...getVisorConfig(d), videos: lista } }));
  };
  const set = (k: keyof VideoVisor, v: string | boolean) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const guardar = () => {
    if (!form) return;
    if (!form.video.trim()) {
      setAviso({ tipo: "error", texto: "Falta el video: pegá una URL o subí un archivo desde el equipo." });
      return;
    }
    const limpio: VideoVisor = {
      ...form,
      id: form.id || uid("video"),
      titulo: form.titulo.trim() || "Video del club",
      video: form.video.trim(),
    };
    guardarLista(videos.some((v) => v.id === limpio.id) ? videos.map((v) => (v.id === limpio.id ? limpio : v)) : [...videos, limpio]);
    setForm(null);
    setAviso({ tipo: "ok", texto: `Video «${limpio.titulo}» guardado. Se muestra en la diapositiva Videos del club del Visor TV.` });
  };

  const eliminar = (v: VideoVisor) => {
    if (!confirm(`¿Eliminar el video «${v.titulo}»?`)) return;
    guardarLista(videos.filter((x) => x.id !== v.id));
    setAviso({ tipo: "ok", texto: "Video eliminado." });
  };

  const alternar = (v: VideoVisor) => guardarLista(videos.map((x) => (x.id === v.id ? { ...x, activo: !x.activo } : x)));

  const subirArchivo = (file: File | undefined) => {
    if (!file) return;
    setSubiendo(true);
    const reader = new FileReader();
    reader.onload = () => {
      set("video", String(reader.result));
      setForm((f) => (f && !f.titulo.trim() ? { ...f, titulo: file.name.replace(/\.[^.]+$/, "") } : f));
      setSubiendo(false);
      setAviso({ tipo: "ok", texto: `Archivo «${file.name}» cargado (${(file.size / 1_000_000).toFixed(1)} MB). Guardalo para que rote en el Visor TV.` });
    };
    reader.onerror = () => {
      setSubiendo(false);
      setAviso({ tipo: "error", texto: "No se pudo leer el archivo. Probá con otro formato (.mp4)." });
    };
    reader.readAsDataURL(file);
  };

  const esArchivo = (v: VideoVisor) => v.video.startsWith("data:");

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Clapperboard size={18} className="text-lime-400" /> Videos del club en el Visor TV</h3>
          <p className="mt-1 max-w-3xl text-xs text-slate-400">Clips o grabaciones de la cancha que rotan a pantalla completa como una diapositiva más. Podés pegar una URL (.mp4/.webm) o subir el archivo sin límite de tamaño.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge color="#1e293b">{videos.filter((v) => v.activo).length} activos</Badge>
          <button type="button" onClick={() => { setForm(vacio()); setAviso(null); }} className="inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-lime-300"><Plus size={14} /> Nuevo video</button>
        </div>
      </div>

      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${aviso.tipo === "error" ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>
          {aviso.tipo === "error" ? <X size={15} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={15} className="mt-0.5 shrink-0" />}<span>{aviso.texto}</span>
        </p>
      )}

      {videos.length === 0 ? (
        <p className="mt-4 rounded-2xl border border-dashed border-slate-700 bg-slate-950/50 px-4 py-6 text-center text-sm text-slate-400">Todavía no hay videos. Subí un clip de una grabación en la cancha y activá la diapositiva «Videos del club» en la lista de arriba.</p>
      ) : (
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {videos.map((v) => (
            <div key={v.id} className={`overflow-hidden rounded-2xl border bg-slate-950 ${v.activo ? "border-slate-700" : "border-slate-800 opacity-60"}`}>
              <div className="relative aspect-video bg-slate-900">
                <video src={v.video} className="h-full w-full object-cover" muted loop playsInline preload="metadata" />
                <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-white">🎬 Video</span>
                {esArchivo(v) && <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[10px] font-bold text-white">Archivo</span>}
              </div>
              <div className="p-3">
                <p className="truncate font-bold text-white">{v.titulo}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <label className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-200">
                    <input type="checkbox" checked={v.activo} onChange={() => alternar(v)} className="h-3.5 w-3.5 accent-lime-400" /> Activo
                  </label>
                  <button type="button" aria-label={`Editar video ${v.titulo}`} onClick={() => { setForm({ ...v }); setAviso(null); }} className="rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><Pencil size={13} /></button>
                  <button type="button" aria-label={`Eliminar video ${v.titulo}`} onClick={() => eliminar(v)} className="rounded-full bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-500/20"><Trash2 size={13} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <div className="mt-5 rounded-2xl border border-slate-700 bg-slate-950 p-4">
          <div className="flex items-center justify-between">
            <p className="font-display font-bold text-white">{form.id ? "Editar video" : "Nuevo video"}</p>
            <button type="button" aria-label="Cerrar formulario de video" onClick={() => setForm(null)} className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><X size={15} /></button>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <div><label className={labelCls} htmlFor="video-titulo">Título</label><input id="video-titulo" value={form.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej: Punto de la semana" className={inputCls} /></div>
            <div><label className={labelCls} htmlFor="video-url">Video (URL .mp4 o .webm)</label><input id="video-url" value={esArchivo(form) ? "" : form.video} onChange={(e) => set("video", e.target.value)} placeholder="https://…/clip.mp4" className={inputCls} /></div>
            <div className="flex flex-wrap items-center gap-2 md:col-span-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={subiendo} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-50">
                <Upload size={14} /> {subiendo ? "Cargando archivo…" : "Subir video desde el equipo (sin límite)"}
              </button>
              <input ref={fileRef} type="file" accept="video/*" className="hidden" onChange={(e) => { subirArchivo(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              {form.video && <span className="text-[11px] text-lime-300">Video cargado {esArchivo(form) ? "(archivo)" : "(URL)"}</span>}
              {form.video && <button type="button" onClick={() => set("video", "")} className="text-[11px] font-bold text-rose-300 underline">Quitar video</button>}
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-200 md:col-span-2"><input type="checkbox" checked={form.activo} onChange={(e) => set("activo", e.target.checked)} className="h-4 w-4 accent-lime-400" /> Mostrar en el Visor TV</label>
          </div>
          {form.video && (
            <div className="mt-3 overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
              <video src={form.video} className="aspect-video w-full object-cover" muted loop playsInline controls preload="metadata" />
            </div>
          )}
          <div className="mt-4 flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setForm(null)} className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700">Cancelar</button>
            <button type="button" onClick={guardar} className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300"><Save size={14} /> Guardar video</button>
          </div>
        </div>
      )}
    </Card>
  );
}
