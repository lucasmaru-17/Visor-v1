import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  X, Maximize, MapPin, Trophy, ChevronLeft, ChevronRight, Radio, Pause, Play,
  GitBranch, Layers, Crown, Medal, TrendingUp, TrendingDown, ShieldCheck,
} from "lucide-react";
import type { AppData, Desafio, Jugador, Partido, SetScore, Torneo, VisorSlideTipo } from "../lib/logic";
import { recalcular, tablaOrdenada, fmtFecha, fmtHora } from "../lib/logic";
import { tablaZona } from "../lib/competition";
import { nombreMostrar, normalizarGenero, normalizarPosicion, rankingCategoria } from "../lib/players";
import { claseAnimacionVisor, construirDiapositivasVisor, diapositivaSorteoTV, getVisorConfig, type VisorSlideItem } from "../lib/visor";
import { PeleaPantalla, esTieBreak, type LadoMarcador } from "./PeleaEstilos";
import { extraerNumeroCancha, normalizarUrlTanteador, obtenerUrlTanteador } from "../lib/tanteador";
import { jugadoresDe, ParejaFotos } from "./PlayerBits";
import { Avatar } from "./ui";
import { ShowSorteo } from "./Sorteo";
import { sorteoEnTV } from "../lib/sorteo";

const HERO = "https://images.pexels.com/photos/31012869/pexels-photo-31012869.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";
const HERO2 = "https://images.pexels.com/photos/35248286/pexels-photo-35248286.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940";
const FONDO_POR_DEFECTO: Partial<Record<VisorSlideTipo, { imagen: string; oscurecer: number }>> = {
  portada: { imagen: HERO, oscurecer: 58 },
  parejas: { imagen: HERO2, oscurecer: 78 },
  desafios: { imagen: HERO, oscurecer: 78 },
};

