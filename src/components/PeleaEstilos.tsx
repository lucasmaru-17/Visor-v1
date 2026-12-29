import type { CSSProperties, ReactNode } from "react";
import { Radio } from "lucide-react";
import type { Jugador, SetScore } from "../lib/logic";
import { colorPara, iniciales } from "../lib/logic";
import { buscarJugador, nombreDeClave } from "../lib/players";
import { clasePeleaVisor } from "../lib/visor";

/* ------------------------------------------------------------------ */
/* Tipos compartidos con el Visor                                       */
/* ------------------------------------------------------------------ */
export interface LadoMarcador { sets: number[]; gamesActual: number; setsGanados: number; puntos: string | null }
export interface DatosPeleaVista {
  titulo: string; cancha: string; invertido: boolean;
  nombreA: string; nombreB: string;
  clavesA: string[]; clavesB: string[];
  sets: SetScore[]; jugadores: Jugador[];
}
export interface PeleaPantallaProps {
  variante: string;
  colorA: string; colorB: string;
  pelea: DatosPeleaVista;
  marcador: { a: LadoMarcador; b: LadoMarcador; setActual: number };
  tiebreak: boolean;
  vivo: boolean;
  conectado: boolean | null;
  pctA: number; pctB: number;
  court: string | number | null;
  fondo: ReactNode;
  secundario?: string;
}
type P = PeleaPantallaProps;

/* ------------------------------------------------------------------ */
/* Puntos: 15 · 30 · 40 · AD (en tie-break se muestran los números)     */
/* ------------------------------------------------------------------ */
const PUNTOS_TENIS: Record<string, string> = { "0": "0", "1": "15", "2": "30", "3": "40", "4": "AD", "5": "AD" };

export function formatoPuntos(puntos: string | null, tiebreak: boolean): string | null {
  if (puntos === null || puntos === undefined) return null;
  const limpio = String(puntos).trim();
  if (tiebreak) return limpio;
  return PUNTOS_TENIS[limpio] ?? limpio;
}

/** ¿El tanteador en vivo está en tie-break? (flag del tanteador, games 6-6 o puntos numéricos altos) */
export function esTieBreak(estado: { t1?: any; t2?: any; currentSet?: number; matchOver?: boolean } | null): boolean {
  if (!estado) return false;
  const any = estado as any;
  if (any.tiebreak || any.tie_break || any.tb || any.isTiebreak || any.tieBreak || any.enTieBreak) return true;
  for (const lado of [any.t1, any.t2]) {
    if (!lado) continue;
    if (lado.tiebreak || lado.tie_break || lado.tb || lado.isTiebreak || lado.tieBreak) return true;
    const pts = Number(lado.points ?? lado.puntos ?? lado.score ?? lado.pts ?? lado.point ?? lado.game);
    if (Number.isFinite(pts) && pts > 4) return true;
  }
  const cur = Number(any.currentSet || 0);
  const ga = Number((any.t1?.sets || [])[cur] ?? 0), gb = Number((any.t2?.sets || [])[cur] ?? 0);
  if (ga === 6 && gb === 6) return true;
  return false;
}

/* ------------------------------------------------------------------ */
/* Piezas reutilizables                                                 */
/* ------------------------------------------------------------------ */
const pts = (l: LadoMarcador, tiebreak: boolean) => formatoPuntos(l.puntos, tiebreak) ?? "–";
const nombreDe = (p: DatosPeleaVista, clave: string) => nombreDeClave(p.jugadores, clave);

/** Foto del jugador (o sus iniciales si no tiene foto). */
function Retrato({ pelea, clave, className = "", style }: { pelea: DatosPeleaVista; clave: string; className?: string; style?: CSSProperties }) {
  const j = buscarJugador(pelea.jugadores, clave);
  const nombre = nombreDe(pelea, clave);
  if (j?.foto) return <img src={j.foto} alt={`Foto de ${nombre}`} className={`object-cover ${className}`} style={style} />;
  return (
    // containerType permite que las iniciales escalen con el tamaño del recuadro (cqw = % del propio contenedor)
    <div aria-label={nombre} className={`flex items-center justify-center font-display font-black leading-none text-slate-950 ${className}`} style={{ background: colorPara(nombre), containerType: "size", fontSize: "38cqw", ...style }}>
      {iniciales(nombre)}
    </div>
  );
}

/** Chips con los games de cada set (el ganador del set va con el color del equipo). */
function ChipsSets({ lado, rival, color, className = "", chip = "h-8 w-8 rounded-lg text-base" }: { lado: LadoMarcador; rival: LadoMarcador; color: string; className?: string; chip?: string }) {
  if (!lado.sets.length) return <span className={`text-sm font-bold text-white/50 ${className}`}>Sin sets</span>;
  return (
    <span className={`inline-flex gap-1.5 ${className}`}>
      {lado.sets.map((g, i) => {
        const gano = g > (rival.sets[i] ?? 0);
        return (
          <span key={i} className={`flex items-center justify-center font-mono2 font-bold ${chip}`} style={gano ? { background: color, color: "#0b1220" } : { background: "rgba(255,255,255,.14)", color: "#fff" }}>
            {g}
          </span>
        );
      })}
    </span>
  );
}

