import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  AlertCircle, Camera, CheckCircle2, Copy, CreditCard, Download, Eye, EyeOff, IdCard, Layers, Move,
  Plus, Printer, Save, Search, Trash2, Type, Square, Image as ImageIcon, QrCode, Trophy,
} from "lucide-react";
import type { AppData, CampoCarnet, CarnetDesign, CarnetPlantilla, ElementoCarnet, Jugador, TipoElementoCarnet } from "../lib/logic";
import { qrTexto } from "../lib/canje";
import { nombreCompleto, nombreMostrar, normalizarJugador } from "../lib/players";
import {
  cargarImagen, clonar, dibujarCarnet, imprimirCarnet, normalizarDisenoCarnet, nuevoElemento, PALETA_CARNET,
  PLANTILLAS_CARNET, PROPORCION_CARNET, renderizarCaraPNG, type CajaElemento, type RecursosCarnet,
} from "../lib/carnet";
import { Avatar, Badge, Card, Empty, inputCls, labelCls } from "./ui";
import { QrImage } from "./Qr";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";
const ANCHO_MOTOR = 1000;
const ALTO_MOTOR = Math.round(ANCHO_MOTOR / PROPORCION_CARNET);

const CAMPOS: { valor: CampoCarnet; nombre: string }[] = [
  { valor: "nombre", nombre: "Nombre (o apodo)" },
  { valor: "nombreCompleto", nombre: "Nombre completo / categoría" },
  { valor: "apodo", nombre: "Apodo" },
  { valor: "categoria", nombre: "Categoría" },
  { valor: "posicion", nombre: "Posición" },
  { valor: "genero", nombre: "Género" },
  { valor: "numeroSocio", nombre: "N° de socio" },
  { valor: "club", nombre: "Nombre del club" },
  { valor: "titulo", nombre: "Título de marca" },
  { valor: "subtitulo", nombre: "Subtítulo" },
  { valor: "validez", nombre: "Validez" },
  { valor: "nota", nombre: "Texto extra del socio" },
  { valor: "reglamento", nombre: "Reglamento" },
  { valor: "pie", nombre: "Pie del reverso" },
  { valor: "texto", nombre: "Texto fijo" },
];

const ETIQUETA_TIPO: Record<TipoElementoCarnet, string> = { texto: "Texto", etiqueta: "Etiqueta", foto: "Foto", qr: "Código QR", logo: "Logo", barra: "Barra / línea" };