/* ------------------------------------------------------------------ */
/* Fondo configurable por diapositiva                                   */
/* ------------------------------------------------------------------ */
function FondoSlide({ data, tipo }: { data: AppData; tipo: VisorSlideTipo }) {
  const personalizado = getVisorConfig(data).fondos?.[tipo];
  const porDefecto = FONDO_POR_DEFECTO[tipo];
  const imagen = personalizado?.imagen ?? (personalizado?.color ? null : porDefecto?.imagen ?? null);
  const color = personalizado?.color;
  const oscurecer = personalizado?.oscurecer ?? (imagen ? porDefecto?.oscurecer ?? 60 : 0);
  if (!imagen && !color) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0" data-testid={`fondo-${tipo}`}>
      {color && <div className="absolute inset-0" style={{ background: color }} />}
      {imagen && <img src={imagen} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {oscurecer > 0 && <div className="absolute inset-0 bg-slate-950" style={{ opacity: oscurecer / 100 }} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Desplazamiento automático cuando el contenido no entra               */
/* ------------------------------------------------------------------ */
const PAUSA_SCROLL = 1600;
const VELOCIDAD_SCROLL = 42; // px por segundo

function AutoScroll({ children, className = "", onDuracion }: { children: ReactNode; className?: string; onDuracion?: (ms: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.scrollTop = 0;
    let cancelado = false;
    let raf = 0;
    let timer = 0;
    const exceso = () => Math.max(0, el.scrollHeight - el.clientHeight);
    const bajar = () => {
      const total = exceso();
      if (total <= 4 || cancelado) return;
      const duracion = (total / VELOCIDAD_SCROLL) * 1000;
      let t0: number | null = null;
      const paso = (ts: number) => {
        if (cancelado) return;
        if (t0 === null) t0 = ts;
        const p = Math.min(1, (ts - t0) / duracion);
        el.scrollTop = exceso() * p;
        if (p < 1) raf = requestAnimationFrame(paso);
        else timer = window.setTimeout(() => { if (cancelado) return; el.scrollTo({ top: 0, behavior: "smooth" }); timer = window.setTimeout(bajar, PAUSA_SCROLL + 600); }, PAUSA_SCROLL);
      };
      raf = requestAnimationFrame(paso);
    };
    timer = window.setTimeout(() => {
      const total = exceso();
      onDuracion?.(total > 4 ? PAUSA_SCROLL + (total / VELOCIDAD_SCROLL) * 1000 + PAUSA_SCROLL + 400 : 0);
      bajar();
    }, PAUSA_SCROLL);
    return () => {
      cancelado = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div ref={ref} data-autoscroll className={`relative h-full overflow-hidden ${className}`}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tanteador en vivo                                                    */
/* ------------------------------------------------------------------ */
type EstadoTanteadorVivo = { t1?: any; t2?: any; currentSet?: number; matchOver?: boolean } | null;

function useTanteadorEnVivo(url: string, cancha?: string) {
  const [estado, setEstado] = useState<EstadoTanteadorVivo>(null);
  const [conectado, setConectado] = useState<boolean | null>(null);
  useEffect(() => {
    const court = extraerNumeroCancha(cancha);
    const base = normalizarUrlTanteador(url);
    if (!court || !base) { setConectado(false); return; }
    let vivo = true;
    const consultar = async () => {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 1800);
      try {
        const r = await fetch(`${base}/api/state?court=${court}`, { signal: ctrl.signal, cache: "no-store" });
        if (!r.ok) throw new Error(String(r.status));
        const json = await r.json();
        if (vivo) { setEstado(json); setConectado(true); }
      } catch {
        if (vivo) setConectado(false);
      } finally {
        window.clearTimeout(t);
      }
    };
    void consultar();
    const id = window.setInterval(() => void consultar(), 2000);
    return () => { vivo = false; window.clearInterval(id); };
  }, [url, cancha]);
  return { estado, conectado };
}

function marcadorDesdeTanteador(estado: EstadoTanteadorVivo, invertido: boolean): { a: LadoMarcador; b: LadoMarcador; setActual: number } | null {
  if (!estado || (!estado.t1 && !estado.t2)) return null;
  const ladoA = (invertido ? estado.t2 : estado.t1) || {};
  const ladoB = (invertido ? estado.t1 : estado.t2) || {};
  const setsA: number[] = Array.isArray(ladoA.sets) ? ladoA.sets.map((x: any) => Number(x) || 0) : [];
  const setsB: number[] = Array.isArray(ladoB.sets) ? ladoB.sets.map((x: any) => Number(x) || 0) : [];
  const cur = Number(estado.currentSet || 0);
  const terminados = estado.matchOver ? cur + 1 : cur;
  let ganadosA = 0, ganadosB = 0;
  for (let i = 0; i < terminados; i++) {
    if ((setsA[i] || 0) > (setsB[i] || 0)) ganadosA++;
    else if ((setsB[i] || 0) > (setsA[i] || 0)) ganadosB++;
  }
  const pts = (l: any) => { const v = l.points ?? l.puntos ?? l.score ?? l.pts ?? l.point ?? l.game; return v === undefined || v === null ? null : String(v); };
  const largo = Math.max(cur + 1, setsA.length, setsB.length);
  const recortar = (arr: number[]) => Array.from({ length: Math.min(largo, cur + 1) }, (_, i) => arr[i] || 0);
  return {
    a: { sets: recortar(setsA), gamesActual: setsA[cur] || 0, setsGanados: ganadosA, puntos: pts(ladoA) },
    b: { sets: recortar(setsB), gamesActual: setsB[cur] || 0, setsGanados: ganadosB, puntos: pts(ladoB) },
    setActual: cur + 1,
  };
}

function marcadorDesdeSets(sets: SetScore[]): { a: LadoMarcador; b: LadoMarcador; setActual: number } {
  const ultimo = sets[sets.length - 1];
  const previos = sets.slice(0, -1);
  return {
    a: { sets: sets.map((s) => s.games_a), gamesActual: ultimo?.games_a || 0, setsGanados: previos.filter((s) => s.games_a > s.games_b).length, puntos: null },
    b: { sets: sets.map((s) => s.games_b), gamesActual: ultimo?.games_b || 0, setsGanados: previos.filter((s) => s.games_b > s.games_a).length, puntos: null },
    setActual: Math.max(1, sets.length),
  };
}

/** Puntos de tenis/pádel: 1 → 15, 2 → 30, 3 → 40, 4 → AD (ventaja). En tie-break se muestran los números. */
interface DatosPelea {
  titulo: string;
  cancha: string;
  invertido: boolean;
  nombreA: string;
  nombreB: string;
  clavesA: string[];
  clavesB: string[];
  sets: SetScore[];
  jugadores: Jugador[];
}

function datosPelea(data: AppData, item: VisorSlideItem): DatosPelea | null {
  if (item.desafioId) {
    const d: Desafio | undefined = (data.desafios || []).find((x) => x.id === item.desafioId);
    if (!d) return null;
    const jugadores = jugadoresDe(undefined, data.jugadores_catalogo);
    return {
      titulo: `Desafío · ${d.nivel}`,
      cancha: d.cancha,
      invertido: !!d.invertido,
      nombreA: d.parejaA,
      nombreB: d.parejaB,
      clavesA: d.jugadoresA?.length ? d.jugadoresA : d.parejaA.split("/").map((x) => x.trim()),
      clavesB: d.jugadoresB?.length ? d.jugadoresB : d.parejaB.split("/").map((x) => x.trim()),
      sets: d.sets || [],
      jugadores,
    };
  }
  const t = item.torneo;
  const p: Partido | undefined = t?.partidos.find((x) => x.id === item.partidoId);
  if (!t || !p) return null;
  const pa = t.parejas.find((x) => x.id === p.pareja_a);
  const pb = t.parejas.find((x) => x.id === p.pareja_b);
  return {
    titulo: `${t.nombre}${p.ronda ? ` · ${p.ronda}` : ""}`,
    cancha: p.cancha,
    invertido: !!p.invertir_tanteador,
    nombreA: pa?.nombre || p.pareja_a_label || p.pareja_a,
    nombreB: pb?.nombre || p.pareja_b_label || p.pareja_b,
    clavesA: pa ? [pa.jugador1, pa.jugador2] : [],
    clavesB: pb ? [pb.jugador1, pb.jugador2] : [],
    sets: p.sets || [],
    jugadores: jugadoresDe(t, data.jugadores_catalogo),
  };
}

const BRASAS = Array.from({ length: 22 }, (_, i) => ({ left: (i * 47) % 100, size: 3 + ((i * 7) % 6), dur: 5 + ((i * 13) % 7), delay: (i * 0.37) % 5 }));

/** Paleta y efectos de cada estilo de la pantalla de pelea (10 opciones configurables). */
const PELEA_PALETA: Record<string, { a: string; b: string }> = {
  clasica: { a: "#facc15", b: "#38bdf8" },
  fuego: { a: "#fb923c", b: "#f43f5e" },
  hielo: { a: "#7dd3fc", b: "#bae6fd" },
  neon: { a: "#f0abfc", b: "#22d3ee" },
  rayos: { a: "#fde047", b: "#a3e635" },
  cosmos: { a: "#c4b5fd", b: "#38bdf8" },
  retro: { a: "#f472b6", b: "#22d3ee" },
  glitch: { a: "#22d3ee", b: "#f43f5e" },
  oro: { a: "#fcd34d", b: "#f59e0b" },
  torneo: { a: "#a3e635", b: "#fbbf24" },
};

function FondoPelea({ variante, data }: { variante: string; data: AppData }) {
  const v = PELEA_PALETA[variante] ? variante : "clasica";
  const nieve = Array.from({ length: 26 }, (_, i) => ({ left: (i * 37 + 5) % 100, size: 3 + ((i * 5) % 6), dur: 6 + ((i * 11) % 9), delay: (i * 0.55) % 8 }));
  const estrellas = Array.from({ length: 40 }, (_, i) => ({ left: (i * 29 + 3) % 100, top: (i * 17 + 4) % 82, size: 2 + ((i * 3) % 4), delay: (i * 0.21) % 3 }));
  const confeti = Array.from({ length: 30 }, (_, i) => ({ left: (i * 41 + 2) % 100, dur: 4 + ((i * 9) % 6), delay: (i * 0.33) % 5, color: ["#a3e635", "#fbbf24", "#38bdf8", "#f472b6"][i % 4], size: 5 + (i % 4) }));

  const base = (() => {
    switch (v) {
      case "fuego":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(249,115,22,.78), transparent 62%), radial-gradient(ellipse at 50% -10%, rgba(220,38,38,.5), transparent 55%), #150608" }} />;
      case "hielo":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(56,189,248,.55), transparent 62%), radial-gradient(ellipse at 20% -10%, rgba(191,219,254,.35), transparent 55%), #04121f" }} />;
      case "neon":
        return (
          <>
            <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(217,70,239,.5), transparent 60%), radial-gradient(ellipse at 80% -10%, rgba(34,211,238,.35), transparent 55%), #0a0618" }} />
            <div className="absolute inset-0 opacity-40" style={{ backgroundImage: "linear-gradient(rgba(240,171,252,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.35) 1px, transparent 1px)", backgroundSize: "64px 64px", animation: "peleaGrid 3s linear infinite" }} />
          </>
        );
      case "rayos":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(163,230,53,.35), transparent 60%), radial-gradient(ellipse at 50% -10%, rgba(253,224,71,.35), transparent 55%), #0a0f1c" }} />;
      case "cosmos":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(139,92,246,.55), transparent 62%), radial-gradient(ellipse at 20% 0%, rgba(56,189,248,.3), transparent 55%), #05030f" }} />;
      case "retro":
        return <div className="absolute inset-0" style={{ background: "linear-gradient(to bottom, #1b0b34 0%, #3b1d5e 42%, #7c2d6b 58%, #12061f 59%, #06030f 100%)" }} />;
      case "glitch":
        return (
          <>
            <div className="absolute inset-0 bg-black" />
            <div className="absolute inset-0 opacity-70" style={{ background: "repeating-linear-gradient(0deg, rgba(34,211,238,.22) 0px, rgba(34,211,238,.22) 2px, transparent 2px, transparent 9px, rgba(244,63,94,.22) 9px, rgba(244,63,94,.22) 11px, transparent 11px, transparent 18px)", animation: "peleaGlitch .9s steps(3) infinite" }} />
          </>
        );
      case "oro":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(245,158,11,.65), transparent 62%), radial-gradient(ellipse at 50% -10%, rgba(252,211,77,.35), transparent 55%), #140f04" }} />;
      case "torneo":
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(132,204,22,.45), transparent 62%), radial-gradient(ellipse at 50% -10%, rgba(56,189,248,.3), transparent 55%), #04120c" }} />;
      default:
        return <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(220,38,38,.55), transparent 60%), radial-gradient(ellipse at 50% -20%, rgba(249,115,22,.25), transparent 55%), #050505" }} />;
    }
  })();

  const frente = (() => {
    switch (v) {
      case "fuego":
        return (
          <>
            <div className="mk-glow absolute inset-x-0 bottom-0 h-2/5" style={{ background: "linear-gradient(to top, rgba(234,88,12,.7), transparent)" }} />
            {BRASAS.map((b, i) => (
              <span key={`f${i}`} className="mk-ember absolute bottom-0 rounded-full" style={{ left: `${b.left}%`, width: b.size + 3, height: b.size + 3, background: i % 3 ? "#fb923c" : "#fde047", animationDuration: `${b.dur * 0.55}s`, animationDelay: `${b.delay}s`, boxShadow: "0 0 14px #f97316" }} />
            ))}
          </>
        );
      case "hielo":
        return (
          <>
            <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 140px rgba(125,211,252,.35)" }} />
            {nieve.map((n, i) => (
              <span key={`n${i}`} className="pointer-events-none absolute top-0 rounded-full bg-white/80" style={{ left: `${n.left}%`, width: n.size, height: n.size, filter: "blur(.4px)", animation: `peleaSnow ${n.dur}s linear ${n.delay}s infinite` }} />
            ))}
          </>
        );
      case "neon":
        return (
          <>
            <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(circle at 50% 50%, rgba(240,171,252,.28), transparent 60%)", animation: "peleaPulseGlow 2.4s ease-in-out infinite" }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24" style={{ background: "linear-gradient(to top, rgba(34,211,238,.45), transparent)" }} />
          </>
        );
      case "rayos":
        return (
          <>
            <div className="pointer-events-none absolute inset-0 bg-white/80" style={{ animation: "peleaLightning 4.2s linear infinite" }} />
            <div className="pointer-events-none absolute inset-0 bg-yellow-100/70" style={{ animation: "peleaLightning 6.5s linear 1.4s infinite" }} />
            <div className="mk-glow absolute inset-x-0 bottom-0 h-1/3" style={{ background: "linear-gradient(to top, rgba(163,230,53,.45), transparent)" }} />
          </>
        );
      case "cosmos":
        return (
          <>
            {estrellas.map((e, i) => (
              <span key={`e${i}`} className="pointer-events-none absolute rounded-full bg-white" style={{ left: `${e.left}%`, top: `${e.top}%`, width: e.size, height: e.size, boxShadow: "0 0 8px rgba(196,181,253,.9)", animation: `peleaStar ${1.6 + (i % 5) * 0.5}s ease-in-out ${e.delay}s infinite` }} />
            ))}
            <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 120%, rgba(139,92,246,.45), transparent 62%)" }} />
          </>
        );
      case "retro":
        return (
          <>
            <div className="pointer-events-none absolute left-1/2 top-[26%] h-[26vh] w-[26vh] -translate-x-1/2 rounded-full" style={{ background: "linear-gradient(to bottom, #fde047, #fb923c 45%, #f472b6)", boxShadow: "0 0 80px rgba(244,114,182,.65)", animation: "peleaSun 6s ease-in-out infinite" }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[42%]" style={{ backgroundImage: "linear-gradient(rgba(34,211,238,.5) 2px, transparent 2px), linear-gradient(90deg, rgba(34,211,238,.45) 2px, transparent 2px)", backgroundSize: "70px 46px", transform: "perspective(320px) rotateX(62deg)", transformOrigin: "bottom", opacity: .65 }} />
          </>
        );
      case "glitch":
        return (
          <>
            <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(105deg, rgba(34,211,238,.22), transparent 45%, rgba(244,63,94,.22))", mixBlendMode: "screen", animation: "peleaGlitch .7s steps(2) infinite" }} />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20" style={{ background: "linear-gradient(to top, rgba(34,211,238,.35), transparent)" }} />
          </>
        );
      case "oro":
        return (
          <>
            <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(75deg, transparent 30%, rgba(252,211,77,.32) 50%, transparent 70%)", backgroundSize: "200% 100%", animation: "peleaShimmer 3.4s linear infinite" }} />
            <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 110px rgba(252,211,77,.35)" }} />
          </>
        );
      case "torneo":
        return (
          <>
            {[-38, -14, 14, 38].map((rot, i) => (
              <div key={`b${i}`} className="pointer-events-none absolute -top-1/3 left-1/2 h-[150%] w-[16vw] origin-top" style={{ background: "linear-gradient(to bottom, rgba(190,242,100,.5), transparent 75%)", transform: "rotate(-38deg)", ["--rot" as string]: `${rot}deg`, animation: `peleaBeam ${3 + i * 0.7}s ease-in-out infinite`, marginLeft: `${(i - 1.5) * 9}vw` }} />
            ))}
            {confeti.map((c, i) => (
              <span key={`c${i}`} className="pointer-events-none absolute top-0" style={{ left: `${c.left}%`, width: c.size, height: c.size * 1.6, background: c.color, borderRadius: 2, animation: `peleaConfetti ${c.dur}s linear ${c.delay}s infinite` }} />
            ))}
          </>
        );
      default:
        return (
          <>
            <div className="mk-glow absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-red-900/60 to-transparent" />
            {BRASAS.map((b, i) => (
              <span key={i} className="mk-ember absolute bottom-0 rounded-full bg-orange-400" style={{ left: `${b.left}%`, width: b.size, height: b.size, animationDuration: `${b.dur}s`, animationDelay: `${b.delay}s`, boxShadow: "0 0 8px #f97316" }} />
            ))}
            <div className="mk-flash pointer-events-none absolute inset-0 bg-white" />
          </>
        );
    }
  })();

  return (
    <>
      {base}
      <FondoSlide data={data} tipo="envivo" />
      {frente}
    </>
  );
}