/** Sello de estado del tanteador (en vivo / último marcador). */
function SelloVivo({ vivo, conectado, tenue = false }: { vivo: boolean; conectado: boolean | null; tenue?: boolean }) {
  const activo = vivo && conectado;
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-widest ${activo ? "bg-red-600 text-white" : tenue ? "bg-black/40 text-white/80" : "bg-slate-800 text-slate-300"}`}>
      <Radio size={12} className={activo ? "animate-pulse-dot" : ""} /> {activo ? "Tanteador en vivo" : "Último marcador cargado"}
    </span>
  );
}

function Chip({ children, tono = "oscuro" }: { children: ReactNode; tono?: "oscuro" | "claro" | "oro" }) {
  const clase = tono === "claro" ? "border-white/25 bg-white/10 text-white/90" : tono === "oro" ? "border-amber-300/40 bg-amber-300/10 text-amber-100" : "border-white/15 bg-black/50 text-white/85";
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-black uppercase tracking-[.25em] ${clase}`}>{children}</span>;
}

/* ------------------------------------------------------------------ */
/* 1 · CLÁSICA (pantalla de pelea original)                             */
/* ------------------------------------------------------------------ */
function PeleadorClasico({ jugador, nombre, lado, retraso, color }: { jugador?: Jugador; nombre: string; lado: "izq" | "der"; retraso: number; color: string }) {
  return (
    <div className={lado === "izq" ? "mk-left" : "mk-right"} style={{ animationDelay: `${retraso}ms` }}>
      <div className="relative overflow-hidden rounded-2xl border-4 bg-slate-900 shadow-[0_0_45px_rgba(0,0,0,.7)]" style={{ borderColor: color, width: "min(15vw, 220px)", height: "min(36vh, 320px)" }}>
        {jugador?.foto ? (
          <img src={jugador.foto} alt={`Foto de ${nombre}`} className="h-full w-full object-cover" style={lado === "der" ? { transform: "scaleX(-1)" } : undefined} />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-display font-black text-slate-950" style={{ background: colorPara(nombre), fontSize: "min(7vw, 96px)" }}>{iniciales(nombre)}</div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/70 to-transparent px-2 pb-2 pt-10">
          <p className="truncate text-center font-display text-lg font-black uppercase tracking-wide text-white sm:text-xl">{nombre}</p>
        </div>
      </div>
    </div>
  );
}

function PanelMarcadorClasico({ lado, marcador, color, rival, tiebreak = false }: { lado: "izq" | "der"; marcador: LadoMarcador; color: string; rival: LadoMarcador; tiebreak?: boolean }) {
  return (
    <div className={`flex items-end gap-4 ${lado === "der" ? "flex-row-reverse text-right" : ""}`}>
      <div className="rounded-2xl border-2 bg-black/70 px-5 py-3 text-center backdrop-blur" style={{ borderColor: color }}>
        <p className="text-[11px] font-black uppercase tracking-[.3em] text-slate-300">Puntos</p>
        <p key={`p-${marcador.puntos}`} className="mk-pop font-display text-6xl font-black leading-none text-white" style={{ fontSize: "min(7vw, 80px)" }}>{formatoPuntos(marcador.puntos, tiebreak) ?? "–"}</p>
      </div>
      <div className="rounded-2xl border border-white/15 bg-black/60 px-4 py-3 text-center backdrop-blur">
        <p className="text-[11px] font-black uppercase tracking-[.3em] text-slate-300">Games</p>
        <p key={`g-${marcador.gamesActual}`} className="mk-pop font-display text-5xl font-black leading-none" style={{ color, fontSize: "min(5.5vw, 60px)" }}>{marcador.gamesActual}</p>
      </div>
      <div className="pb-1">
        <p className="text-[11px] font-black uppercase tracking-[.3em] text-slate-300">Sets</p>
        <div className={`mt-1 flex gap-1.5 ${lado === "der" ? "flex-row-reverse" : ""}`}>
          {marcador.sets.length ? marcador.sets.map((g, i) => {
            const gano = g > (rival.sets[i] ?? 0);
            return <span key={i} className={`flex h-9 w-9 items-center justify-center rounded-lg font-mono2 text-lg font-bold ${gano ? "text-slate-950" : "bg-white/10 text-white"}`} style={gano ? { background: color } : undefined}>{g}</span>;
          }) : <span className="text-sm text-slate-400">—</span>}
        </div>
      </div>
    </div>
  );
}

function LayoutClasica(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB, pctA, pctB, court, vivo, conectado } = p;
  return (
    <div className="absolute inset-0" data-layout="clasica">
      <div className="mk-shake relative flex h-full flex-col px-4 py-4 sm:px-8">
        {/* Barras superiores estilo arcade */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div>
            <p className="mb-1 truncate font-display text-xl font-black uppercase tracking-wider text-white sm:text-2xl" style={{ textShadow: `0 0 14px ${colorA}` }}>{pelea.nombreA}</p>
            <div className="h-6 -skew-x-12 overflow-hidden rounded border-2 border-white/70 bg-red-950/80">
              <div className="mk-bar h-full bg-gradient-to-r from-yellow-300 via-lime-400 to-green-500" style={{ width: `${pctA}%` }} />
            </div>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-300">Sets ganados: <span className="text-white">{marcador.a.setsGanados}</span></p>
          </div>
          <div className="rounded-xl border-2 border-orange-500 bg-black/80 px-4 py-2 text-center">
            <p className="font-display text-2xl font-black text-orange-400">SET {marcador.setActual}</p>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">{pelea.cancha || "Cancha"}</p>
          </div>
          <div className="text-right">
            <p className="mb-1 truncate font-display text-xl font-black uppercase tracking-wider text-white sm:text-2xl" style={{ textShadow: `0 0 14px ${colorB}` }}>{pelea.nombreB}</p>
            <div className="flex h-6 skew-x-12 justify-end overflow-hidden rounded border-2 border-white/70 bg-red-950/80">
              <div className="mk-bar h-full bg-gradient-to-l from-yellow-300 via-lime-400 to-green-500" style={{ width: `${pctB}%` }} />
            </div>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-300">Sets ganados: <span className="text-white">{marcador.b.setsGanados}</span></p>
          </div>
        </div>

        {/* Peleadores */}
        <div className="grid min-h-0 flex-1 grid-cols-[1fr_auto_1fr] items-center gap-2">
          <div className="flex justify-center gap-3">
            {pelea.clavesA.map((c, i) => <PeleadorClasico key={c + i} jugador={buscarJugador(pelea.jugadores, c)} nombre={nombreDe(pelea, c)} lado="izq" retraso={i * 140} color={colorA} />)}
          </div>
          <div className="relative flex flex-col items-center">
            <p className="mk-vs select-none font-display font-black italic leading-none text-transparent" style={{ fontSize: "min(13vw, 190px)", WebkitTextStroke: "3px #fff7ed", backgroundImage: "linear-gradient(180deg,#fde047,#f97316 45%,#dc2626)", WebkitBackgroundClip: "text", backgroundClip: "text" }}>VS</p>
          </div>
          <div className="flex justify-center gap-3">
            {pelea.clavesB.map((c, i) => <PeleadorClasico key={c + i} jugador={buscarJugador(pelea.jugadores, c)} nombre={nombreDe(pelea, c)} lado="der" retraso={i * 140} color={colorB} />)}
          </div>
        </div>

        {/* Tanteador en vivo de cada lado */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-4">
          <PanelMarcadorClasico lado="izq" marcador={marcador.a} rival={marcador.b} color={colorA} tiebreak={tiebreak} />
          <div className="pb-2 text-center">
            <SelloVivo vivo={vivo} conectado={conectado} />
            <p className="mt-1 max-w-[220px] truncate text-xs text-slate-400">{pelea.titulo}{court ? ` · Cancha ${court}` : ""}</p>
          </div>
          <PanelMarcadorClasico lado="der" marcador={marcador.b} rival={marcador.a} color={colorB} tiebreak={tiebreak} />
        </div>
      </div>

      <div className="mk-fight pointer-events-none absolute inset-x-0 bottom-[18%] flex items-center justify-center">
        <p className="font-display font-black italic tracking-tight text-red-600" style={{ fontSize: "min(15vw, 210px)", WebkitTextStroke: "4px #fde047", textShadow: "0 0 40px #dc2626" }}>FIGHT!</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2 · FUEGO · Póster de pelea (fotos a sangre + medallón central)      */
/* ------------------------------------------------------------------ */
function LayoutPoster(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  return (
    <div className="absolute inset-0" data-layout="poster">
      {/* Mitad izquierda: Equipo A */}
      <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
        <div className="flex h-full">
          {pelea.clavesA.slice(0, 2).map((c, i) => <Retrato key={`a${i}`} pelea={pelea} clave={c} className="h-full w-1/2" />)}
        </div>
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, rgba(8,2,2,.96) 6%, rgba(8,2,2,.25) 46%, transparent 66%), linear-gradient(to right, ${colorA}66, transparent 70%)` }} />
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-9">
          <p className="font-display font-black uppercase leading-[.88] text-white" style={{ fontSize: "min(3.1vw, 46px)", textShadow: `0 4px 0 #000, 0 0 38px ${colorA}` }}>{pelea.nombreA}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black uppercase tracking-[.3em] text-white/60">Sets</span>
            <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} />
          </div>
        </div>
      </div>
      {/* Mitad derecha: Equipo B */}
      <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden">
        <div className="flex h-full">
          {pelea.clavesB.slice(0, 2).map((c, i) => <Retrato key={`b${i}`} pelea={pelea} clave={c} className="h-full w-1/2" />)}
        </div>
        <div className="absolute inset-0" style={{ background: `linear-gradient(to top, rgba(8,2,2,.96) 6%, rgba(8,2,2,.25) 46%, transparent 66%), linear-gradient(to left, ${colorB}66, transparent 70%)` }} />
        <div className="absolute inset-x-0 bottom-0 p-4 text-right sm:p-9">
          <p className="font-display font-black uppercase leading-[.88] text-white" style={{ fontSize: "min(3.1vw, 46px)", textShadow: `0 4px 0 #000, 0 0 38px ${colorB}` }}>{pelea.nombreB}</p>
          <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
            <span className="text-[11px] font-black uppercase tracking-[.3em] text-white/60">Sets</span>
            <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} />
          </div>
        </div>
      </div>
      {/* Línea central de fuego */}
      <div className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2" style={{ background: `linear-gradient(to bottom, transparent, ${colorA}, ${colorB}, transparent)` }} />
      {/* Medallón con el marcador */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="rounded-[2rem] border-4 bg-black/85 px-7 py-5 text-center shadow-2xl backdrop-blur-sm" style={{ borderColor: colorA, boxShadow: `0 0 70px ${colorA}66, 0 0 110px ${colorB}44` }}>
          <p className="flex items-center justify-center gap-3 font-display font-black leading-none text-white" style={{ fontSize: "min(4.6vw, 74px)" }}>
            <span style={{ color: colorA }}>{pts(marcador.a, tiebreak)}</span>
            <span className="text-white/35" style={{ fontSize: "min(2.6vw, 42px)" }}>:</span>
            <span style={{ color: colorB }}>{pts(marcador.b, tiebreak)}</span>
          </p>
          <p className="mt-2 font-mono2 text-xs font-bold uppercase tracking-[.35em] text-white/70">Set {marcador.setActual} · Games {marcador.a.gamesActual}–{marcador.b.gamesActual}</p>
        </div>
      </div>
      <div className="absolute inset-x-0 top-4 flex items-center justify-center gap-3">
        <Chip>{pelea.cancha || "Cancha"}</Chip>
        <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3 · HIELO · Cristal (tarjetas esmeriladas, foto redonda)             */
/* ------------------------------------------------------------------ */
function LayoutCristal(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  const tarjeta = (claves: string[], nombre: string, m: LadoMarcador, color: string, alin: "left" | "right") => (
    <div className={`rounded-[2rem] border border-white/25 bg-white/10 p-5 backdrop-blur-md sm:p-7 ${alin === "right" ? "text-right" : ""}`} style={{ boxShadow: `inset 0 1px 0 rgba(255,255,255,.35), 0 20px 60px rgba(2,12,30,.6)` }}>
      <div className={`flex items-center gap-3 ${alin === "right" ? "flex-row-reverse" : ""}`}>
        <div className="flex -space-x-4">
          {claves.slice(0, 2).map((c, i) => <Retrato key={i} pelea={pelea} clave={c} className={`h-[11vh] w-[11vh] shrink-0 rounded-full border-4 ${alin === "right" ? "-space-x-4" : ""}`} style={{ borderColor: color, boxShadow: `0 0 28px ${color}77` }} />)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[1.9vw] font-black uppercase leading-tight text-white">{nombre}</p>
          <p className="mt-1 text-[11px] font-black uppercase tracking-[.3em] text-white/60">Games {m.gamesActual} · Sets {m.setsGanados}</p>
        </div>
      </div>
      <div className={`mt-4 flex items-end gap-4 ${alin === "right" ? "flex-row-reverse" : ""}`}>
        <p className="font-display font-black leading-none" style={{ color, fontSize: "min(6vw, 92px)", textShadow: `0 0 38px ${color}aa` }}>{pts(m, tiebreak)}</p>
        <ChipsSets lado={m} rival={alin === "left" ? marcador.b : marcador.a} color={color} chip="h-9 w-9 rounded-xl text-lg" className="pb-2" />
      </div>
    </div>
  );
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6 py-6" data-layout="cristal">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Chip tono="claro">Set {marcador.setActual}</Chip>
        <Chip tono="claro">{pelea.cancha || "Cancha"}</Chip>
        <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
      </div>
      <div className="grid w-full max-w-[1300px] grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8">
        {tarjeta(pelea.clavesA, pelea.nombreA, marcador.a, colorA, "left")}
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="font-display text-[2.6vw] font-black text-white/85" style={{ textShadow: "0 0 24px rgba(186,230,253,.8)" }}>VS</p>
          <div className="h-16 w-px bg-white/25" />
          <p className="font-mono2 text-sm font-bold text-sky-100/85">{pelea.titulo}</p>
        </div>
        {tarjeta(pelea.clavesB, pelea.nombreB, marcador.b, colorB, "right")}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4 · NEÓN · Arcade (marcador gigante al centro, jugadores abajo)      */
/* ------------------------------------------------------------------ */
function LayoutArcade(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  const numero = (valor: string, color: string) => (
    <p className="font-display font-black leading-[.85]" style={{ fontSize: "min(11vw, 165px)", color: "transparent", WebkitTextStroke: `3px ${color}`, filter: `drop-shadow(0 0 22px ${color})` }}>{valor}</p>
  );
  const filaJugadores = (claves: string[], color: string) => (
    <div className="flex items-end gap-3">
      {claves.map((c, i) => (
        <div key={i} className="flex flex-col items-center gap-1.5">
          <Retrato pelea={pelea} clave={c} className="h-[13vh] w-[13vh] rounded-full border-4" style={{ borderColor: color, boxShadow: `0 0 26px ${color}88` }} />
          <p className="max-w-[16vh] truncate font-display text-base font-black uppercase tracking-wide text-white" style={{ textShadow: `0 0 12px ${color}` }}>{nombreDe(pelea, c)}</p>
        </div>
      ))}
    </div>
  );
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-between px-6 py-5" data-layout="arcade">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Chip tono="claro">Set {marcador.setActual}</Chip>
        <Chip tono="claro">{pelea.cancha || "Cancha"}</Chip>
        <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
      </div>

      <div className="grid w-full max-w-[1250px] grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8">
        <div className="text-right">
          <p className="truncate font-display text-[2.2vw] font-black uppercase tracking-wide text-white" style={{ textShadow: `0 0 20px ${colorA}` }}>{pelea.nombreA}</p>
          {numero(pts(marcador.a, tiebreak), colorA)}
        </div>
        <div className="text-center">
          <p className="text-[11px] font-black uppercase tracking-[.4em] text-white/50">Games</p>
          <p className="font-display text-5xl font-black leading-none text-white">{marcador.a.gamesActual}<span className="px-1 text-white/35">:</span>{marcador.b.gamesActual}</p>
          <div className="mt-3 flex flex-col items-center gap-1.5">
            <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-8 w-8 rounded-lg text-base" />
            <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-8 w-8 rounded-lg text-base" />
          </div>
        </div>
        <div className="text-left">
          <p className="truncate font-display text-[2.2vw] font-black uppercase tracking-wide text-white" style={{ textShadow: `0 0 20px ${colorB}` }}>{pelea.nombreB}</p>
          {numero(pts(marcador.b, tiebreak), colorB)}
        </div>
      </div>

      <div className="flex items-end justify-center gap-6 sm:gap-10">
        {filaJugadores(pelea.clavesA, colorA)}
        <p className="pb-8 font-display text-[2.4vw] font-black italic text-white/70">VS</p>
        {filaJugadores(pelea.clavesB, colorB)}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5 · RAYOS · Transmisión (score bug de TV arriba + fotos abajo)       */
/* ------------------------------------------------------------------ */
function LayoutTransmision(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB, court, vivo, conectado } = p;
  return (
    <div className="absolute inset-0 flex flex-col" data-layout="transmision">
      {/* Fotos a sangre de fondo */}
      <div className="absolute inset-0 flex">
        <div className="flex h-full w-1/2">{pelea.clavesA.slice(0, 2).map((c, i) => <Retrato key={i} pelea={pelea} clave={c} className="h-full w-1/2 opacity-70" />)}</div>
        <div className="flex h-full w-1/2">{pelea.clavesB.slice(0, 2).map((c, i) => <Retrato key={i} pelea={pelea} clave={c} className="h-full w-1/2 opacity-70" />)}</div>
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/35 to-black/90" />

      {/* Score bug estilo transmisión */}
      <div className="relative z-10 p-4 sm:p-6">
        <div className="mx-auto flex max-w-[1200px] items-stretch overflow-hidden rounded-xl border border-white/25 bg-black/85 shadow-[0_14px_50px_rgba(0,0,0,.85)] backdrop-blur">
          <span className="w-2 shrink-0" style={{ background: colorA }} />
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 sm:px-4">
            <p className="min-w-0 flex-1 truncate text-right font-display text-base font-black uppercase tracking-wide text-white sm:text-2xl">{pelea.nombreA}</p>
            <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} className="hidden sm:inline-flex" chip="h-7 w-7 rounded-md text-sm" />
            <span className="flex h-12 min-w-[60px] shrink-0 items-center justify-center rounded-lg bg-white px-2 font-display text-3xl font-black text-slate-950 sm:text-4xl">{pts(marcador.a, tiebreak)}</span>
          </div>
          <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 bg-slate-950 px-3 py-1.5 text-white/85">
            <span className="text-[10px] font-black uppercase tracking-[.2em] text-white/60">Set {marcador.setActual}</span>
            <span className="font-mono2 text-base font-bold leading-none">{marcador.a.gamesActual}–{marcador.b.gamesActual}</span>
          </div>
          <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 sm:px-4">
            <span className="flex h-12 min-w-[60px] shrink-0 items-center justify-center rounded-lg bg-white px-2 font-display text-3xl font-black text-slate-950 sm:text-4xl">{pts(marcador.b, tiebreak)}</span>
            <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} className="hidden sm:inline-flex" chip="h-7 w-7 rounded-md text-sm" />
            <p className="min-w-0 flex-1 truncate font-display text-base font-black uppercase tracking-wide text-white sm:text-2xl">{pelea.nombreB}</p>
          </div>
          <span className="w-2 shrink-0" style={{ background: colorB }} />
        </div>
        <div className="mx-auto mt-3 flex max-w-[1200px] flex-wrap items-center gap-3">
          <SelloVivo vivo={vivo} conectado={conectado} tenue />
          <span className="rounded-full bg-black/50 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-white/75">{court ? `Cancha ${court}` : pelea.cancha || "Cancha"}</span>
          <span className="truncate text-[11px] font-bold uppercase tracking-widest text-white/60">{pelea.titulo}</span>
          <span className="ml-auto hidden items-center gap-2 sm:inline-flex">
            <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-6 w-6 rounded-md text-xs" />
            <span className="text-[10px] font-black uppercase tracking-widest text-white/50">Games por set</span>
            <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-6 w-6 rounded-md text-xs" />
          </span>
        </div>
      </div>

      {/* Tarjetas de jugadores abajo */}
      <div className="relative z-10 mt-auto grid grid-cols-2 gap-4 p-4 sm:p-6">
        <div className="flex items-end gap-3">
          {pelea.clavesA.slice(0, 2).map((c, i) => (
            <div key={i} className="relative overflow-hidden rounded-2xl border-2 shadow-xl" style={{ borderColor: colorA }}>
              <Retrato pelea={pelea} clave={c} className="h-[20vh] w-[15vh]" />
              <p className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black via-black/70 to-transparent px-2 pb-1.5 pt-6 text-center font-display text-sm font-black uppercase text-white">{nombreDe(pelea, c)}</p>
            </div>
          ))}
        </div>
        <div className="flex items-end justify-end gap-3">
          {pelea.clavesB.slice(0, 2).map((c, i) => (
            <div key={i} className="relative overflow-hidden rounded-2xl border-2 shadow-xl" style={{ borderColor: colorB }}>
              <Retrato pelea={pelea} clave={c} className="h-[20vh] w-[15vh]" />
              <p className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black via-black/70 to-transparent px-2 pb-1.5 pt-6 text-center font-display text-sm font-black uppercase text-white">{nombreDe(pelea, c)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 6 · COSMOS · Órbita (marcador en el centro, jugadores orbitando)     */
/* ------------------------------------------------------------------ */
function LayoutOrbita(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  const orbitas: { clave: string; color: string; clase: string; alin: "izq" | "der" }[] = [
    { clave: pelea.clavesA[0], color: colorA, clase: "left-[4%] top-[14%]", alin: "izq" as const },
    { clave: pelea.clavesA[1], color: colorA, clase: "left-[10%] bottom-[8%]", alin: "izq" as const },
    { clave: pelea.clavesB[0], color: colorB, clase: "right-[4%] top-[14%]", alin: "der" as const },
    { clave: pelea.clavesB[1], color: colorB, clase: "right-[10%] bottom-[8%]", alin: "der" as const },
  ].filter((o) => !!o.clave);
  return (
    <div className="absolute inset-0" data-layout="orbita">
      {/* Anillos */}
      <div className="absolute left-1/2 top-1/2 h-[62vh] w-[62vh] -translate-x-1/2 -translate-y-1/2 rounded-full border border-violet-300/25" />
      <div className="absolute left-1/2 top-1/2 h-[74vh] w-[74vh] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-sky-300/15" />
      <div className="absolute left-1/2 top-1/2 flex h-[62vh] w-[62vh] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full text-center" style={{ background: "radial-gradient(circle at 50% 45%, rgba(139,92,246,.5), rgba(5,3,15,.55) 68%, transparent 74%)", boxShadow: "0 0 90px rgba(139,92,246,.5), inset 0 0 80px rgba(56,189,248,.3)" }}>
        <p className="text-[11px] font-black uppercase tracking-[.5em] text-violet-200/85">Set {marcador.setActual}</p>
        <p className="mt-1 flex items-center gap-4 font-display font-black leading-none text-white" style={{ fontSize: "min(5.4vw, 86px)", textShadow: "0 0 34px rgba(139,92,246,.9)" }}>
          <span style={{ color: colorA }}>{pts(marcador.a, tiebreak)}</span>
          <span className="text-white/30" style={{ fontSize: "min(3vw, 48px)" }}>·</span>
          <span style={{ color: colorB }}>{pts(marcador.b, tiebreak)}</span>
        </p>
        <p className="mt-1 font-mono2 text-sm font-bold uppercase tracking-[.3em] text-white/70">Games {marcador.a.gamesActual}–{marcador.b.gamesActual}</p>
        <div className="mt-3 flex items-center gap-2">
          <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-7 w-7 rounded-md text-sm" />
          <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-7 w-7 rounded-md text-sm" />
        </div>
      </div>

      {/* Jugadores en órbita */}
      {orbitas.map((o, i) => (
        <div key={o.clave + i} className={`absolute ${o.clase} flex flex-col items-center gap-2 ${o.alin === "der" ? "text-right" : ""}`}>
          <Retrato pelea={pelea} clave={o.clave} className="h-[15vh] w-[15vh] rounded-full border-4" style={{ borderColor: o.color, boxShadow: `0 0 34px ${o.color}99` }} />
          <p className="max-w-[22vh] truncate font-display text-lg font-black uppercase tracking-wide text-white">{nombreDe(pelea, o.clave)}</p>
        </div>
      ))}

      <div className="absolute inset-x-0 top-4 flex items-center justify-center gap-2">
        <Chip tono="claro">{pelea.nombreA} <span className="px-1 text-white/40">vs</span> {pelea.nombreB}</Chip>
      </div>
      <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-3">
        <Chip tono="claro">{pelea.cancha || "Cancha"}</Chip>
        <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 7 · RETRO 80 · Synthwave (sol con marcador, jugadores a los costados) */
/* ------------------------------------------------------------------ */
function LayoutSynthwave(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  const bloque = (claves: string[], nombre: string, color: string, alin: "izq" | "der") => (
    <div className={`max-w-[30%] ${alin === "der" ? "text-right" : ""}`}>
      <p className="text-[10px] font-black uppercase tracking-[.45em]" style={{ color }}>{alin === "izq" ? "Pareja A" : "Pareja B"}</p>
      <p className="font-display font-black uppercase italic leading-[.9] text-white" style={{ fontSize: "min(2.6vw, 40px)", textShadow: `0 0 22px ${color}, 0 0 44px ${color}88` }}>{nombre}</p>
      <div className={`mt-2 flex gap-2 ${alin === "der" ? "justify-end" : ""}`}>
        {claves.slice(0, 2).map((c, i) => <Retrato key={i} pelea={pelea} clave={c} className="h-[9vh] w-[9vh] rounded-full border-2" style={{ borderColor: color, boxShadow: `0 0 20px ${color}88` }} />)}
      </div>
    </div>
  );
  return (
    <div className="absolute inset-0 flex flex-col justify-between px-6 py-6 sm:px-12" data-layout="synthwave">
      <div className="flex items-start justify-between gap-4">
        {bloque(pelea.clavesA, pelea.nombreA, colorA, "izq")}
        {bloque(pelea.clavesB, pelea.nombreB, colorB, "der")}
      </div>

      {/* Marcador sobre el sol */}
      <div className="pointer-events-none absolute inset-x-0 top-[31%] flex flex-col items-center">
        <p className="font-mono2 font-bold leading-none text-white" style={{ fontSize: "min(6vw, 98px)", textShadow: `0 0 22px #f472b6, 4px 0 0 #22d3ee, -4px 0 0 #f472b6` }}>
          {pts(marcador.a, tiebreak)}<span className="px-2 text-white/70">:</span>{pts(marcador.b, tiebreak)}
        </p>
        <p className="mt-2 font-mono2 text-xs font-bold uppercase tracking-[.5em] text-pink-100/85" style={{ textShadow: "0 0 14px #f472b6" }}>Set {marcador.setActual} · Games {marcador.a.gamesActual}–{marcador.b.gamesActual}</p>
      </div>

      <div className="flex items-end justify-center gap-4">
        <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-8 w-8 rounded-md text-base" />
        <span className="pb-0.5 font-display text-xl font-black italic text-white/70">SET {marcador.setActual}</span>
        <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-8 w-8 rounded-md text-base" />
      </div>
      <div className="absolute inset-x-0 top-4 flex justify-center">
        <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 8 · GLITCH · Señal (dígitos RGB partidos + miniaturas laterales)     */
/* ------------------------------------------------------------------ */
function LayoutSenal(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  return (
    <div className="absolute inset-0 flex flex-col justify-center gap-4 px-8" data-layout="senal">
      <p className="truncate text-center font-mono2 text-[1.8vw] font-bold uppercase text-cyan-200" style={{ textShadow: "3px 0 #f43f5e, -3px 0 #22d3ee" }}>
        {pelea.nombreA} <span className="text-white/60">//</span> {pelea.nombreB}
      </p>
      <div className="flex items-center justify-center gap-4 sm:gap-8">
        <span className="font-display font-black leading-none text-white" style={{ fontSize: "min(12vw, 170px)", textShadow: "7px 0 #22d3ee, -7px 0 #f43f5e" }}>{pts(marcador.a, tiebreak)}</span>
        <span className="font-mono2 font-bold text-white/45" style={{ fontSize: "min(4vw, 56px)" }}>:</span>
        <span className="font-display font-black leading-none text-white" style={{ fontSize: "min(12vw, 170px)", textShadow: "7px 0 #f43f5e, -7px 0 #22d3ee" }}>{pts(marcador.b, tiebreak)}</span>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-4">
        <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-8 w-8 rounded-none text-base" />
        <span className="border border-white/25 px-3 py-1 font-mono2 text-xs font-bold uppercase tracking-[.35em] text-white/85">SET {marcador.setActual}</span>
        <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-8 w-8 rounded-none text-base" />
      </div>
      <p className="text-center font-mono2 text-[11px] uppercase tracking-[.45em] text-white/55">Games {marcador.a.gamesActual}–{marcador.b.gamesActual} · {pelea.cancha || "Cancha"} · {pelea.titulo}</p>

      {pelea.clavesA.slice(0, 2).map((c, i) => (
        <div key={`a${i}`} className="absolute left-6 flex flex-col items-center gap-1" style={{ top: `${20 + i * 34}%` }}>
          <Retrato pelea={pelea} clave={c} className="h-[12vh] w-[12vh] border" style={{ borderColor: colorA, filter: "contrast(1.15) saturate(1.2)" }} />
          <p className="max-w-[13vh] truncate font-mono2 text-[11px] font-bold uppercase text-white/85">{nombreDe(pelea, c)}</p>
        </div>
      ))}
      {pelea.clavesB.slice(0, 2).map((c, i) => (
        <div key={`b${i}`} className="absolute right-6 flex flex-col items-center gap-1" style={{ top: `${20 + i * 34}%` }}>
          <Retrato pelea={pelea} clave={c} className="h-[12vh] w-[12vh] border" style={{ borderColor: colorB, filter: "contrast(1.15) saturate(1.2)" }} />
          <p className="max-w-[13vh] truncate font-mono2 text-[11px] font-bold uppercase text-white/85">{nombreDe(pelea, c)}</p>
        </div>
      ))}
      <div className="absolute inset-x-0 top-4 flex justify-center"><SelloVivo vivo={p.vivo} conectado={p.conectado} tenue /></div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 9 · ORO · Gala (tarjeta central con marco dorado y retratos ovales)  */
/* ------------------------------------------------------------------ */
function LayoutGala(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB } = p;
  const lado = (claves: string[], nombre: string, m: LadoMarcador, rival: LadoMarcador, color: string) => (
    <div className="flex flex-col items-center gap-3">
      <div className="flex -space-x-6">
        {claves.slice(0, 2).map((c, i) => (
          <Retrato key={i} pelea={pelea} clave={c} className="h-[14vh] w-[14vh] rounded-full border-4" style={{ borderColor: "rgba(252,211,77,.85)", boxShadow: "0 0 34px rgba(252,211,77,.4)" }} />
        ))}
      </div>
      <p className="font-serif text-[1.7vw] font-bold uppercase leading-tight tracking-wide text-white">{nombre}</p>
      <p className="font-serif font-black leading-none" style={{ color, fontSize: "min(5.2vw, 82px)", textShadow: "0 0 34px rgba(252,211,77,.55)" }}>{pts(m, tiebreak)}</p>
      <ChipsSets lado={m} rival={rival} color={color} chip="h-8 w-8 rounded-full text-base" />
      <p className="text-[10px] font-black uppercase tracking-[.4em] text-amber-100/70">Games {m.gamesActual}</p>
    </div>
  );
  return (
    <div className="absolute inset-0 flex items-center justify-center px-6" data-layout="gala">
      <div className="w-full max-w-[1150px] rounded-[2.5rem] border-2 px-6 py-6 text-center backdrop-blur-sm sm:px-10 sm:py-8" style={{ borderColor: "rgba(252,211,77,.6)", background: "rgba(10,7,2,.72)", boxShadow: "0 0 90px rgba(252,211,77,.28), inset 0 0 70px rgba(252,211,77,.1)" }}>
        <p className="font-serif text-[11px] uppercase tracking-[.6em] text-amber-200/90">Partido en juego{pelea.cancha ? ` · ${pelea.cancha}` : ""}</p>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8">
          {lado(pelea.clavesA, pelea.nombreA, marcador.a, marcador.b, colorA)}
          <div className="flex flex-col items-center gap-1.5">
            <p className="font-serif text-[2.4vw] italic text-amber-200/90">vs</p>
            <div className="h-14 w-px bg-amber-200/40" />
            <p className="font-mono2 text-[11px] uppercase tracking-[.35em] text-white/65">Set {marcador.setActual}</p>
            <SelloVivo vivo={p.vivo} conectado={p.conectado} tenue />
          </div>
          {lado(pelea.clavesB, pelea.nombreB, marcador.b, marcador.a, colorB)}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 10 · TORNEO · Estadio (jumbotron arriba + fotos grandes abajo)        */
/* ------------------------------------------------------------------ */
function LayoutEstadio(p: P) {
  const { pelea, marcador, tiebreak, colorA, colorB, court, vivo, conectado } = p;
  const bloqueEquipo = (claves: string[], color: string) => (
    <div className="grid min-h-0 grid-cols-2 gap-3">
      {[0, 1].map((i) => {
        const c = claves[i];
        return (
          <div key={i} className="relative min-h-0 overflow-hidden rounded-3xl border-2 bg-slate-900" style={{ borderColor: color }}>
            {c ? (
              <>
                <Retrato pelea={pelea} clave={c} className="h-full w-full" />
                <p className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black via-black/70 to-transparent px-3 pb-2 pt-8 font-display text-base font-black uppercase tracking-wide text-white sm:text-xl">{nombreDe(pelea, c)}</p>
              </>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-white/40">A definir</div>
            )}
          </div>
        );
      })}
    </div>
  );
  return (
    <div className="absolute inset-0 flex flex-col gap-4 px-5 py-5 sm:px-8" data-layout="jumbotron">
      {/* Jumbotron */}
      <div className="mx-auto w-full max-w-[1250px] overflow-hidden rounded-[1.75rem] border-4 border-white/15 bg-black/85 shadow-[0_0_90px_rgba(0,0,0,.9)]">
        <div className="flex items-center justify-between gap-3 px-5 py-1.5 text-[11px] font-black uppercase tracking-[.3em] text-slate-950" style={{ background: `linear-gradient(90deg, ${colorA}, ${colorB})` }}>
          <span>Set {marcador.setActual}</span>
          <span className="truncate">{pelea.titulo}</span>
          <span>{court ? `Cancha ${court}` : pelea.cancha || "Cancha"}</span>
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 px-5 py-4 sm:px-7">
          <div className="min-w-0 text-right">
            <p className="truncate font-display text-[2.1vw] font-black uppercase leading-tight text-white">{pelea.nombreA}</p>
            <div className="mt-2 flex items-center justify-end gap-2">
              <span className="text-[10px] font-black uppercase tracking-[.3em] text-white/50">Sets</span>
              <ChipsSets lado={marcador.a} rival={marcador.b} color={colorA} chip="h-7 w-7 rounded-md text-sm" />
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 px-5 py-2 text-center sm:px-8">
            <p className="flex items-center justify-center gap-3 font-display font-black leading-none text-white" style={{ fontSize: "min(4.6vw, 76px)" }}>
              <span style={{ color: colorA }}>{pts(marcador.a, tiebreak)}</span>
              <span className="text-white/35" style={{ fontSize: "min(2.6vw, 42px)" }}>:</span>
              <span style={{ color: colorB }}>{pts(marcador.b, tiebreak)}</span>
            </p>
            <p className="font-mono2 text-[11px] font-bold uppercase tracking-[.35em] text-white/65">Games {marcador.a.gamesActual}–{marcador.b.gamesActual}</p>
          </div>
          <div className="min-w-0 text-left">
            <p className="truncate font-display text-[2.1vw] font-black uppercase leading-tight text-white">{pelea.nombreB}</p>
            <div className="mt-2 flex items-center gap-2">
              <ChipsSets lado={marcador.b} rival={marcador.a} color={colorB} chip="h-7 w-7 rounded-md text-sm" />
              <span className="text-[10px] font-black uppercase tracking-[.3em] text-white/50">Sets</span>
            </div>
          </div>
        </div>
      </div>

      {/* Fotos grandes de los cuatro jugadores */}
      <div className="grid min-h-0 flex-1 grid-cols-2 gap-3 sm:gap-4">
        {bloqueEquipo(pelea.clavesA, colorA)}
        {bloqueEquipo(pelea.clavesB, colorB)}
      </div>

      <div className="absolute inset-x-0 bottom-3 flex justify-center">
        <SelloVivo vivo={vivo} conectado={conectado} tenue />
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Selector de layout                                                   */
/* ------------------------------------------------------------------ */
const LAYOUTS: Record<string, (p: P) => ReactNode> = {
  clasica: LayoutClasica,
  fuego: LayoutPoster,
  hielo: LayoutCristal,
  neon: LayoutArcade,
  rayos: LayoutTransmision,
  cosmos: LayoutOrbita,
  retro: LayoutSynthwave,
  glitch: LayoutSenal,
  oro: LayoutGala,
  torneo: LayoutEstadio,
};

/**
 * Pantalla de pelea del Visor TV: la variante elegida en Configuración define
 * TODO el diseño (composición, tipografía, fotos y marcador), no solo el fondo.
 */
export function PeleaPantalla(props: PeleaPantallaProps) {
  const variante = clasePeleaVisor(props.variante).replace("pelea-", "");
  const Layout = LAYOUTS[variante] || LayoutClasica;
  return (
    <div className={`relative h-full overflow-hidden bg-black ${clasePeleaVisor(variante)}`} data-testid="slide-envivo" data-pelea-estilo={variante}>
      {props.fondo}
      <Layout {...props} />
      <span className="sr-only">{props.secundario}</span>
    </div>
  );
}
