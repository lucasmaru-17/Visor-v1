import { useMemo, useRef, useState } from "react";
import {
  AlertCircle, ArrowDown, ArrowUp, Camera, CheckCircle2, ExternalLink, Eye, Layers,
  Radio, RefreshCw, Sparkles, Trophy, Tv, X, ZoomIn,
} from "lucide-react";
import type { AppData, CategoriaJugador, FondoDiapositiva, GeneroJugador, SistemaPuntos, Torneo, VisorConfig, VisorSlideTipo } from "../lib/logic";
import { CATEGORIAS_JUGADOR, FORMATOS_LABEL, SISTEMA_LABEL } from "../lib/logic";
import { ANIMACIONES, ANIMACIONES_PELEA, construirDiapositivasVisor, getVisorConfig, SLIDE_CATALOGO, SLIDE_META_MAP, SLIDES_CON_FONDO } from "../lib/visor";
import { actualizarUrlTanteadorGlobal, normalizarUrlTanteador, obtenerUrlTanteador } from "../lib/tanteador";
import { Badge, Card, inputCls, labelCls } from "./ui";
import { updateTorneo } from "./views";
import CarteleraEditor from "./CarteleraEditor";
import VideosVisorEditor from "./VideosVisorEditor";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";

async function procesarLogo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El archivo debe ser una imagen (PNG, JPG, WebP o SVG).");
  if (file.size > 8 * 1024 * 1024) throw new Error("El logo no puede superar los 8 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    const max = 320;
    const scale = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || max) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || max) * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo procesar la imagen.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const keepAlpha = /png|webp|svg|gif/i.test(file.type);
    return keepAlpha ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function procesarFondo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El fondo debe ser una imagen (PNG, JPG o WebP).");
  if (file.size > 15 * 1024 * 1024) throw new Error("La imagen de fondo no puede superar los 15 MB.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.naturalWidth || max, img.naturalHeight || max));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round((img.naturalWidth || max) * scale));
    canvas.height = Math.max(1, Math.round((img.naturalHeight || max) * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo procesar la imagen.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function ConfigView({
  data,
  setData,
  torneo,
  onOpenVisor,
}: {
  data: AppData;
  setData: SetData;
  torneo: Torneo;
  onOpenVisor: () => void;
}) {
  const logoRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [probando, setProbando] = useState(false);

  const c = torneo.configuracion;
  const visor = getVisorConfig(data);
  const slidesPreview = useMemo(() => construirDiapositivasVisor(data), [data]);

  const setTorneoConfig = (patch: Partial<typeof c>) =>
    updateTorneo(setData, torneo.id, (t) => ({ ...t, configuracion: { ...t.configuracion, ...patch } }));

  const setClub = (patch: Partial<AppData["club"]>) =>
    setData((d) => ({ ...d, club: { ...d.club, ...patch } }));

  const setVisor = (patch: Partial<VisorConfig>) =>
    setData((d) => {
      const next = { ...getVisorConfig(d), ...patch };
      return {
        ...d,
        visor_config: next,
        torneos: d.torneos.map((t) =>
          t.id === torneo.id
            ? {
                ...t,
                configuracion: {
                  ...t.configuracion,
                  segundos_diapositiva: next.segundos,
                  mostrar_fotos: next.mostrarFotos,
                },
              }
            : t
        ),
      };
    });

  const subirLogo = async (file?: File) => {
    if (!file) return;
    try {
      const logo = await procesarLogo(file);
      setClub({ logo });
      setNotice({ text: "Logo actualizado. Ya se ve en el menú lateral y en el Visor TV." });
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : "No se pudo cargar el logo.", error: true });
    }
  };

  const toggleTorneoVisor = (id: string) => {
    const actual = visor.torneosSeleccionados;
    const next = actual.includes(id) ? actual.filter((x) => x !== id) : [...actual, id];
    setVisor({ alcance: "seleccionados", torneosSeleccionados: next });
  };

  const toggleSlide = (tipo: VisorSlideTipo) => {
    const exists = visor.diapositivas.includes(tipo);
    if (exists && visor.diapositivas.length === 1) {
      setNotice({ text: "Debe quedar al menos una diapositiva activa para el Visor TV.", error: true });
      return;
    }
    const next = exists ? visor.diapositivas.filter((x) => x !== tipo) : [...visor.diapositivas, tipo];
    setVisor({ diapositivas: next });
  };

  const moverSlide = (tipo: VisorSlideTipo, dir: -1 | 1) => {
    const list = [...visor.diapositivas];
    const idx = list.indexOf(tipo);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
    setVisor({ diapositivas: list });
  };

  const toggleGeneroRanking = (g: GeneroJugador) => {
    const actual = visor.generosRanking || ["Caballero", "Dama"];
    const exists = actual.includes(g);
    if (exists && actual.length === 1) return; // siempre queda al menos una rama
    setVisor({ generosRanking: exists ? actual.filter((x) => x !== g) : [...actual, g] });
  };

  const toggleCategoriaRanking = (cat: CategoriaJugador) => {
    const actual = visor.categoriasRanking;
    const exists = actual.includes(cat);
    if (exists && actual.length === 1) return;
    const next = exists ? actual.filter((x) => x !== cat) : [...actual, cat];
    setVisor({ categoriasRanking: next });
  };

  const tanteadorUrlGlobal = obtenerUrlTanteador(data, torneo);

  const probarTanteador = async () => {
    const url = normalizarUrlTanteador(tanteadorUrlGlobal);
    if (!url) {
      setNotice({ text: "Ingresá una URL del tanteador primero.", error: true });
      return;
    }
    setProbando(true);
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 2500);
    try {
      const resp = await fetch(`${url}/api/state?court=1`, { signal: controller.signal });
      if (resp.ok) {
        setNotice({ text: `Conexión exitosa con el tanteador en ${url} (Cancha 1 respondió HTTP ${resp.status}).` });
      } else {
        setNotice({ text: `El servidor ${url} respondió HTTP ${resp.status}.`, error: true });
      }
    } catch {
      setNotice({ text: `No se pudo contactar ${url}. Asegurate de tener corriendo el servidor del tanteador en ese puerto.`, error: true });
    } finally {
      window.clearTimeout(timeout);
      setProbando(false);
    }
  };

  const tituloMarca = data.club.titulo || "VISOR";
  const subtituloMarca = data.club.subtitulo || "Torneos de Pádel";
  const ordenCatalogo = [
    ...visor.diapositivas.map((id) => SLIDE_META_MAP[id]).filter(Boolean),
    ...SLIDE_CATALOGO.filter((s) => !visor.diapositivas.includes(s.id)),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-black text-white">Configuración</h2>
          <p className="text-sm text-slate-400">Personalizá la marca, el logo, el contenido del Visor TV (uno o varios torneos) y el tanteador en vivo.</p>
        </div>
        <button onClick={onOpenVisor} className={primary}>
          <ExternalLink size={15} /> Abrir Visor TV en nueva pestaña
        </button>
      </div>

      {notice && (
        <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>
          {notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />} {notice.text}
        </p>
      )}

      {/* 1. IDENTIDAD Y MARCA */}
      <Card className="p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Sparkles size={18} className="text-lime-400" /> Identidad, Logo y Título</h3>
            <p className="mt-1 text-xs text-slate-400">Cambiá el logo y el título que aparecen arriba a la izquierda (“VISOR · Torneos de Pádel”) y en el encabezado del Visor TV.</p>
          </div>
          <Badge color="#1e293b">Se aplica en vivo</Badge>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Preview + Logo upload */}
          <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/80 p-5">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Vista previa del encabezado</p>
            <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-[#0b1220] p-4">
              {data.club.logo ? (
                <img src={data.club.logo} alt={`Logo de ${tituloMarca}`} className="h-12 w-12 shrink-0 rounded-2xl border border-slate-700 bg-slate-950 object-contain p-1" />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lime-400 font-display text-xl font-black text-slate-950">
                  {(tituloMarca.trim()[0] || "V").toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-black leading-none text-white">{tituloMarca}</p>
                <p className="mt-1 truncate text-[11px] font-bold uppercase tracking-widest text-slate-500">{subtituloMarca}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => logoRef.current?.click()} className={`${secondary} flex-1`}>
                <Camera size={15} /> {data.club.logo ? "Cambiar logo" : "Subir logo"}
              </button>
              {data.club.logo && (
                <button type="button" onClick={() => { setClub({ logo: null }); setNotice({ text: "Logo quitado. Se volvió a la inicial de marca." }); }} className="inline-flex items-center gap-1 rounded-full bg-rose-400/10 px-3.5 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-400/20">
                  <X size={14} /> Quitar
                </button>
              )}
            </div>
            <input ref={logoRef} aria-label="Subir logo de la aplicación" type="file" accept="image/*" className="hidden" onChange={(e) => { void subirLogo(e.target.files?.[0]); e.target.value = ""; }} />
            <p className="text-[11px] leading-relaxed text-slate-500">Acepta PNG transparente, JPG o WebP. Se optimiza automáticamente para guardarlo en el navegador.</p>
          </div>

          {/* Text inputs */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="cfg-titulo">Título principal (marca)</label>
              <input id="cfg-titulo" className={inputCls} value={data.club.titulo ?? ""} onChange={(e) => setClub({ titulo: e.target.value })} placeholder="Ej.: VISOR o MAIPU PADEL" />
            </div>
            <div>
              <label className={labelCls} htmlFor="cfg-subtitulo">Subtítulo</label>
              <input id="cfg-subtitulo" className={inputCls} value={data.club.subtitulo ?? ""} onChange={(e) => setClub({ subtitulo: e.target.value })} placeholder="Ej.: Torneos de Pádel" />
            </div>
            <div>
              <label className={labelCls} htmlFor="cfg-club-nombre">Nombre del club</label>
              <input id="cfg-club-nombre" className={inputCls} value={data.club.nombre} onChange={(e) => setClub({ nombre: e.target.value })} placeholder="Mi Club de Pádel" />
            </div>
            <div>
              <label className={labelCls} htmlFor="cfg-club-ciudad">Sede / Ciudad</label>
              <input id="cfg-club-ciudad" className={inputCls} value={data.club.ciudad} onChange={(e) => setClub({ ciudad: e.target.value })} placeholder="Maipu Padel" />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls} htmlFor="cfg-sponsors">Sponsors del torneo activo (separados por coma)</label>
              <input id="cfg-sponsors" className={inputCls} value={c.sponsors.join(", ")} onChange={(e) => setTorneoConfig({ sponsors: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })} placeholder="Maipu Padel, Café Aroma, Padel Pro Shop" />
            </div>
          </div>
        </div>
      </Card>

      {/* ZOOM / TAMAÑO DE LA INTERFAZ */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><ZoomIn size={18} className="text-lime-400" /> Zoom de la interfaz</h3>
            <p className="mt-1 max-w-2xl text-xs text-slate-400">Agrandá o achicá todo el sistema (gestor y Visor TV). Útil cuando se usa como aplicación de escritorio o en pantallas chicas/grandes. Se guarda con la configuración del club.</p>
          </div>
          <Badge color="#a3e635" text="#0b1220">{Math.min(200, Math.max(60, Number(data.club.zoom) || 100))}%</Badge>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          <button type="button" aria-label="Achicar" onClick={() => setClub({ zoom: Math.max(60, (Number(data.club.zoom) || 100) - 10) })} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl font-black text-white hover:bg-slate-700">−</button>
          <input
            type="range" min={60} max={200} step={5}
            value={Math.min(200, Math.max(60, Number(data.club.zoom) || 100))}
            onChange={(e) => setClub({ zoom: Number(e.target.value) })}
            className="min-w-40 flex-1 accent-lime-400"
            aria-label="Zoom de la interfaz"
          />
          <button type="button" aria-label="Agrandar" onClick={() => setClub({ zoom: Math.min(200, (Number(data.club.zoom) || 100) + 10) })} className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-800 text-xl font-black text-white hover:bg-slate-700">+</button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {[80, 90, 100, 110, 125, 150].map((z) => (
            <button key={z} type="button" onClick={() => setClub({ zoom: z })} className={`rounded-full px-4 py-2 text-xs font-black ${(Number(data.club.zoom) || 100) === z ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{z}%</button>
          ))}
          <button type="button" onClick={() => setClub({ zoom: 100 })} className="rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-slate-400 hover:text-white">Restablecer</button>
        </div>
      </Card>

      {/* 2. CONFIGURACIÓN DEL VISOR TV (UN TORNEO O VARIOS TORNEOS) */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Tv size={19} className="text-lime-400" /> Qué mostrar en el Visor TV</h3>
            <p className="mt-1 text-xs text-slate-400">Elegí si el televisor muestra solo el torneo activo, varios torneos seleccionados o todos, y definí exactamente qué diapositivas rotan. Los cambios se sincronizan al instante con la pestaña del Visor TV.</p>
          </div>
          <Badge color="#a3e635" text="#0b1220">{slidesPreview.length} diapositivas · ciclo {slidesPreview.length * visor.segundos}s</Badge>
        </div>

        {/* Paso 1: Alcance de torneos */}
        <div className="mt-5 space-y-3">
          <p className={labelCls}>1 · Torneos a mostrar en TV</p>
          <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Alcance de torneos en el Visor TV">
            {[
              { id: "activo" as const, titulo: "Solo torneo activo", desc: `Muestra únicamente ${torneo.nombre}` },
              { id: "seleccionados" as const, titulo: "Elegir torneos", desc: "Combiná uno o varios torneos específicos" },
              { id: "todos" as const, titulo: "Todos los torneos", desc: `Rota los ${data.torneos.length} torneos cargados` },
            ].map((op) => (
              <button
                key={op.id}
                type="button"
                role="radio"
                aria-checked={visor.alcance === op.id}
                onClick={() => setVisor({ alcance: op.id })}
                className={`rounded-2xl border p-4 text-left transition ${visor.alcance === op.id ? "border-lime-400 bg-lime-400/10" : "border-slate-800 bg-slate-950/60 hover:border-slate-600"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{op.titulo}</span>
                  {visor.alcance === op.id && <CheckCircle2 size={16} className="text-lime-400" />}
                </div>
                <p className="mt-1 text-xs text-slate-400">{op.desc}</p>
              </button>
            ))}
          </div>

          {visor.alcance === "seleccionados" && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-300">Marcá los torneos que querés rotar en la pantalla:</p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setVisor({ torneosSeleccionados: data.torneos.map((t) => t.id) })} className="text-xs font-bold text-lime-400 hover:underline">Seleccionar todos</button>
                  <span className="text-slate-600">·</span>
                  <button type="button" onClick={() => setVisor({ torneosSeleccionados: [torneo.id] })} className="text-xs font-bold text-slate-400 hover:underline">Solo activo</button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {data.torneos.map((t) => {
                  const checked = visor.torneosSeleccionados.includes(t.id);
                  return (
                    <label
                      key={t.id}
                      className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${checked ? "border-lime-400/50 bg-lime-400/10" : "border-slate-800 bg-slate-900/70 hover:border-slate-700"}`}
                    >
                      <input type="checkbox" checked={checked} onChange={() => toggleTorneoVisor(t.id)} className="h-4 w-4 accent-lime-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">{t.nombre}</p>
                        <p className="text-[11px] text-slate-400">{FORMATOS_LABEL[t.formato]} · {t.parejas.length} parejas · {t.partidos.length} partidos</p>
                      </div>
                      {t.activo && <Badge color="#a3e635" text="#0b1220">Activo</Badge>}
                    </label>
                  );
                })}
              </div>
              {visor.torneosSeleccionados.length === 0 && (
                <p className="mt-2 text-xs text-amber-300">No marcaste ningún torneo: el Visor usará el torneo activo por defecto.</p>
              )}
            </div>
          )}
        </div>

        {/* Paso 2: Diapositivas y orden */}
        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          <div className="space-y-2 lg:col-span-3">
            <p className={labelCls}>2 · Diapositivas a mostrar y orden</p>
            <div className="space-y-2">
              {ordenCatalogo.map((s) => {
                const activa = visor.diapositivas.includes(s.id);
                const idx = visor.diapositivas.indexOf(s.id);
                return (
                  <div key={s.id} className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 ${activa ? "border-slate-700 bg-slate-950" : "border-slate-800/70 bg-slate-950/40 opacity-65"}`}>
                    <input
                      id={`slide-${s.id}`}
                      type="checkbox"
                      checked={activa}
                      onChange={() => toggleSlide(s.id)}
                      className="h-4 w-4 accent-lime-400"
                    />
                    <label htmlFor={`slide-${s.id}`} className="min-w-0 flex-1 cursor-pointer">
                      <span className="flex items-center gap-2 text-sm font-bold text-white">
                        {s.label}
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-400">
                          {s.alcance === "global" ? "Global" : "Por torneo"}
                        </span>
                      </span>
                      <span className="block text-xs text-slate-400">{s.desc}</span>
                    </label>
                    {activa && (
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label={`Subir ${s.label}`} disabled={idx === 0} onClick={() => moverSlide(s.id, -1)} className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 disabled:opacity-30"><ArrowUp size={13} /></button>
                        <button type="button" aria-label={`Bajar ${s.label}`} disabled={idx === visor.diapositivas.length - 1} onClick={() => moverSlide(s.id, 1)} className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 disabled:opacity-30"><ArrowDown size={13} /></button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {visor.diapositivas.includes("ranking") && (
              <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950 p-3.5">
                <p className="text-xs font-bold text-slate-300">Ramas a mostrar en la diapositiva de Ranking (cada una con su propia tabla):</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(["Caballero", "Dama"] as GeneroJugador[]).map((g) => {
                    const on = (visor.generosRanking || ["Caballero", "Dama"]).includes(g);
                    return (
                      <button key={g} type="button" aria-pressed={on} onClick={() => toggleGeneroRanking(g)} className={`rounded-full px-4 py-1.5 text-xs font-black ${on ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}>
                        {g === "Caballero" ? "Caballeros" : "Damas"}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-xs font-bold text-slate-300">Categorías a mostrar en la diapositiva de Ranking:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CATEGORIAS_JUGADOR.map((cat) => {
                    const on = visor.categoriasRanking.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleCategoriaRanking(cat)}
                        className={`rounded-full px-3 py-1.5 text-xs font-black ${on ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Paso 3: Opciones + Preview del ciclo */}
          <div className="space-y-4 lg:col-span-2">
            <div>
              <p className={labelCls}>3 · Reproducción</p>
              <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
                <div>
                  <label className={labelCls} htmlFor="cfg-segundos">Segundos por diapositiva</label>
                  <input id="cfg-segundos" type="number" min={3} max={60} className={inputCls} value={visor.segundos} onChange={(e) => setVisor({ segundos: Math.max(3, Math.min(60, Number(e.target.value) || 6)) })} />
                </div>
                <label className="flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
                  Rotación automática
                  <input type="checkbox" checked={visor.rotacionAutomatica} onChange={(e) => setVisor({ rotacionAutomatica: e.target.checked })} className="h-4 w-4 accent-lime-400" />
                </label>
                <label className="flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
                  Mostrar fotos de jugadores
                  <input type="checkbox" checked={visor.mostrarFotos} onChange={(e) => setVisor({ mostrarFotos: e.target.checked })} className="h-4 w-4 accent-lime-400" />
                </label>
                <label className="flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
                  Mostrar barra de sponsors
                  <input type="checkbox" checked={visor.mostrarSponsors} onChange={(e) => setVisor({ mostrarSponsors: e.target.checked })} className="h-4 w-4 accent-lime-400" />
                </label>
                <label className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
                  <span>Pantalla de pelea para partidos en juego<span className="block text-[10px] font-normal text-slate-400">Fotos de los jugadores y tanteador en vivo de cada lado</span></span>
                  <input type="checkbox" aria-label="Pantalla de pelea para partidos en juego" checked={visor.mostrarEnVivo !== false} onChange={(e) => setVisor({ mostrarEnVivo: e.target.checked })} className="h-4 w-4 accent-lime-400" />
                </label>
                <label className="flex items-center justify-between rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200">
                  Mostrar reloj en vivo
                  <input type="checkbox" checked={visor.mostrarReloj} onChange={(e) => setVisor({ mostrarReloj: e.target.checked })} className="h-4 w-4 accent-lime-400" />
                </label>
              </div>
            </div>

            <div className="rounded-2xl border border-lime-400/20 bg-lime-400/5 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-lime-300"><Layers size={14} /> Secuencia que verá el TV</p>
                <span className="text-[11px] font-bold text-slate-400">{slidesPreview.length} slides</span>
              </div>
              <ol className="mt-3 max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                {slidesPreview.map((s, i) => (
                  <li key={s.key} className="flex items-center gap-2 rounded-lg bg-slate-950/80 px-2.5 py-1.5 text-slate-200">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono2 text-[10px] font-bold text-lime-400">{i + 1}</span>
                    <span className="truncate font-semibold">{s.label}</span>
                  </li>
                ))}
              </ol>
              <button type="button" onClick={onOpenVisor} className={`${primary} mt-4 w-full`}>
                <Eye size={15} /> Abrir Visor TV en nueva pestaña
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* ANIMACIÓN DE DIAPOSITIVAS */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Sparkles size={18} className="text-lime-400" /> Animación de las diapositivas</h3>
            <p className="mt-1 max-w-3xl text-xs text-slate-400">Elegí cómo entra cada diapositiva cuando rota el Visor TV. Hay 10 animaciones distintas y el cambio se aplica en vivo.</p>
          </div>
          <Badge color="#1e293b">10 opciones</Badge>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {ANIMACIONES.map((a) => (
            <button key={a.id} type="button" onClick={() => setVisor({ animacion: a.id })} aria-pressed={(visor.animacion || "fundido") === a.id} className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${(visor.animacion || "fundido") === a.id ? "border-lime-400 bg-lime-400/15 text-lime-200" : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600"}`}>
              <span className="block">{a.label}</span>
              <span className="mt-0.5 block font-mono2 text-[10px] font-normal text-slate-500">{a.id}</span>
            </button>
          ))}
        </div>
      </Card>

      {/* ANIMACIÓN DE LA PANTALLA DE PELEA */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Tv size={18} className="text-lime-400" /> Pantalla de pelea (partidos en juego): estilo y animación</h3>
            <p className="mt-1 max-w-3xl text-xs text-slate-400">Elegí cómo se ve la pantalla del partido en vivo del Visor TV. Cada estilo cambia <strong className="text-slate-200">todo el diseño</strong>, no solo el fondo: la composición, cómo se muestran las fotos y los nombres, dónde va el marcador (puntos, games y sets), la tipografía, los colores y las animaciones. Son 10 estilos distintos (la clásica de pelea + 9 nuevos) y el cambio se aplica en vivo.</p>
          </div>
          <Badge color="#1e293b">10 estilos</Badge>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
          {ANIMACIONES_PELEA.map((a) => (
            <button key={a.id} type="button" onClick={() => setVisor({ animacionPelea: a.id })} aria-pressed={(visor.animacionPelea || "clasica") === a.id} className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${(visor.animacionPelea || "clasica") === a.id ? "border-lime-400 bg-lime-400/15 text-lime-200" : "border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600"}`}>
              <span className="block">{a.label}</span>
              <span className="mt-0.5 block text-[10px] font-normal leading-snug text-slate-500">{a.desc}</span>
              <span className="mt-1 block font-mono2 text-[10px] font-normal text-slate-600">{a.id}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">Los estilos se ven cuando hay un partido o desafío en juego en el Visor TV (pantalla «Partido en vivo»). El estilo elegido se guarda en la configuración del club (también en el backend Python) y se sincroniza al instante con la pestaña del Visor.</p>
      </Card>

      <CarteleraEditor data={data} setData={setData} />

      <VideosVisorEditor data={data} setData={setData} />

      {/* FONDOS DE DIAPOSITIVAS */}
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Camera size={18} className="text-lime-400" /> Fondos de las diapositivas</h3>
            <p className="mt-1 text-xs text-slate-400">Subí una imagen o elegí un color para cada diapositiva del Visor TV. Con “Oscurecer” mantenés el texto legible.</p>
          </div>
          <Badge color="#1e293b">Se aplica en vivo</Badge>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {SLIDES_CON_FONDO.map((s) => {
            const fondo: FondoDiapositiva = visor.fondos?.[s.id] || {};
            const oscurecer = fondo.oscurecer ?? (fondo.imagen ? 60 : 0);
            const actualizar = (patch: Partial<FondoDiapositiva> | null) => {
              const fondos = { ...(visor.fondos || {}) };
              if (patch === null) delete fondos[s.id];
              else fondos[s.id] = { ...fondo, ...patch };
              setVisor({ fondos });
            };
            return (
              <div key={s.id} className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/70">
                <div className="relative h-28 overflow-hidden" style={{ background: fondo.color || "#0f172a" }}>
                  {fondo.imagen && <img src={fondo.imagen} alt={`Fondo de ${s.label}`} className="absolute inset-0 h-full w-full object-cover" />}
                  <div className="absolute inset-0 bg-slate-950" style={{ opacity: oscurecer / 100 }} />
                  <div className="relative flex h-full items-end p-3"><p className="font-display text-sm font-black text-white drop-shadow">{s.label}</p></div>
                  {!fondo.imagen && !fondo.color && <span className="absolute right-2 top-2 rounded-full bg-slate-800/90 px-2 py-0.5 text-[10px] font-bold text-slate-300">Por defecto</span>}
                </div>
                <div className="space-y-3 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className={`${secondary} cursor-pointer`}>
                      <Camera size={13} /> {fondo.imagen ? "Cambiar imagen" : "Subir imagen"}
                      <input type="file" accept="image/*" aria-label={`Subir fondo para ${s.label}`} className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; try { const imagen = await procesarFondo(file); actualizar({ imagen, oscurecer: fondo.oscurecer ?? 55 }); setNotice({ text: `Fondo aplicado a “${s.label}”.` }); } catch (err) { setNotice({ text: err instanceof Error ? err.message : "No se pudo cargar el fondo.", error: true }); } }} />
                    </label>
                    <label className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-white">
                      Color <input type="color" aria-label={`Color de fondo para ${s.label}`} value={fondo.color || "#0f172a"} onChange={(e) => actualizar({ color: e.target.value })} className="h-5 w-7 rounded border-0 bg-transparent" />
                    </label>
                    {(fondo.imagen || fondo.color) && <button type="button" aria-label={`Quitar fondo de ${s.label}`} onClick={() => actualizar(null)} className="inline-flex items-center gap-1 rounded-full bg-rose-400/10 px-3 py-2 text-xs font-bold text-rose-300"><X size={13} /> Quitar</button>}
                  </div>
                  <label className="block text-[11px] font-bold text-slate-400">
                    Oscurecer: {oscurecer}%
                    <input type="range" min={0} max={90} step={5} aria-label={`Oscurecer fondo de ${s.label}`} value={oscurecer} onChange={(e) => actualizar({ oscurecer: Number(e.target.value) })} className="mt-1 w-full accent-lime-400" />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 3. TORNEO ACTIVO Y TANTEADOR */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-6">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><Trophy size={18} className="text-lime-400" /> Torneo activo · {torneo.nombre}</h3>
          <div className="mt-4 space-y-4">
            <div>
              <label className={labelCls} htmlFor="cfg-sistema-puntos">Sistema de puntos</label>
              <select id="cfg-sistema-puntos" className={inputCls} value={c.sistema_puntos} onChange={(e) => setTorneoConfig({ sistema_puntos: e.target.value as SistemaPuntos })}>
                {Object.entries(SISTEMA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className={labelCls} htmlFor="cfg-color-primario">Color primario</label>
                <div className="flex items-center gap-2">
                  <input id="cfg-color-primario" type="color" className="h-11 w-14 rounded-lg border border-slate-700 bg-slate-950" value={c.colores.primario} onChange={(e) => setTorneoConfig({ colores: { ...c.colores, primario: e.target.value } })} />
                  <span className="font-mono2 text-xs text-slate-400">{c.colores.primario}</span>
                </div>
              </div>
              <div>
                <label className={labelCls} htmlFor="cfg-color-secundario">Color secundario</label>
                <div className="flex items-center gap-2">
                  <input id="cfg-color-secundario" type="color" className="h-11 w-14 rounded-lg border border-slate-700 bg-slate-950" value={c.colores.secundario} onChange={(e) => setTorneoConfig({ colores: { ...c.colores, secundario: e.target.value } })} />
                  <span className="font-mono2 text-xs text-slate-400">{c.colores.secundario}</span>
                </div>
              </div>
            </div>
            <label className="flex items-center justify-between rounded-xl bg-slate-950/60 px-4 py-3 text-sm text-slate-200">
              Partido por 3er puesto
              <input type="checkbox" checked={c.tercer_puesto} onChange={(e) => setTorneoConfig({ tercer_puesto: e.target.checked })} className="h-5 w-5 accent-lime-400" />
            </label>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Radio size={18} className="text-amber-400" /> Tanteador en vivo</h3>
            <Badge color="#fbbf24" text="#0b1220">Global · todo el sistema</Badge>
          </div>
          <div className="mt-4 space-y-4">
            <div>
              <label className={labelCls} htmlFor="cfg-tanteador-url">URL del servidor de tanteador (global)</label>
              <input id="cfg-tanteador-url" className={inputCls} value={tanteadorUrlGlobal} onChange={(e) => actualizarUrlTanteadorGlobal(setData, e.target.value)} placeholder="http://localhost:8000" />
              <p className="mt-1 text-xs text-slate-400">Se usa en <strong>Partidos de todos los torneos</strong>, <strong>Resultados</strong>, <strong>Agenda</strong>, <strong>Bracket</strong> y <strong>Desafíos</strong>.</p>
            </div>
            <button type="button" onClick={() => void probarTanteador()} disabled={probando} className={secondary}>
              <RefreshCw size={14} className={probando ? "animate-spin" : ""} /> {probando ? "Probando…" : "Probar conexión con Cancha 1"}
            </button>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 text-xs leading-relaxed text-slate-400">
              <p className="font-bold text-slate-200">Cómo funciona (igual al sistema base)</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li><strong>Envío automático:</strong> al poner un partido o desafío en <strong className="text-amber-300">En juego</strong> (o cambiar cancha / invertir lados), se envían los nombres con <span className="font-mono2 text-slate-200">POST /api/state</span>.</li>
                <li><strong>Auto (cargar resultado):</strong> lee <span className="font-mono2 text-slate-200">GET /api/state?court=N</span> y guarda el resultado final respetando lados invertidos.</li>
                <li><strong>Reset:</strong> pone el marcador de esa cancha en 0 con <span className="font-mono2 text-slate-200">POST /api/press</span>.</li>
              </ul>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