function PeleaSlide({ data, item, secundario }: { data: AppData; item: VisorSlideItem; secundario: string }) {
  const pelea = datosPelea(data, item);
  const url = obtenerUrlTanteador(data, item.torneo);
  const { estado, conectado } = useTanteadorEnVivo(url, pelea?.cancha);
  if (!pelea) return <div className="flex h-full items-center justify-center text-slate-400">El partido ya no está en juego.</div>;
  const vivo = marcadorDesdeTanteador(estado, pelea.invertido);
  const marcador = vivo || marcadorDesdeSets(pelea.sets);
  const tiebreak = esTieBreak(estado);
  const variante = getVisorConfig(data).animacionPelea || "clasica";
  const paleta = PELEA_PALETA[variante] || PELEA_PALETA.clasica;
  const totalA = marcador.a.sets.reduce((n, g) => n + g, 0);
  const totalB = marcador.b.sets.reduce((n, g) => n + g, 0);
  const pctA = totalA + totalB ? Math.round((totalA / (totalA + totalB)) * 100) : 50;
  return (
    <PeleaPantalla
      variante={variante}
      colorA={paleta.a}
      colorB={paleta.b}
      pelea={pelea}
      marcador={marcador}
      tiebreak={tiebreak}
      vivo={!!vivo}
      conectado={conectado}
      pctA={pctA}
      pctB={100 - pctA}
      court={extraerNumeroCancha(pelea.cancha)}
      fondo={<FondoPelea variante={variante} data={data} />}
      secundario={secundario}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Cartelera: promos, avisos y sponsors (logo o video)                  */
/* ------------------------------------------------------------------ */
function CarteleraSlides({ data }: { data: AppData }) {
  const hoy = new Date().toISOString().slice(0, 10);
  const carteles = (getVisorConfig(data).cartelera || []).filter((c) => c.activo && (!c.desde || c.desde <= hoy) && (!c.hasta || c.hasta >= hoy));
  if (!carteles.length) {
    return <p className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center text-slate-300">No hay promos ni avisos cargados. Agregalos en Configuración → Visor TV → Cartelera del Visor TV.</p>;
  }
  return (
    <div className={`grid gap-5 ${carteles.length === 1 ? "" : "md:grid-cols-2"}`}>
      {carteles.map((c) => (
        <article key={c.id} className="overflow-hidden rounded-3xl border border-slate-700 bg-slate-950/90">
          <div className="relative aspect-video w-full bg-slate-900">
            {c.video ? (
              <video src={c.video} className="h-full w-full object-cover" autoPlay muted loop playsInline />
            ) : c.imagen ? (
              <img src={c.imagen} alt={c.titulo || "Cartel"} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center px-6 text-center font-display text-4xl font-black text-white/85">{c.titulo || (c.tipo === "sponsor" ? "Sponsor oficial" : "Aviso del club")}</div>
            )}
            <span className="absolute left-4 top-4 rounded-full bg-black/70 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-white">{c.tipo === "sponsor" ? "Sponsor" : c.tipo === "promo" ? "Promo" : "Aviso"}</span>
          </div>
          <div className="p-5">
            {c.titulo && <p className="font-display text-2xl font-black leading-tight text-white">{c.titulo}</p>}
            {c.texto && <p className="mt-2 text-base text-slate-300">{c.texto}</p>}
          </div>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Videos del club: clips y grabaciones de la cancha a pantalla completa */
/* ------------------------------------------------------------------ */
function VideosSlides({ data }: { data: AppData }) {
  const videos = (getVisorConfig(data).videos || []).filter((v) => v.activo && v.video);
  if (!videos.length) {
    return <p className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-8 text-center text-slate-300">No hay videos cargados. Agregalos en Configuración → Visor TV → Videos del club.</p>;
  }
  return (
    <div className={`grid gap-5 ${videos.length === 1 ? "" : "md:grid-cols-2"}`}>
      {videos.map((v) => (
        <article key={v.id} className="overflow-hidden rounded-3xl border border-slate-700 bg-slate-950/90">
          <div className="relative aspect-video w-full bg-black">
            <video src={v.video} className="h-full w-full object-contain" autoPlay muted loop playsInline controls />
          </div>
          <div className="p-5">
            <p className="font-display text-2xl font-black leading-tight text-white">🎬 {v.titulo}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sorteo en la TV: pantalla de espera y animación de cada tirada         */
/* ------------------------------------------------------------------ */
function SorteoTV({ data }: { data: AppData }) {
  const sorteo = sorteoEnTV(data);
  if (!sorteo) return null;
  const enVivo = data.sorteo_en_vivo?.sorteoId === sorteo.id ? data.sorteo_en_vivo : null;
  const ultimo = sorteo.ganadores[sorteo.ganadores.length - 1];
  const muestra = sorteo.participantes.slice(0, 30);

  return (
    <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center text-center">
      <p className="text-sm font-black uppercase tracking-[0.3em] text-lime-400">🎡 Sorteo del club</p>
      <h1 className="mt-3 break-words font-display text-4xl font-black leading-tight sm:text-6xl">{enVivo?.nombre || sorteo.nombre}</h1>

      {enVivo ? (
        <div className="mt-8 w-full">
          <ShowSorteo participantes={enVivo.participantes} ganador={enVivo.ganador} animacion={enVivo.animacion} soloVista />
        </div>
      ) : (
        <>
          <p className="mt-3 text-xl text-slate-300">{sorteo.participantes.length} participante{sorteo.participantes.length === 1 ? "" : "s"}</p>
          {ultimo ? (
            <div className="mt-8 w-full max-w-2xl rounded-3xl bg-lime-400 p-6 sm:p-8">
              <p className="text-sm font-black uppercase tracking-widest text-slate-700">🏆 Último ganador</p>
              <p className="mt-2 break-words font-display text-5xl font-black text-slate-950 sm:text-6xl">{ultimo.nombre}</p>
            </div>
          ) : (
            <p className="mt-8 animate-pulse-dot rounded-full bg-amber-400 px-6 py-3 font-display text-2xl font-black text-slate-950">¡Ya arranca!</p>
          )}
          {muestra.length > 0 && (
            <div className="mt-8 flex flex-wrap justify-center gap-2">
              {muestra.map((p) => <span key={p} className="rounded-full bg-slate-800/90 px-4 py-2 text-base font-bold text-slate-200">{p}</span>)}
              {sorteo.participantes.length > muestra.length && <span className="rounded-full bg-slate-900 px-4 py-2 text-base font-bold text-slate-400">+{sorteo.participantes.length - muestra.length} más</span>}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Visor principal                                                      */
/* ------------------------------------------------------------------ */
export default function Visor({
  data,
  torneo,
  onClose,
  standalone = false,
}: {
  data: AppData;
  torneo?: Torneo;
  onClose: () => void;
  standalone?: boolean;
}) {
  const [slide, setSlide] = useState(0);
  const [pausado, setPausado] = useState(false);
  const [now, setNow] = useState(new Date());
  const [extraMs, setExtraMs] = useState(0);
  const inicioRef = useRef(Date.now());

  const cfg = useMemo(() => getVisorConfig(data), [data]);
  // Con un sorteo en «Mostrar en TV» se corta la rotación y queda solo el sorteo hasta que lo quiten.
  const slides = useMemo(() => {
    const sorteo = diapositivaSorteoTV(data);
    return sorteo ? [sorteo] : construirDiapositivasVisor(data);
  }, [data]);
  const safeIndex = slides.length ? slide % slides.length : 0;
  const item = slides[safeIndex];
  const torneoActual = item?.torneo || torneo || data.torneos.find((t) => t.activo) || data.torneos[0];

  const segundos = Math.max(3, cfg.segundos || 6);
  const auto = cfg.rotacionAutomatica && !pausado && slides.length > 1;
  const duracionMs = Math.max(segundos * 1000, extraMs);

  const jugadores = useMemo(() => jugadoresDe(torneoActual, data.jugadores_catalogo), [torneoActual, data.jugadores_catalogo]);
  const parejas = useMemo(() => (torneoActual ? recalcular(torneoActual) : []), [torneoActual]);
  const tabla = useMemo(() => tablaOrdenada(parejas), [parejas]);
  const nombre = (id: string | null) => (id ? parejas.find((p) => p.id === id)?.nombre || id : "BYE / A definir");
  const fotosVisibles = cfg.mostrarFotos ? jugadores : jugadores.map((j) => ({ ...j, foto: null }));

  const finalizados = useMemo(() => (torneoActual ? [...torneoActual.partidos].filter((p) => p.estado === "finalizado").sort((a, b) => (b.horario || "").localeCompare(a.horario || "")) : []), [torneoActual]);
  const proximos = useMemo(() => (torneoActual ? [...torneoActual.partidos].filter((p) => p.estado !== "finalizado").sort((a, b) => (a.horario || "9999").localeCompare(b.horario || "9999")) : []), [torneoActual]);
  const enJuego = useMemo(() => (torneoActual ? torneoActual.partidos.filter((p) => p.estado === "en_juego") : []), [torneoActual]);
  const desafiosTV = useMemo(() => (data.desafios || []).filter((d) => d.mostrarTV && (d.estado === "programado" || d.estado === "en_juego")).sort((a, b) => `${a.fecha}T${a.hora}`.localeCompare(`${b.fecha}T${b.hora}`)), [data.desafios]);
  const rankingRows = useMemo(() => (item?.tipo === "ranking" && item.categoriaRanking ? rankingCategoria(data, item.categoriaRanking, item.generoRanking) : []), [data, item]);

  const irA = useCallback((i: number) => setSlide(((i % slides.length) + slides.length) % slides.length), [slides.length]);

  useEffect(() => { if (slide >= slides.length && slides.length > 0) setSlide(0); }, [slide, slides.length]);
  useEffect(() => { inicioRef.current = Date.now(); setExtraMs(0); }, [safeIndex, item?.key]);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t); }, []);

  // Avance automático: respeta el tiempo extra que necesita una diapositiva para desplazarse hasta el final.
  useEffect(() => {
    if (!auto) return;
    const restante = Math.max(400, duracionMs - (Date.now() - inicioRef.current));
    const t = window.setTimeout(() => setSlide((s) => (s + 1) % slides.length), restante);
    return () => window.clearTimeout(t);
  }, [auto, duracionMs, safeIndex, slides.length]);

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") irA(safeIndex + 1);
      if (e.key === "ArrowLeft") irA(safeIndex - 1);
      if (e.key === " ") { e.preventDefault(); setPausado((p) => !p); }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose, irA, safeIndex]);

  const primario = torneoActual?.configuracion.colores.primario || "#1e3a8a";
  const secundario = torneoActual?.configuracion.colores.secundario || "#a3e635";
  const tituloMarca = data.club.titulo || "VISOR";
  const subtituloMarca = data.club.subtitulo || "Torneos de Pádel";
  const sponsors = torneoActual?.configuracion.sponsors?.length ? torneoActual.configuracion.sponsors : [data.club.nombre, data.club.ciudad];
  const actual = item?.tipo || "portada";
  const onDuracion = (ms: number) => setExtraMs(ms);
  const etiqueta = (texto: string) => <span className="rounded-full bg-slate-800/90 px-3 py-1 text-sm font-bold text-slate-200">{texto}</span>;

  const envolver = (tipo: VisorSlideTipo, contenido: ReactNode, clase = "px-4 py-6 sm:px-10") => (
    <div key={item.key} className="animate-fade-slide relative h-full">
      <FondoSlide data={data} tipo={tipo} />
      <AutoScroll key={item.key} className={clase} onDuracion={onDuracion}>{contenido}</AutoScroll>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-slate-950 text-white">
      <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-8" style={{ background: primario }}>
        <div className="flex min-w-0 items-center gap-3">
          {data.club.logo ? (
            <img src={data.club.logo} alt={`Logo de ${tituloMarca}`} className="h-11 w-11 shrink-0 rounded-xl bg-white/95 object-contain p-1" />
          ) : (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white font-display text-lg font-black" style={{ color: primario }}>{(tituloMarca.trim()[0] || "V").toUpperCase()}</div>
          )}
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-black leading-none">{tituloMarca} <span className="hidden text-sm font-bold opacity-80 sm:inline">· {data.club.nombre}</span></p>
            <p className="mt-0.5 truncate text-xs opacity-85">{item?.torneo ? item.torneo.nombre : subtituloMarca} · {data.club.ciudad}{item?.totalTorneos && item.totalTorneos > 1 ? ` · Torneo ${item.torneoIndice}/${item.totalTorneos}` : ""}</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <span className="hidden items-center gap-2 rounded-full bg-black/30 px-3 py-1.5 text-xs font-bold sm:inline-flex"><Radio size={14} className="animate-pulse-dot" /> EN VIVO · Sync</span>
          {cfg.mostrarReloj && <span className="font-mono2 text-sm font-bold">{now.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
          <button aria-label="Pantalla completa" onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})} className="rounded-full bg-black/30 p-2.5 hover:bg-black/50"><Maximize size={18} /></button>
          <button aria-label={standalone ? "Cerrar Visor" : "Volver al Gestor"} onClick={onClose} className="rounded-full bg-black/30 p-2.5 hover:bg-black/50"><X size={18} /></button>
        </div>
      </header>

      <main className="relative flex-1 overflow-hidden">
        <div key={`${safeIndex}-${item?.key || "slide"}`} className={`h-full ${claseAnimacionVisor(cfg.animacion)}`}>
        {actual === "envivo" && item && <PeleaSlide key={item.key} data={data} item={item} secundario={secundario} />}

        {actual === "portada" && torneoActual && envolver("portada", (
          <div className="flex min-h-full flex-col items-center justify-center px-2 text-center">
            <span className="rounded-full px-4 py-1.5 text-xs font-black tracking-widest" style={{ background: secundario, color: "#0b1220" }}>{item.totalTorneos && item.totalTorneos > 1 ? `TORNEO ${item.torneoIndice} DE ${item.totalTorneos}` : "TORNEO EN CURSO"}</span>
            <h1 className="mt-5 max-w-4xl font-display text-5xl font-black leading-[0.95] sm:text-7xl">{torneoActual.nombre}</h1>
            <p className="mt-4 text-lg text-slate-200">{parejas.length} parejas · {torneoActual.partidos.length} partidos · {finalizados.length} finalizados</p>
            {enJuego.length > 0 && (
              <div className="mt-6 rounded-2xl border border-amber-400/50 bg-amber-400/15 px-5 py-3">
                <p className="text-xs font-black tracking-widest text-amber-300">● EN JUEGO AHORA</p>
                {enJuego.map((p) => <p key={p.id} className="mt-1 font-bold">{nombre(p.pareja_a)} vs {nombre(p.pareja_b)} — {p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") || "En cancha"}</p>)}
              </div>
            )}
            {tabla[0] && <p className="mt-6 text-sm text-slate-300">Líder: <strong className="text-white">{tabla[0].nombre}</strong> · {tabla[0].puntos} pts</p>}
          </div>
        ), "px-6 py-6")}

        {actual === "tabla" && torneoActual && envolver("tabla", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black"><Trophy style={{ color: secundario }} /> Tabla de posiciones {etiqueta(torneoActual.nombre)}</h2>
            <div className="overflow-hidden rounded-2xl border border-slate-800">
              {tabla.map((p, i) => (
                <div key={p.id} className={`flex items-center gap-4 px-4 py-3.5 ${i === 0 ? "bg-lime-400 text-slate-950" : i % 2 ? "bg-slate-900/95" : "bg-slate-950/95"}`}>
                  <span className="w-8 font-display text-xl font-black">{i + 1}</span>
                  <ParejaFotos jugadores={fotosVisibles} pareja={p} size={46} />
                  <span className="flex-1 text-lg font-bold">{p.nombre}</span>
                  <span className="hidden text-sm opacity-70 sm:block">PJ {p.pj} · {p.pg}G {p.pp}P</span>
                  <span className="hidden text-sm opacity-70 md:block">Sets {p.sets_favor}-{p.sets_contra}</span>
                  <span className="font-display text-2xl font-black">{p.puntos} <span className="text-xs">pts</span></span>
                </div>
              ))}
              {tabla.length === 0 && <p className="p-8 text-center text-slate-400">Sin datos todavía.</p>}
            </div>
          </>
        ))}

        {actual === "resultados" && torneoActual && envolver("resultados", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black">Últimos resultados {etiqueta(torneoActual.nombre)}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {finalizados.map((p) => {
                const pa = parejas.find((x) => x.id === p.pareja_a);
                const pb = parejas.find((x) => x.id === p.pareja_b);
                return (
                  <div key={p.id} className="rounded-2xl border border-slate-800 bg-slate-900/95 p-4">
                    <div className="flex items-center justify-between text-xs text-slate-400"><span>{fmtFecha(p.horario)}</span><span>{p.cancha}</span></div>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className={`flex items-center gap-2 font-bold ${p.ganador === p.pareja_a ? "text-lime-400" : ""}`}>{pa && <ParejaFotos jugadores={fotosVisibles} pareja={pa} size={30} />}{nombre(p.pareja_a)}</span>
                      <span className="rounded-xl bg-slate-950 px-4 py-2 font-mono2 text-lg font-bold">{p.sets.map((s) => `${s.games_a}-${s.games_b}`).join("  ")}</span>
                      <span className={`flex items-center gap-2 text-right font-bold ${p.ganador === p.pareja_b ? "text-lime-400" : ""}`}>{nombre(p.pareja_b)}{pb && <ParejaFotos jugadores={fotosVisibles} pareja={pb} size={30} />}</span>
                    </div>
                  </div>
                );
              })}
              {finalizados.length === 0 && <p className="text-slate-400">Todavía no hay resultados finalizados.</p>}
            </div>
          </>
        ))}

        {actual === "proximos" && torneoActual && envolver("proximos", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black">Próximos partidos {etiqueta(torneoActual.nombre)}</h2>
            <div className="space-y-3">
              {proximos.map((p) => (
                <div key={p.id} className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-800 bg-slate-900/95 p-4">
                  <div className="min-w-[130px]"><p className="font-mono2 text-lg font-bold" style={{ color: secundario }}>{fmtHora(p.horario)}</p><p className="text-xs text-slate-400">{fmtFecha(p.horario)}</p></div>
                  <p className="flex-1 font-bold">{nombre(p.pareja_a)} <span style={{ color: secundario }}>vs</span> {nombre(p.pareja_b)}</p>
                  <span className="inline-flex items-center gap-1 text-sm text-slate-400"><MapPin size={14} /> {p.cancha || "—"}</span>
                  {p.estado === "en_juego" && <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-slate-950">EN JUEGO</span>}
                </div>
              ))}
              {proximos.length === 0 && <p className="text-slate-400">No hay partidos pendientes.</p>}
            </div>
          </>
        ))}

        {actual === "parejas" && torneoActual && envolver("parejas", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black">Las parejas del torneo {etiqueta(torneoActual.nombre)}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {tabla.map((p, i) => (
                <div key={p.id} className="rounded-2xl border border-slate-700 bg-slate-950/90 p-5">
                  <div className="flex items-center gap-3"><ParejaFotos jugadores={fotosVisibles} pareja={p} size={54} overlap={false} /><div className="min-w-0"><p className="truncate font-display text-lg font-black">{p.nombre}</p><p className="text-xs text-slate-400">{p.puntos} pts · {p.pg}G {p.pp}P {p.racha ? `· 🔥 ${p.racha}` : ""}</p></div><span className="ml-auto font-display text-2xl font-black" style={{ color: secundario }}>#{i + 1}</span></div>
                </div>
              ))}
            </div>
          </>
        ))}

        {actual === "zonas" && torneoActual && envolver("zonas", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black"><Layers style={{ color: secundario }} /> Tablas por zona {etiqueta(torneoActual.nombre)}</h2>
            <div className="grid gap-5 md:grid-cols-2">
              {torneoActual.zonas.map((z) => (
                <div key={z.id} className="rounded-2xl border border-slate-800 bg-slate-900/95 p-5">
                  <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-xl font-black text-white">Zona {z.nombre}</h3><span className="rounded-full bg-lime-400/15 px-3 py-1 text-xs font-bold text-lime-300">Clasifican {z.clasifican || 1}</span></div>
                  <div className="space-y-2">
                    {tablaZona(torneoActual, z).map((p, i) => (
                      <div key={p.id} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 ${i < (z.clasifican || 1) ? "border border-lime-400/30 bg-lime-400/10" : "bg-slate-950"}`}>
                        <span className="w-6 font-display font-black text-slate-400">{i + 1}</span>
                        <ParejaFotos jugadores={fotosVisibles} pareja={p} size={30} />
                        <span className="flex-1 font-bold text-white">{p.nombre}</span>
                        <span className="text-xs text-slate-400">{p.pg}G {p.pp}P</span>
                        <span className="font-display text-lg font-black text-lime-400">{p.puntos} pts</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        ))}

        {actual === "bracket" && torneoActual?.bracket && envolver("bracket", (
          <>
            <h2 className="mb-5 flex flex-wrap items-center gap-3 font-display text-3xl font-black"><GitBranch style={{ color: secundario }} /> Cuadro eliminatorio {etiqueta(torneoActual.nombre)}</h2>
            <div className="flex min-w-[780px] gap-6">
              {[...new Set(torneoActual.bracket.cruces.map((c) => c.ronda))].sort((a, b) => a - b).map((r) => (
                <div key={r} className="flex-1">
                  <p className="mb-3 text-center font-display text-sm font-black uppercase tracking-widest" style={{ color: secundario }}>{torneoActual.bracket!.cruces.find((c) => c.ronda === r)?.ronda_nombre}</p>
                  <div className="flex flex-col justify-around gap-4" style={{ minHeight: 340 }}>
                    {torneoActual.bracket!.cruces.filter((c) => c.ronda === r).map((c) => {
                      const partido = torneoActual.partidos.find((p) => p.id === c.partido_id || p.cruce_id === c.id);
                      return (
                        <div key={c.id} className="rounded-2xl border border-slate-800 bg-slate-900/95 p-3">
                          <div className={`rounded-xl px-3 py-2 ${c.ganador && c.ganador === c.pareja_a ? "bg-lime-400/20 text-lime-300" : "bg-slate-950"}`}><p className="text-sm font-bold">{nombre(c.pareja_a)}</p></div>
                          <div className="my-1 text-center font-mono2 text-xs font-bold text-slate-400">{partido?.sets.length ? partido.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "VS"}</div>
                          <div className={`rounded-xl px-3 py-2 ${c.ganador && c.ganador === c.pareja_b ? "bg-lime-400/20 text-lime-300" : "bg-slate-950"}`}><p className="text-sm font-bold">{nombre(c.pareja_b)}</p></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </>
        ))}

        {actual === "desafios" && envolver("desafios", (
          <>
            <h2 className="mb-5 font-display text-3xl font-black">Desafíos en el club</h2>
            <div className="grid gap-4 md:grid-cols-2">
              {desafiosTV.map((d) => (
                <div key={d.id} className="rounded-3xl border border-slate-700 bg-slate-950/90 p-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span>{fmtFecha(`${d.fecha}T${d.hora}`)}</span><span>{d.cancha}</span>
                    <span className="rounded-full px-3 py-1 font-black text-slate-950" style={{ background: secundario }}>{d.nivel}</span>
                    {d.estado === "en_juego" ? <span className="rounded-full bg-amber-400 px-3 py-1 font-black text-slate-950">EN VIVO</span> : <span className="rounded-full bg-sky-400 px-3 py-1 font-black text-slate-950">PRÓXIMO</span>}
                  </div>
                  <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <p className="font-display text-xl font-black">{d.parejaA}</p>
                    <span className="rounded-xl bg-slate-900 px-4 py-2 font-mono2 font-bold text-lime-400">{d.sets.length ? d.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "VS"}</span>
                    <p className="text-right font-display text-xl font-black">{d.parejaB}</p>
                  </div>
                  <p className="mt-3 text-sm text-slate-400">{d.estado === "en_juego" ? "Desafío en vivo" : "Próximo desafío"} · {d.hora}</p>
                </div>
              ))}
            </div>
            {desafiosTV.length === 0 && <p className="text-slate-400">No hay desafíos marcados para TV.</p>}
          </>
        ))}

        {actual === "ranking" && item?.categoriaRanking && envolver("ranking", (
          <>
            <h2 className="mb-5 flex items-center gap-3 font-display text-3xl font-black"><Medal style={{ color: secundario }} /> Ranking · {item.generoRanking === "Caballero" ? "Caballeros" : item.generoRanking === "Dama" ? "Damas" : "Categoría"} · {item.categoriaRanking}</h2>
            <div className="overflow-hidden rounded-2xl border border-slate-800">
              {rankingRows.map((r) => (
                <div key={r.jugador.id} className={`flex items-center gap-4 px-4 py-3 ${r.posicion === 1 ? "bg-lime-400 text-slate-950" : r.posicion % 2 ? "bg-slate-950/95" : "bg-slate-900/95"}`}>
                  <span className="w-8 font-display text-xl font-black">{r.posicion}</span>
                  <Avatar nombre={nombreMostrar(r.jugador)} foto={cfg.mostrarFotos ? r.jugador.foto : null} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{nombreMostrar(r.jugador)} {r.posicion === 1 && <Crown size={15} className="inline" />}</p>
                    <p className="text-xs opacity-70">{normalizarGenero(r.jugador.genero)} · {normalizarPosicion(r.jugador.posicion)} · {r.pg}G/{r.pp}P ({r.rendimiento}%)</p>
                  </div>
                  <span className="hidden items-center gap-1 rounded-full bg-black/20 px-3 py-1 text-xs font-bold sm:inline-flex">
                    {r.estado === "ascenso" ? <><TrendingUp size={13} /> Ascenso</> : r.estado === "descenso" ? <><TrendingDown size={13} /> Descenso</> : <><ShieldCheck size={13} /> {r.estado === "sin-datos" ? "Sin datos" : "Mantiene"}</>}
                  </span>
                  <span className="font-display text-2xl font-black">{r.puntos} <span className="text-xs">pts</span></span>
                </div>
              ))}
              {rankingRows.length === 0 && <p className="p-8 text-center text-slate-400">Sin {item.generoRanking === "Dama" ? "damas" : item.generoRanking === "Caballero" ? "caballeros" : "jugadores"} en categoría {item.categoriaRanking}.</p>}
            </div>
          </>
        ))}
        {actual === "cartelera" && envolver("cartelera", (
          <>
            <h2 className="mb-5 flex items-center gap-3 font-display text-3xl font-black">📣 Cartelera y sponsors</h2>
            <CarteleraSlides data={data} />
          </>
        ))}
        {actual === "videos" && envolver("videos", (
          <>
            <h2 className="mb-5 flex items-center gap-3 font-display text-3xl font-black">🎬 Videos del club</h2>
            <VideosSlides data={data} />
          </>
        ))}
        {actual === "sorteo" && envolver("sorteo", <SorteoTV data={data} />)}
        </div>
      </main>

      <footer className="border-t border-slate-800 bg-slate-950">
        {cfg.mostrarSponsors && (
          <div className="flex items-center gap-3 px-4 py-2.5">
            <span className="relative z-10 shrink-0 rounded-full px-3 py-1 text-[10px] font-black tracking-widest text-slate-950" style={{ background: secundario }}>SPONSORS</span>
            <div className="min-w-0 flex-1 overflow-hidden">
              <div className="flex whitespace-nowrap animate-ticker">
                {[0, 1].map((k) => (
                  <span key={k} className="flex items-center gap-8 pr-8 text-sm font-bold text-slate-300">
                    {sponsors.map((s) => <span key={s}>{s} ✦</span>)}
                    {torneoActual && <span>{torneoActual.nombre} ✦</span>}
                    <span>{tabla[0] ? `Líder: ${tabla[0].nombre} (${tabla[0].puntos} pts)` : ""} ✦</span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <button aria-label="Diapositiva anterior" onClick={() => irA(safeIndex - 1)} className="rounded-full bg-slate-800 p-2.5 hover:bg-slate-700"><ChevronLeft size={18} /></button>
            <button aria-label={pausado ? "Reanudar rotación" : "Pausar rotación"} onClick={() => setPausado((p) => !p)} className="rounded-full bg-slate-800 p-2.5 hover:bg-slate-700">{pausado ? <Play size={18} /> : <Pause size={18} />}</button>
            <button aria-label="Diapositiva siguiente" onClick={() => irA(safeIndex + 1)} className="rounded-full bg-slate-800 p-2.5 hover:bg-slate-700"><ChevronRight size={18} /></button>
            <span className="ml-2 hidden text-xs text-slate-400 sm:block">← → navegar · Espacio pausar · ESC salir · {actual === "sorteo" ? "Fijo en el sorteo" : auto ? `Rota cada ${Math.round(duracionMs / 1000)}s` : "Pausado"}</span>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto">
            {slides.map((s, i) => (
              <button key={s.key} onClick={() => irA(i)} className={`h-2.5 shrink-0 rounded-full transition-all ${i === safeIndex ? "w-8 bg-lime-400" : s.tipo === "envivo" ? "w-2.5 bg-red-500 hover:bg-red-400" : "w-2.5 bg-slate-700 hover:bg-slate-500"}`} title={s.label} aria-label={`Ir a ${s.label}`} />
            ))}
            <span className="ml-2 shrink-0 text-xs font-bold text-slate-400">{item?.label}</span>
          </div>
        </div>
        <div className="h-1 bg-slate-800">
          {auto && <div key={`${safeIndex}-${item?.key}`} className="h-full bg-lime-400" style={{ animation: `ticker ${duracionMs / 1000}s linear forwards`, width: "100%" }} />}
        </div>
      </footer>
    </div>
  );
}