async function procesarFondo(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("El fondo debe ser una imagen.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const max = 1400;
    const escala = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * escala);
    canvas.height = Math.round(img.naturalHeight * escala);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function descargarDataUrl(dataUrl: string, nombre: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function CarnetView({ data, setData }: { data: AppData; setData: SetData }) {
  const design = useMemo(() => normalizarDisenoCarnet(data.club.carnet_design), [data.club.carnet_design]);
  const guardadas: CarnetPlantilla[] = data.carnet_plantillas || [];
  const [cara, setCara] = useState<"frente" | "reverso">("frente");
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [seleccionadoId, setSeleccionadoId] = useState(data.jugadores_catalogo[0]?.id || "");
  const [q, setQ] = useState("");
  const [nombrePlantilla, setNombrePlantilla] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [recursos, setRecursos] = useState<RecursosCarnet>({});
  const [trabajando, setTrabajando] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cajasRef = useRef<Record<string, CajaElemento>>({});
  const arrastre = useRef<{ id: string; modo: "mover" | "redimensionar"; px: number; py: number; original: ElementoCarnet } | null>(null);

  const jugador: Jugador | undefined = data.jugadores_catalogo.find((j) => j.id === seleccionadoId) || data.jugadores_catalogo[0];
  const elementos = design.caras![cara].elementos;
  const seleccionado = elementos.find((e) => e.id === seleccion);
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return data.jugadores_catalogo.filter((j) => !t || `${nombreCompleto(j)} ${j.apodo || ""} ${j.numeroSocio || ""}`.toLowerCase().includes(t));
  }, [data.jugadores_catalogo, q]);

  /* --------------------------- estado --------------------------- */
  const setDiseno = useCallback((patch: Partial<CarnetDesign>) => {
    setData((d) => ({ ...d, club: { ...d.club, carnet_design: { ...normalizarDisenoCarnet(d.club.carnet_design), ...patch } } }));
  }, [setData]);
  const setElementos = useCallback((fn: (els: ElementoCarnet[]) => ElementoCarnet[]) => {
    setData((d) => {
      const actual = normalizarDisenoCarnet(d.club.carnet_design);
      return { ...d, club: { ...d.club, carnet_design: { ...actual, caras: { ...actual.caras!, [cara]: { elementos: fn(actual.caras![cara].elementos) } } } } };
    });
  }, [setData, cara]);
  const actualizarSeleccionado = (patch: Partial<ElementoCarnet>) => { if (seleccion) setElementos((els) => els.map((e) => (e.id === seleccion ? { ...e, ...patch } : e))); };
  const setJugador = (id: string, patch: Partial<Jugador>) => setData((d) => ({ ...d, jugadores_catalogo: d.jugadores_catalogo.map((j) => (j.id === id ? { ...j, ...patch } : j)) }));

  /* --------------------- recursos (foto, QR, logo) --------------------- */
  useEffect(() => {
    let activo = true;
    void (async () => {
      if (!jugador) return;
      const j = normalizarJugador(jugador);
      const qrUrl = await QRCode.toDataURL(qrTexto(j), { width: 420, margin: 1, color: { dark: "#0b1220", light: "#ffffff" } });
      const [foto, logo, fondo, qr] = await Promise.all([cargarImagen(j.foto), cargarImagen(data.club.logo), cargarImagen(design.imagenFondo), cargarImagen(qrUrl)]);
      if (activo) setRecursos({ foto, logo, fondo, qr });
    })();
    return () => { activo = false; };
  }, [jugador, data.club.logo, design.imagenFondo]);

  /* --------------------- dibujo de la vista previa --------------------- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !jugador) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    cajasRef.current = dibujarCarnet(ctx, ANCHO_MOTOR, ALTO_MOTOR, design.caras![cara], design, jugador, data.club, recursos, { seleccion });
  }, [design, cara, seleccion, jugador, recursos, data.club]);

  /* --------------------- arrastrar y redimensionar --------------------- */
  const aCoordenadas = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { px: ((e.clientX - rect.left) / rect.width) * ANCHO_MOTOR, py: ((e.clientY - rect.top) / rect.height) * ALTO_MOTOR };
  };
  const alPresionar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { px, py } = aCoordenadas(e);
    const el = [...elementos].reverse().find((x) => {
      const c = cajasRef.current[x.id];
      if (!c || x.visible === false) return false;
      return px >= c.x - 6 && px <= c.x + c.w + 6 && py >= c.y - 6 && py <= c.y + c.h + 6;
    });
    if (!el) { setSeleccion(null); return; }
    setSeleccion(el.id);
    const caja = cajasRef.current[el.id];
    const enEsquina = Math.abs(px - (caja.x + caja.w)) < 22 && Math.abs(py - (caja.y + caja.h)) < 22 && el.tipo !== "texto";
    e.currentTarget.setPointerCapture(e.pointerId);
    arrastre.current = { id: el.id, modo: enEsquina ? "redimensionar" : "mover", px, py, original: { ...el } };
  };
  const alMover = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const estado = arrastre.current;
    if (!estado) return;
    const { px, py } = aCoordenadas(e);
    const dx = ((px - estado.px) / ANCHO_MOTOR) * 100;
    const dy = ((py - estado.py) / ALTO_MOTOR) * 100;
    const o = estado.original;
    const limitar = (v: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(v * 10) / 10));
    if (estado.modo === "mover") {
      setElementos((els) => els.map((x) => (x.id === estado.id ? { ...x, x: limitar(o.x + dx, -20, 100), y: limitar(o.y + dy, -20, 100) } : x)));
    } else {
      setElementos((els) => els.map((x) => (x.id === estado.id ? { ...x, w: limitar(o.w + dx, 3, 100), h: limitar(o.h + dy, 2, 100) } : x)));
    }
  };
  const alSoltar = (e: React.PointerEvent<HTMLCanvasElement>) => {
    arrastre.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  };

  // Mover con flechas el elemento seleccionado
  useEffect(() => {
    const h = (ev: KeyboardEvent) => {
      if (!seleccion) return;
      const t = ev.target as HTMLElement | null;
      if (t && ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      const paso = ev.shiftKey ? 2 : 0.5;
      const d = { ArrowUp: [0, -paso], ArrowDown: [0, paso], ArrowLeft: [-paso, 0], ArrowRight: [paso, 0] }[ev.key];
      if (!d) return;
      ev.preventDefault();
      setElementos((els) => els.map((x) => (x.id === seleccion ? { ...x, x: Math.round((x.x + d[0]) * 10) / 10, y: Math.round((x.y + d[1]) * 10) / 10 } : x)));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [seleccion, setElementos]);

  /* --------------------- alta / baja de elementos --------------------- */
  const agregar = (tipo: TipoElementoCarnet) => {
    const comunes: Record<TipoElementoCarnet, Partial<ElementoCarnet>> = {
      texto: { campo: "texto", texto: "NUEVO TEXTO", w: 34, h: 9, tamano: 5, color: "claro", negrita: true },
      etiqueta: { campo: "categoria", w: 14, h: 9, tamano: 4.2, fondo: "secundario", color: "#0b1220", radio: 20 },
      foto: { w: 20, h: 44, radio: 12, color: "secundario" },
      qr: { w: 16, h: 28, radio: 8 },
      logo: { w: 9, h: 15, radio: 20 },
      barra: { w: 30, h: 1.5, color: "secundario", radio: 0 },
    };
    const desplazamiento = (elementos.length % 6) * 4;
    const el = nuevoElemento(tipo, { ...comunes[tipo], x: 12 + desplazamiento, y: 20 + desplazamiento });
    setElementos((els) => [...els, el]);
    setSeleccion(el.id);
  };
  const duplicar = () => {
    if (!seleccionado) return;
    const copia = { ...clonar(seleccionado), id: nuevoElemento("texto").id, x: seleccionado.x + 2, y: seleccionado.y + 2 };
    setElementos((els) => [...els, copia]);
    setSeleccion(copia.id);
  };
  const eliminar = () => { if (!seleccion) return; setElementos((els) => els.filter((e) => e.id !== seleccion)); setSeleccion(null); };
  const moverCapa = (direccion: 1 | -1) => {
    if (!seleccion) return;
    setElementos((els) => {
      const i = els.findIndex((e) => e.id === seleccion);
      const destino = i + direccion;
      if (i < 0 || destino < 0 || destino >= els.length) return els;
      const copia = [...els];
      [copia[i], copia[destino]] = [copia[destino], copia[i]];
      return copia;
    });
  };

  /* --------------------- plantillas --------------------- */
  const aplicarDiseno = (nuevo: CarnetDesign, mensaje: string) => {
    setDiseno(clonar(nuevo));
    setSeleccion(null);
    setNotice({ text: mensaje });
  };
  const guardarPlantilla = () => {
    if (!nombrePlantilla.trim()) { setNotice({ text: "Poné un nombre a la plantilla.", error: true }); return; }
    const existente = guardadas.find((p) => p.nombre.toLowerCase() === nombrePlantilla.trim().toLowerCase());
    if (existente && !confirm(`Ya existe la plantilla "${existente.nombre}". ¿Reemplazarla?`)) return;
    const designGuardar: CarnetDesign = { ...clonar(design), plantilla: nombrePlantilla.trim() };
    setData((d) => {
      const actuales = d.carnet_plantillas || [];
      const lista = existente ? actuales.map((p) => (p.id === existente.id ? { ...p, design: designGuardar, creada: new Date().toISOString() } : p)) : [...actuales, { id: `plant_${Date.now().toString(36)}`, nombre: nombrePlantilla.trim(), creada: new Date().toISOString(), design: designGuardar }];
      return { ...d, carnet_plantillas: lista, club: { ...d.club, carnet_design: designGuardar } };
    });
    setNombrePlantilla("");
    setNotice({ text: `Plantilla "${designGuardar.plantilla}" guardada con frente y reverso.` });
  };
  const borrarPlantilla = (id: string) => {
    const p = guardadas.find((x) => x.id === id);
    if (!p || !confirm(`¿Eliminar la plantilla "${p.nombre}"?`)) return;
    setData((d) => ({ ...d, carnet_plantillas: (d.carnet_plantillas || []).filter((x) => x.id !== id) }));
    setNotice({ text: "Plantilla eliminada." });
  };

  /* --------------------- exportar / imprimir --------------------- */
  const recursosListos = async () => recursos.foto !== undefined && recursos.qr !== undefined;
  const exportarPng = async (lado: "frente" | "reverso") => {
    if (!jugador) return;
    setTrabajando(true);
    try {
      const { dataUrl } = await renderizarCaraPNG(design, lado, jugador, data.club, 1024, await recursosListos() ? recursos : undefined);
      descargarDataUrl(dataUrl, `carnet-${jugador.numeroSocio || jugador.id}-${lado}.png`);
      setNotice({ text: `PNG del ${lado} descargado (misma imagen que ves en el editor).` });
    } finally { setTrabajando(false); }
  };
  const imprimir = async () => {
    if (!jugador) return;
    setTrabajando(true);
    try {
      const frente = await renderizarCaraPNG(design, "frente", jugador, data.club);
      const reverso = await renderizarCaraPNG(design, "reverso", jugador, data.club, 1024, frente.rec);
      await imprimirCarnet(frente.dataUrl, reverso.dataUrl);
      setNotice({ text: "Se abrió la impresión a tamaño real CR80 (85,6 × 54 mm), frente y reverso." });
    } finally { setTrabajando(false); }
  };

  if (!jugador) {
    return <div className="space-y-5"><h2 className="font-display text-2xl font-black text-white">Carnet del club</h2><Empty icon={<IdCard size={28} />} title="Sin jugadores" desc="Cargá jugadores para fabricar sus carnets." /></div>;
  }

  const inp = `${inputCls} !py-2 !text-xs`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><CreditCard className="text-lime-400" size={25} /> Carnet del club</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Editor completo: movés y redimensionás cada elemento sobre la tarjeta, elegís plantillas o guardás las tuyas. Lo que ves es exactamente lo que se imprime y se descarga.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => void exportarPng("frente")} disabled={trabajando} className={secondary}><Download size={14} /> Frente PNG</button>
          <button onClick={() => void exportarPng("reverso")} disabled={trabajando} className={secondary}><Download size={14} /> Reverso PNG</button>
          <button onClick={() => void imprimir()} disabled={trabajando} className={primary}><Printer size={15} /> Imprimir carnet</button>
        </div>
      </div>
      {notice && <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</p>}

      <datalist id="campos-carnet">{CAMPOS.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}</datalist>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ------------------------- LIENZO ------------------------- */}
        <div className="space-y-4">
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5 rounded-xl bg-slate-950 p-1" role="tablist" aria-label="Cara del carnet">
                {(["frente", "reverso"] as const).map((c) => (
                  <button key={c} role="tab" aria-selected={cara === c} onClick={() => { setCara(c); setSeleccion(null); }} className={`rounded-lg px-4 py-2 text-xs font-black capitalize ${cara === c ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}>{c}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { tipo: "texto" as const, icono: <Type size={13} />, texto: "Texto" },
                  { tipo: "etiqueta" as const, icono: <Square size={13} />, texto: "Etiqueta" },
                  { tipo: "foto" as const, icono: <ImageIcon size={13} />, texto: "Foto" },
                  { tipo: "qr" as const, icono: <QrCode size={13} />, texto: "QR" },
                  { tipo: "logo" as const, icono: <Trophy size={13} />, texto: "Logo" },
                  { tipo: "barra" as const, icono: <Move size={13} />, texto: "Barra" },
                ]).map((b) => <button key={b.tipo} onClick={() => agregar(b.tipo)} className={secondary}><Plus size={12} /> {b.icono} {b.texto}</button>)}
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-[#05070d] p-3 sm:p-5">
              <div className="mx-auto w-full max-w-[860px]">
                <canvas
                  ref={canvasRef}
                  width={ANCHO_MOTOR}
                  height={ALTO_MOTOR}
                  data-testid="carnet-canvas"
                  role="img"
                  aria-label={`Vista previa del ${cara} del carnet de ${nombreMostrar(normalizarJugador(jugador))} · N° SOCIO ${normalizarJugador(jugador).numeroSocio || "0000"}`}
                  onPointerDown={alPresionar}
                  onPointerMove={alMover}
                  onPointerUp={alSoltar}
                  onPointerCancel={alSoltar}
                  className="block w-full cursor-grab touch-none select-none rounded-xl shadow-[0_20px_60px_rgba(0,0,0,.6)] active:cursor-grabbing"
                  style={{ aspectRatio: `${PROPORCION_CARNET}` }}
                />
              </div>
              <p className="mt-3 text-center text-[11px] text-slate-500">Arrastrá un elemento para moverlo · arrastrá la esquina inferior derecha para agrandarlo · flechas del teclado para ajuste fino (Shift = más rápido).</p>
            </div>

            {/* Capas */}
            <div className="mt-4">
              <p className="mb-2 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500"><Layers size={13} /> Capas del {cara} (de atrás hacia adelante)</p>
              <div className="flex flex-wrap gap-1.5">
                {elementos.map((el, i) => (
                  <button key={el.id} onClick={() => setSeleccion(el.id)} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${seleccion === el.id ? "border-lime-400 bg-lime-400/15 text-lime-300" : "border-slate-800 bg-slate-950/70 text-slate-300"}`}>
                    {i + 1}. {ETIQUETA_TIPO[el.tipo]}{el.campo && el.campo !== "texto" ? ` · ${CAMPOS.find((c) => c.valor === el.campo)?.nombre || el.campo}` : el.texto ? ` · ${el.texto.slice(0, 12)}` : ""}{el.visible === false ? " (oculto)" : ""}
                  </button>
                ))}
              </div>
            </div>
          </Card>

          {/* Plantillas */}
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Layers size={18} className="text-lime-400" /> Plantillas de carnet</h3>
              <Badge color="#1e293b">Activa: {design.plantilla || "Personalizada"}</Badge>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {PLANTILLAS_CARNET.map((p) => (
                <div key={p.id} className={`overflow-hidden rounded-2xl border ${design.plantilla === p.nombre ? "border-lime-400" : "border-slate-800"} bg-slate-950/70`}>
                  <div className="relative h-20" style={{ background: `linear-gradient(135deg, ${p.design.colorPrimario}, #05070d)` }}>
                    <span className="absolute left-2 top-2 h-10 w-1.5" style={{ background: p.design.colorSecundario }} />
                    <span className="absolute bottom-2 left-4 h-1.5 w-12 rounded-full" style={{ background: p.design.colorSecundario }} />
                    <span className="absolute bottom-4 left-4 h-2 w-20 rounded-full bg-white/70" />
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-black text-white">{p.nombre}</p>
                    <p className="mt-0.5 text-[11px] leading-snug text-slate-400">{p.descripcion}</p>
                    <button onClick={() => { if (confirm(`¿Aplicar la plantilla "${p.nombre}"? Se reemplaza el diseño actual (frente y reverso).`)) aplicarDiseno({ ...clonar(p.design), imagenFondo: design.imagenFondo }, `Plantilla "${p.nombre}" aplicada.`); }} className={`${secondary} mt-3 w-full`}>Aplicar plantilla</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-[220px] flex-1"><label className={labelCls} htmlFor="plantilla-nombre">Nombre de la plantilla</label><input id="plantilla-nombre" className={inputCls} value={nombrePlantilla} onChange={(e) => setNombrePlantilla(e.target.value)} placeholder="Ej.: Carnet Socios 2027" /></div>
                <button onClick={guardarPlantilla} className={primary}><Save size={15} /> Guardar plantilla actual</button>
              </div>
              {guardadas.length > 0 ? (
                <div className="mt-4 space-y-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Plantillas guardadas ({guardadas.length})</p>
                  {guardadas.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950/70 px-3.5 py-2.5">
                      <span className="h-8 w-12 shrink-0 rounded-md" style={{ background: `linear-gradient(135deg, ${p.design.colorPrimario}, ${p.design.colorSecundario})` }} />
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{p.nombre}</p><p className="text-[11px] text-slate-500">{p.design.plantilla || "Personalizada"} · guardada {new Date(p.creada).toLocaleDateString("es-AR")}</p></div>
                      <button onClick={() => aplicarDiseno(p.design, `Plantilla "${p.nombre}" aplicada.`)} className={secondary}>Aplicar</button>
                      <button aria-label={`Eliminar plantilla ${p.nombre}`} onClick={() => borrarPlantilla(p.id)} className="rounded-full bg-slate-800 p-2 text-rose-400"><Trash2 size={14} /></button>
                    </div>
                  ))}
                </div>
              ) : <p className="mt-3 text-xs text-slate-500">Todavía no guardaste plantillas propias. Acomodá el carnet y usá “Guardar plantilla actual”.</p>}
            </div>
          </Card>

          {/* Datos generales */}
          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Diseño general</h3>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div><label className={labelCls} htmlFor="carnet-color-1">Color principal</label><div className="flex items-center gap-2"><input id="carnet-color-1" type="color" className="h-11 w-14 rounded-lg border border-slate-700 bg-slate-950" value={design.colorPrimario} onChange={(e) => setDiseno({ colorPrimario: e.target.value })} /><span className="font-mono2 text-xs text-slate-400">{design.colorPrimario}</span></div></div>
              <div><label className={labelCls} htmlFor="carnet-color-2">Color de acento</label><div className="flex items-center gap-2"><input id="carnet-color-2" type="color" className="h-11 w-14 rounded-lg border border-slate-700 bg-slate-950" value={design.colorSecundario} onChange={(e) => setDiseno({ colorSecundario: e.target.value })} /><span className="font-mono2 text-xs text-slate-400">{design.colorSecundario}</span></div></div>
              <div className="sm:col-span-2">
                <p className={labelCls}>Imagen de fondo (para el frente, el reverso o ambos)</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className={`${secondary} cursor-pointer`}><Camera size={14} /> {design.imagenFondo ? "Cambiar imagen" : "Subir imagen"}<input type="file" accept="image/*" aria-label="Subir imagen de fondo del carnet" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (!f) return; try { setDiseno({ imagenFondo: await procesarFondo(f) }); setNotice({ text: "Imagen de fondo actualizada." }); } catch (err) { setNotice({ text: err instanceof Error ? err.message : "No se pudo cargar la imagen.", error: true }); } }} /></label>
                  {design.imagenFondo && <button onClick={() => setDiseno({ imagenFondo: null })} className="rounded-full bg-rose-400/10 px-3.5 py-2.5 text-xs font-bold text-rose-300">Quitar imagen</button>}
                </div>
              </div>
              <div><label className={labelCls} htmlFor="carnet-validez">Validez</label><input id="carnet-validez" className={inp} value={design.validez} onChange={(e) => setDiseno({ validez: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="carnet-pie">Pie del reverso</label><input id="carnet-pie" className={inp} value={design.pieReverso} onChange={(e) => setDiseno({ pieReverso: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className={labelCls} htmlFor="carnet-reglamento">Reglamento del reverso (una línea por punto)</label><textarea id="carnet-reglamento" rows={3} className={inp} value={design.reglamento} onChange={(e) => setDiseno({ reglamento: e.target.value })} /></div>
            </div>
          </Card>
        </div>

        {/* ------------------------- PANEL DERECHO ------------------------- */}
        <div className="space-y-5">
          {/* Propiedades del elemento seleccionado */}
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Move size={17} className="text-lime-400" /> Elemento seleccionado</h3>
            {!seleccionado ? (
              <p className="mt-3 text-sm text-slate-500">Hacé clic sobre un elemento del carnet (o en la lista de capas) para moverlo, cambiarle el tamaño, los colores o el texto.</p>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-slate-950 px-2.5 py-1.5 text-xs font-black uppercase tracking-wide text-lime-300">{ETIQUETA_TIPO[seleccionado.tipo]}</span>
                  <span className="font-mono2 text-[11px] text-slate-500">{seleccionado.x}% · {seleccionado.y}%</span>
                  <div className="ml-auto flex gap-1.5">
                    <button aria-label="Bajar una capa" onClick={() => moverCapa(-1)} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200">− capa</button>
                    <button aria-label="Subir una capa" onClick={() => moverCapa(1)} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200">+ capa</button>
                    <button aria-label="Duplicar elemento" onClick={duplicar} className="rounded-lg bg-slate-800 p-2 text-slate-200"><Copy size={13} /></button>
                    <button aria-label="Eliminar elemento" onClick={eliminar} className="rounded-lg bg-slate-800 p-2 text-rose-400"><Trash2 size={13} /></button>
                  </div>
                </div>

                {(seleccionado.tipo === "texto" || seleccionado.tipo === "etiqueta") && (
                  <>
                    <div>
                      <label className={labelCls} htmlFor="prop-campo">Contenido</label>
                      <select id="prop-campo" className={inp} value={seleccionado.campo || "texto"} onChange={(e) => actualizarSeleccionado({ campo: e.target.value as CampoCarnet })}>
                        {CAMPOS.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}
                      </select>
                    </div>
                    {(seleccionado.campo || "texto") === "texto" && (
                      <div><label className={labelCls} htmlFor="prop-texto">Texto fijo</label><input id="prop-texto" className={inp} value={seleccionado.texto || ""} onChange={(e) => actualizarSeleccionado({ texto: e.target.value })} /></div>
                    )}
                    <div>
                      <label className={labelCls} htmlFor="prop-tamano">Tamaño de letra: {seleccionado.tamano ?? 6}%</label>
                      <input id="prop-tamano" type="range" min={1.5} max={20} step={0.5} value={seleccionado.tamano ?? 6} onChange={(e) => actualizarSeleccionado({ tamano: Number(e.target.value) })} className="w-full accent-lime-400" />
                    </div>
                    <div>
                      <p className={labelCls}>Color del texto</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {PALETA_CARNET.map((c) => <button key={c.valor} title={c.nombre} aria-label={`Color de texto ${c.nombre}`} onClick={() => actualizarSeleccionado({ color: c.valor })} className={`h-7 w-7 rounded-lg border-2 ${seleccionado.color === c.valor ? "border-lime-400" : "border-slate-700"}`} style={{ background: c.valor === "secundario" ? design.colorSecundario : c.valor === "primario" ? design.colorPrimario : c.valor === "tenue" ? "rgba(255,255,255,.55)" : c.valor }} />)}
                        <input type="color" aria-label="Color de texto personalizado" value={seleccionado.color?.startsWith("#") ? seleccionado.color : "#ffffff"} onChange={(e) => actualizarSeleccionado({ color: e.target.value })} className="h-7 w-9 rounded border border-slate-700 bg-slate-950" />
                      </div>
                    </div>
                    {seleccionado.tipo === "etiqueta" && (
                      <div>
                        <p className={labelCls}>Fondo de la etiqueta</p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {PALETA_CARNET.map((c) => <button key={c.valor} title={c.nombre} aria-label={`Fondo de etiqueta ${c.nombre}`} onClick={() => actualizarSeleccionado({ fondo: c.valor })} className={`h-7 w-7 rounded-lg border-2 ${seleccionado.fondo === c.valor ? "border-lime-400" : "border-slate-700"}`} style={{ background: c.valor === "secundario" ? design.colorSecundario : c.valor === "primario" ? design.colorPrimario : c.valor === "tenue" ? "rgba(255,255,255,.55)" : c.valor }} />)}
                          <input type="color" aria-label="Fondo de etiqueta personalizado" value={seleccionado.fondo?.startsWith("#") ? seleccionado.fondo : "#a3e635"} onChange={(e) => actualizarSeleccionado({ fondo: e.target.value })} className="h-7 w-9 rounded border border-slate-700 bg-slate-950" />
                        </div>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <label className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-2 text-[11px] font-bold text-slate-200"><input type="checkbox" checked={seleccionado.negrita !== false} onChange={(e) => actualizarSeleccionado({ negrita: e.target.checked })} className="h-3.5 w-3.5 accent-lime-400" /> Negrita</label>
                      <label className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-2 text-[11px] font-bold text-slate-200"><input type="checkbox" checked={!!seleccionado.cursiva} onChange={(e) => actualizarSeleccionado({ cursiva: e.target.checked })} className="h-3.5 w-3.5 accent-lime-400" /> Cursiva</label>
                      <label className="flex items-center gap-1.5 rounded-lg bg-slate-950 px-2.5 py-2 text-[11px] font-bold text-slate-200"><input type="checkbox" checked={!!seleccionado.mayusculas} onChange={(e) => actualizarSeleccionado({ mayusculas: e.target.checked })} className="h-3.5 w-3.5 accent-lime-400" /> Mayúsculas</label>
                    </div>
                    <div>
                      <p className={labelCls}>Alineación</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["left", "center", "right"] as const).map((a) => <button key={a} onClick={() => actualizarSeleccionado({ alineacion: a })} className={`rounded-lg px-2 py-2 text-[11px] font-bold capitalize ${(seleccionado.alineacion || "left") === a ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{a === "left" ? "Izquierda" : a === "center" ? "Centro" : "Derecha"}</button>)}
                      </div>
                    </div>
                  </>
                )}

                {seleccionado.tipo === "barra" && (
                  <div>
                    <p className={labelCls}>Color de la barra</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PALETA_CARNET.map((c) => <button key={c.valor} title={c.nombre} aria-label={`Color de barra ${c.nombre}`} onClick={() => actualizarSeleccionado({ color: c.valor })} className={`h-7 w-7 rounded-lg border-2 ${seleccionado.color === c.valor ? "border-lime-400" : "border-slate-700"}`} style={{ background: c.valor === "secundario" ? design.colorSecundario : c.valor === "primario" ? design.colorPrimario : c.valor === "tenue" ? "rgba(255,255,255,.55)" : c.valor }} />)}
                      <input type="color" aria-label="Color de barra personalizado" value={seleccionado.color?.startsWith("#") ? seleccionado.color : "#a3e635"} onChange={(e) => actualizarSeleccionado({ color: e.target.value })} className="h-7 w-9 rounded border border-slate-700 bg-slate-950" />
                    </div>
                  </div>
                )}

                {seleccionado.tipo === "foto" && (
                  <div>
                    <p className={labelCls}>Color del marco</p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {PALETA_CARNET.map((c) => <button key={c.valor} title={c.nombre} aria-label={`Color de marco ${c.nombre}`} onClick={() => actualizarSeleccionado({ color: c.valor })} className={`h-7 w-7 rounded-lg border-2 ${seleccionado.color === c.valor ? "border-lime-400" : "border-slate-700"}`} style={{ background: c.valor === "secundario" ? design.colorSecundario : c.valor === "primario" ? design.colorPrimario : c.valor === "tenue" ? "rgba(255,255,255,.55)" : c.valor }} />)}
                      <input type="color" aria-label="Color de marco personalizado" value={seleccionado.color?.startsWith("#") ? seleccionado.color : "#a3e635"} onChange={(e) => actualizarSeleccionado({ color: e.target.value })} className="h-7 w-9 rounded border border-slate-700 bg-slate-950" />
                    </div>
                  </div>
                )}

                {seleccionado.tipo !== "texto" && (
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className={labelCls} htmlFor="prop-ancho">Ancho (%)</label><input id="prop-ancho" type="number" min={3} max={100} step={0.5} className={inp} value={seleccionado.w} onChange={(e) => actualizarSeleccionado({ w: Math.max(3, Math.min(100, Number(e.target.value) || 0)) })} /></div>
                    <div><label className={labelCls} htmlFor="prop-alto">Alto (%)</label><input id="prop-alto" type="number" min={2} max={100} step={0.5} className={inp} value={seleccionado.h} onChange={(e) => actualizarSeleccionado({ h: Math.max(2, Math.min(100, Number(e.target.value) || 0)) })} /></div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <div><label className={labelCls} htmlFor="prop-x">Posición X (%)</label><input id="prop-x" type="number" step={0.5} className={inp} value={seleccionado.x} onChange={(e) => actualizarSeleccionado({ x: Number(e.target.value) || 0 })} /></div>
                  <div><label className={labelCls} htmlFor="prop-y">Posición Y (%)</label><input id="prop-y" type="number" step={0.5} className={inp} value={seleccionado.y} onChange={(e) => actualizarSeleccionado({ y: Number(e.target.value) || 0 })} /></div>
                </div>
                <label className="flex items-center justify-between rounded-xl bg-slate-950 px-3.5 py-2.5 text-[11px] font-bold text-slate-200"><span className="flex items-center gap-2">{seleccionado.visible === false ? <EyeOff size={13} /> : <Eye size={13} />} Visible en el carnet</span><input type="checkbox" checked={seleccionado.visible !== false} onChange={(e) => actualizarSeleccionado({ visible: e.target.checked })} className="h-4 w-4 accent-lime-400" /></label>
              </div>
            )}
          </Card>

          {/* Socios */}
          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Socios ({lista.length})</h3>
            <div className="relative mt-3"><Search className="absolute left-3 top-3 text-slate-500" size={16} /><input aria-label="Buscar socio" className={`${inputCls} pl-9`} placeholder="Nombre, apodo o N° de socio…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {lista.map((j) => (
                <button key={j.id} onClick={() => setSeleccionadoId(j.id)} className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left ${jugador.id === j.id ? "border-lime-400/60 bg-lime-400/10" : "border-slate-800 bg-slate-950/60 hover:border-slate-600"}`}>
                  <Avatar nombre={nombreMostrar(j)} foto={j.foto} size={34} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-xs font-bold text-white">{nombreMostrar(j)}</span><span className="text-[10px] text-slate-500">{j.categoria} · N° {j.numeroSocio || "—"}</span></span>
                  {jugador.id === j.id && <CheckCircle2 size={15} className="shrink-0 text-lime-400" />}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
              <div>
                <label className={labelCls} htmlFor="socio-numero">N° de socio</label>
                <input id="socio-numero" className={`${inputCls} !w-32 font-mono2`} value={normalizarJugador(jugador).numeroSocio || ""} onChange={(e) => setJugador(jugador.id, { numeroSocio: e.target.value.replace(/\D/g, "").slice(0, 6).padStart(4, "0") })} />
              </div>
              <div><label className={labelCls} htmlFor="socio-notas">Texto extra del socio (opcional)</label><input id="socio-notas" className={inp} value={jugador.carnetNotas || ""} onChange={(e) => setJugador(jugador.id, { carnetNotas: e.target.value })} placeholder="Ej.: Comisión directiva / Vitalicio" /></div>
              <div className="flex items-center gap-3 rounded-xl bg-slate-950 p-3">
                <QrImage value={qrTexto(normalizarJugador(jugador))} size={64} />
                <p className="text-[11px] leading-relaxed text-slate-400">QR único del socio. Se imprime en el carnet y sirve para <strong className="text-white">cargar puntos y canjear</strong> en el menú Canjes.</p>
              </div>
              <p className="text-[11px] text-slate-500">Formato CR80 · 85,6 × 54 mm. “Imprimir carnet” imprime frente y reverso a tamaño real; “Frente PNG” y “Reverso PNG” descargan exactamente lo que se ve en el editor.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
