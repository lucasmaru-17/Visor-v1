import { tablaZona } from "../lib/competition";
import AmericanoTorneo from "./AmericanoTorneo";
import { useMemo, useState } from "react";
import {
  Trophy, Users, CalendarDays, Clock, MapPin, Plus, Trash2, Play, CheckCircle2, Circle, Flame,
  TrendingUp, Sparkles, Settings, Printer, Shuffle, Crown, Target, Zap, Eye, ChevronRight,
  Search, Filter, Award, Medal, GitBranch, BarChart3, ListOrdered, UserPlus, Layers, Swords,
  Radio, RefreshCw, ArrowLeftRight, Download, RotateCcw, AlertCircle, Image as ImageIcon,
} from "lucide-react";
import type { AppData, Torneo, Partido, Pareja, Jugador } from "../lib/logic";
import { recalcular, tablaOrdenada, generarFixture, uid, nombrePareja, fmtFecha, fmtHora, fmtDia, FORMATOS_LABEL, SISTEMA_LABEL, type Formato } from "../lib/logic";
import { Avatar, Badge, Card, Modal, inputCls, labelCls, Empty, StatCard } from "./ui";
import MatchEditor from "./MatchEditor";
import { jugadoresDe, ParejaFotos } from "./PlayerBits";
import { buscarJugador, nombreDeClave, nombreMostrar, normalizarTexto } from "../lib/players";
import { descargarTablaCSV, descargarTablaPNG } from "../lib/exportTabla";
import { crearCuadro, guardarPartido } from "../lib/competition";
import { guardarPartidoConTanteador, leerResultadoTanteador, obtenerUrlTanteador, reiniciarTanteadorCancha, sincronizarPartidoTanteador } from "../lib/tanteador";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
type Updater = (t: Torneo) => Torneo;

export function useTorneo(data: AppData) {
  return data.torneos.find((t) => t.activo) || data.torneos[0];
}
export function updateTorneo(setData: SetData, id: string, fn: Updater) {
  setData((d) => ({ ...d, torneos: d.torneos.map((t) => (t.id === id ? fn(t) : t)) }));
}

// ================= DASHBOARD =================
export function Dashboard({ data, torneo, setData: _setData, go }: { data: AppData; torneo: Torneo; setData: SetData; go: (v: string) => void }) {
  const parejas = useMemo(() => recalcular(torneo), [torneo]);
  const tabla = tablaOrdenada(parejas);
  const finalizados = torneo.partidos.filter((p) => p.estado === "finalizado");
  const enJuego = torneo.partidos.filter((p) => p.estado === "en_juego");
  const pendientes = torneo.partidos.filter((p) => p.estado === "pendiente").sort((a, b) => a.horario.localeCompare(b.horario));
  const nombre = (id: string) => parejas.find((p) => p.id === id)?.nombre || torneo.partidos.find((p) => p.pareja_a_label === id)?.pareja_a_label || id;
  const lider = tabla[0];
  const mejorRacha = [...parejas].sort((a, b) => (b.racha || 0) - (a.racha || 0))[0];
  const totalGames = parejas.reduce((s, p) => s + p.games_favor, 0);

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900">
        <img src="https://images.pexels.com/photos/38155778/pexels-photo-38155778.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" alt="Cancha de pádel" className="absolute inset-0 h-full w-full object-cover opacity-30" />
        <div className="absolute inset-0 bg-slate-950/60" />
        <div className="relative p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Badge color="#a3e635" text="#0b1220"><span className="h-2 w-2 rounded-full bg-slate-950 animate-pulse-dot" /> TORNEO ACTIVO · EN VIVO</Badge>
            <Badge>{FORMATOS_LABEL[torneo.formato]}</Badge>
            <Badge color="#1e293b">{torneo.partidos.length} partidos · {torneo.parejas.length} parejas</Badge>
          </div>
          <h1 className="mt-4 font-display text-4xl font-black leading-none text-white sm:text-5xl">{torneo.nombre}</h1>
          <p className="mt-2 max-w-xl text-sm text-slate-300">{data.club.nombre} · {data.club.ciudad} — Sistema de puntos: {SISTEMA_LABEL[torneo.configuracion.sistema_puntos]}. Los cambios se reflejan al instante en el Visor TV (WebSocket simulado).</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button onClick={() => go("visor")} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-5 py-3 text-sm font-black text-slate-950 hover:bg-lime-300"><Eye size={18} /> Abrir Visor TV</button>
            <button onClick={() => go("resultados")} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-black text-slate-950 hover:bg-slate-200"><Play size={18} /> Cargar resultados</button>
            <button onClick={() => go("tabla")} className="inline-flex items-center gap-2 rounded-full border border-slate-600 px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"><ListOrdered size={18} /> Ver tabla</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Parejas" value={torneo.parejas.length} sub={`${torneo.jugadores.length} jugadores`} />
        <StatCard label="Partidos jugados" value={`${finalizados.length}/${torneo.partidos.length}`} sub={`${enJuego.length} en juego · ${pendientes.length} pendientes`} accent="#fbbf24" />
        <StatCard label="Líder" value={lider ? lider.nombre.split(" / ")[0] : "—"} sub={lider ? `${lider.puntos} pts · ${lider.pg}G/${lider.pp}P` : "Sin partidos"} accent="#38bdf8" />
        <StatCard label="Mejor racha" value={mejorRacha ? `${mejorRacha.racha || 0} 🔥` : "—"} sub={mejorRacha?.nombre} accent="#fb7185" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display font-bold text-white">Tabla de posiciones</h3>
            <button onClick={() => go("tabla")} className="text-xs font-bold text-lime-400 hover:underline">Ver completa →</button>
          </div>
          <div className="space-y-2">
            {tabla.slice(0, 5).map((p, i) => (
              <div key={p.id} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${i === 0 ? "bg-lime-400/10 border border-lime-400/30" : "bg-slate-950/60"}`}>
                <span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display text-sm font-black ${i === 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{p.nombre}</p><p className="text-xs text-slate-500">{p.pj} PJ · {p.pg}G {p.pp}P · Sets {p.sets_favor}-{p.sets_contra}</p></div>
                <span className="font-display text-xl font-black text-white">{p.puntos}<span className="text-xs text-slate-500"> pts</span></span>
              </div>
            ))}
            {tabla.length === 0 && <p className="text-sm text-slate-500">Todavía no hay parejas.</p>}
          </div>
        </Card>

        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-4 font-display font-bold text-white">Próximos partidos</h3>
          <div className="space-y-3">
            {pendientes.slice(0, 4).map((p) => (
              <div key={p.id} className="rounded-xl bg-slate-950/60 p-3">
                <div className="flex items-center justify-between text-xs text-slate-400"><span className="inline-flex items-center gap-1"><Clock size={12} /> {fmtFecha(p.horario)}</span><span className="inline-flex items-center gap-1"><MapPin size={12} /> {p.cancha || "—"}</span></div>
                <p className="mt-2 text-sm font-bold text-white">{nombre(p.pareja_a)} <span className="text-lime-400">vs</span> {nombre(p.pareja_b)}</p>
              </div>
            ))}
            {enJuego.map((p) => (
              <div key={p.id} className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3">
                <Badge color="#fbbf24" text="#0b1220">● EN JUEGO</Badge>
                <p className="mt-2 text-sm font-bold text-white">{nombre(p.pareja_a)} vs {nombre(p.pareja_b)}</p>
                <p className="text-xs text-slate-400">{p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") || "Sin sets cargados"}</p>
              </div>
            ))}
            {pendientes.length === 0 && enJuego.length === 0 && <p className="text-sm text-slate-500">No hay partidos pendientes. Generá el fixture en Partidos.</p>}
          </div>
          <div className="mt-4 rounded-xl bg-slate-950/60 p-3 text-xs text-slate-400">
            <p className="font-bold text-slate-300">Resumen del torneo</p>
            <p className="mt-1">{totalGames} games disputados · {finalizados.length} partidos finalizados · Sistema {SISTEMA_LABEL[torneo.configuracion.sistema_puntos]}</p>
          </div>
        </Card>
      </div>
    </div>
  );
}

// ================= TORNEOS =================
export function TorneosView({ data, setData }: { data: AppData; setData: SetData }) {
  const [open, setOpen] = useState(false);
  const [nombre, setNombre] = useState("");
  const [formato, setFormato] = useState<Formato>("liga");
  const crear = () => {
    if (!nombre.trim()) return;
    const t: Torneo = { id: uid("torneo"), nombre: nombre.trim(), activo: data.torneos.length === 0, formato, zonas: [], bracket: null, configuracion: { sistema_puntos: "3_0", mostrar_fotos: true, mostrar_fotos_encuentro: true, modo_visor: "rotacion", segundos_diapositiva: 6, colores: { primario: "#1e3a8a", secundario: "#fbbf24" }, sponsors: [], byes_modo: "cabezas_serie", tercer_puesto: false, tanteador_url: obtenerUrlTanteador(data) }, logo: null, jugadores: [], parejas: [], partidos: [], fotos_encuentro: [], amistosos: [] };
    setData((d) => ({ ...d, torneos: [...d.torneos, t] })); setNombre(""); setOpen(false);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Torneos</h2><p className="text-sm text-slate-400">Equivalente a <span className="font-mono2">POST /torneos</span> — solo uno puede estar activo (el que ve el Visor).</p></div>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300"><Plus size={18} /> Nuevo torneo</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.torneos.map((t) => (
          <Card key={t.id} className="overflow-hidden">
            <div className="h-2" style={{ background: t.configuracion.colores.primario }} />
            <div className="p-5">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-display text-lg font-black text-white">{t.nombre}</h3>
                {t.activo ? <Badge color="#a3e635" text="#0b1220">● ACTIVO</Badge> : <Badge>Inactivo</Badge>}
              </div>
              <p className="mt-1 text-xs text-slate-400">{FORMATOS_LABEL[t.formato]} · {SISTEMA_LABEL[t.configuracion.sistema_puntos]}</p>
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-950/60 p-2"><p className="font-display text-lg font-black text-white">{t.parejas.length}</p><p className="text-[10px] uppercase text-slate-500">Parejas</p></div>
                <div className="rounded-xl bg-slate-950/60 p-2"><p className="font-display text-lg font-black text-white">{t.partidos.length}</p><p className="text-[10px] uppercase text-slate-500">Partidos</p></div>
                <div className="rounded-xl bg-slate-950/60 p-2"><p className="font-display text-lg font-black text-white">{t.jugadores.length}</p><p className="text-[10px] uppercase text-slate-500">Jugadores</p></div>
              </div>
              <div className="mt-4 flex gap-2">
                {!t.activo && <button onClick={() => setData((d) => ({ ...d, torneos: d.torneos.map((x) => ({ ...x, activo: x.id === t.id })) }))} className="flex-1 rounded-full bg-white py-2 text-xs font-black text-slate-950 hover:bg-slate-200">Activar</button>}
                <button onClick={() => setData((d) => ({ ...d, torneos: d.torneos.filter((x) => x.id !== t.id) }))} className="rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-rose-400 hover:bg-slate-700"><Trash2 size={14} /></button>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {data.torneos.length === 0 && <Empty icon={<Trophy size={28} />} title="Sin torneos" desc="Creá tu primer torneo para empezar a cargar jugadores y parejas." />}
      <Modal open={open} onClose={() => setOpen(false)} title="Nuevo torneo">
        <div className="space-y-4">
          <div><label className={labelCls}>Nombre</label><input className={inputCls} value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Encuentro Damas" /></div>
          <div><label className={labelCls}>Formato (bracket.py · FORMATOS_VALIDOS)</label>
            <select className={inputCls} value={formato} onChange={(e) => setFormato(e.target.value as Formato)}>
              {Object.entries(FORMATOS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <button onClick={crear} className="w-full rounded-full bg-lime-400 py-3 text-sm font-black text-slate-950 hover:bg-lime-300">Crear torneo</button>
        </div>
      </Modal>
    </div>
  );
}

// ================= JUGADORES =================
export function JugadoresView({ data, setData, torneo }: { data: AppData; setData: SetData; torneo: Torneo }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ nombre: "", apellido: "", categoria: "", genero: "F", posicion: "Derecha" });
  const lista = data.jugadores_catalogo.filter((j) => `${j.nombre} ${j.apellido}`.toLowerCase().includes(q.toLowerCase()));
  const enTorneo = (j: Jugador) => torneo.jugadores.some((x) => x.nombre.toLowerCase() === j.nombre.toLowerCase());
  const agregar = () => {
    if (!f.nombre.trim()) return;
    const j: Jugador = { id: uid("jug"), ...f, foto: null };
    setData((d) => ({ ...d, jugadores_catalogo: [...d.jugadores_catalogo, j] })); setF({ nombre: "", apellido: "", categoria: "", genero: "F", posicion: "Derecha" }); setOpen(false);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Catálogo de jugadores</h2><p className="text-sm text-slate-400">Equivalente a <span className="font-mono2">jugadores_catalogo</span> en database.py — global, se reutiliza en todos los torneos.</p></div>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300"><UserPlus size={18} /> Nuevo jugador</button>
      </div>
      <div className="relative max-w-md"><Search className="absolute left-3 top-3 text-slate-500" size={18} /><input className={`${inputCls} pl-10`} placeholder="Buscar jugador…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {lista.map((j) => (
          <Card key={j.id} className="p-4">
            <div className="flex items-center gap-3">
              <Avatar nombre={`${j.nombre} ${j.apellido}`} size={46} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-white">{j.nombre} {j.apellido}</p>
                <p className="text-xs text-slate-400">{j.categoria || "Sin categoría"} · {j.posicion || "—"}</p>
              </div>
              {enTorneo(j) && <Badge color="#a3e635" text="#0b1220">En torneo</Badge>}
            </div>
            <div className="mt-3 flex gap-2">
              {!enTorneo(j) ? (
                <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, jugadores: [...t.jugadores, j] }))} className="flex-1 rounded-full bg-slate-800 py-2 text-xs font-bold text-white hover:bg-slate-700">+ Agregar al torneo</button>
              ) : (
                <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, jugadores: t.jugadores.filter((x) => x.id !== j.id) }))} className="flex-1 rounded-full bg-slate-800 py-2 text-xs font-bold text-rose-400 hover:bg-slate-700">Quitar del torneo</button>
              )}
              <button onClick={() => setData((d) => ({ ...d, jugadores_catalogo: d.jugadores_catalogo.filter((x) => x.id !== j.id) }))} className="rounded-full bg-slate-800 px-3 py-2 text-rose-400 hover:bg-slate-700"><Trash2 size={14} /></button>
            </div>
          </Card>
        ))}
      </div>
      {lista.length === 0 && <Empty icon={<Users size={28} />} title="Sin jugadores" desc="Agregá jugadores al catálogo global para armar parejas." />}
      <Modal open={open} onClose={() => setOpen(false)} title="Nuevo jugador">
        <div className="grid grid-cols-2 gap-4">
          <div><label className={labelCls}>Nombre *</label><input className={inputCls} value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Gaby" /></div>
          <div><label className={labelCls}>Apellido</label><input className={inputCls} value={f.apellido} onChange={(e) => setF({ ...f, apellido: e.target.value })} /></div>
          <div><label className={labelCls}>Categoría</label><input className={inputCls} value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} placeholder="4ta" /></div>
          <div><label className={labelCls}>Género</label><select className={inputCls} value={f.genero} onChange={(e) => setF({ ...f, genero: e.target.value })}><option value="F">Femenino</option><option value="M">Masculino</option></select></div>
          <div className="col-span-2"><label className={labelCls}>Posición</label><select className={inputCls} value={f.posicion} onChange={(e) => setF({ ...f, posicion: e.target.value })}><option>Derecha</option><option>Izquierda</option></select></div>
        </div>
        <button onClick={agregar} className="mt-5 w-full rounded-full bg-lime-400 py-3 text-sm font-black text-slate-950 hover:bg-lime-300">Agregar al catálogo</button>
      </Modal>
    </div>
  );
}

// ================= PAREJAS =================
export function ParejasView({ data, setData, torneo }: { data: AppData; setData: SetData; torneo: Torneo }) {
  const [open, setOpen] = useState(false);
  const [j1, setJ1] = useState(""); const [j2, setJ2] = useState("");
  const jugadores = jugadoresDe(torneo, data.jugadores_catalogo);
  const parejas = recalcular(torneo);
  const tabla = tablaOrdenada(parejas);
  const posicion = (id: string) => tabla.findIndex((x) => x.id === id) + 1;
  const nombrePorId = (id: string) => parejas.find((x) => x.id === id)?.nombre || id || "A definir";
  // Un jugador ya asignado a una pareja NO vuelve a aparecer para armar otra pareja en este torneo.
  const clavesUsadas = new Set(parejas.flatMap((p) => [normalizarTexto(p.jugador1), normalizarTexto(p.jugador2)]));
  const libres = torneo.jugadores.filter((j) => !clavesUsadas.has(normalizarTexto(nombreMostrar(j))));
  const crear = () => {
    if (!j1 || !j2 || j1 === j2) return;
    const p: Pareja = { id: uid("pareja"), jugador1: j1, jugador2: j2, nombre: nombrePareja(nombreDeClave(jugadores, j1), nombreDeClave(jugadores, j2)), puntos: 0, pj: 0, pg: 0, pp: 0, sets_favor: 0, sets_contra: 0, games_favor: 0, games_contra: 0, racha: 0 };
    updateTorneo(setData, torneo.id, (t) => ({ ...t, parejas: [...t.parejas, p] })); setJ1(""); setJ2(""); setOpen(false);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Parejas</h2><p className="text-sm text-slate-400">{torneo.nombre} · {parejas.length} parejas · fotos, posición, forma reciente y próximo partido.</p></div>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300"><Plus size={18} /> Nueva pareja</button>
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {parejas.map((p) => {
          const pos = posicion(p.id);
          const propios = torneo.partidos.filter((m) => m.pareja_a === p.id || m.pareja_b === p.id);
          const finalizados = propios.filter((m) => m.estado === "finalizado").sort((a, b) => (a.horario || "").localeCompare(b.horario || ""));
          const forma = finalizados.slice(-5);
          const enJuego = propios.find((m) => m.estado === "en_juego");
          const proximo = propios.filter((m) => m.estado === "pendiente").sort((a, b) => (a.horario || "9999").localeCompare(b.horario || "9999"))[0];
          const rendimiento = p.pj ? Math.round((p.pg / p.pj) * 100) : 0;
          const difSets = p.sets_favor - p.sets_contra;
          const difGames = p.games_favor - p.games_contra;
          const integrantes = [p.jugador1, p.jugador2].map((clave) => ({ clave, j: buscarJugador(jugadores, clave), nombre: nombreDeClave(jugadores, clave) }));
          return (
            <Card key={p.id} className={`overflow-hidden ${enJuego ? "border-amber-400/50" : ""}`}>
              <div className="flex items-center justify-between gap-2 px-5 pt-4" style={{ background: `linear-gradient(90deg, ${torneo.configuracion.colores.primario}33, transparent)` }}>
                <div className="flex items-center gap-2 pb-3">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-xl font-display text-lg font-black ${pos === 1 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-white"}`}>{pos || "–"}</span>
                  <div><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Posición en tabla</p><p className="text-xs font-bold text-white">{p.puntos} pts {pos === 1 && <Crown size={12} className="inline text-amber-400" />}</p></div>
                </div>
                <div className="flex items-center gap-2 pb-3">
                  {enJuego && <Badge color="#fbbf24" text="#0b1220"><span className="h-1.5 w-1.5 rounded-full bg-slate-950 animate-pulse-dot" /> En juego</Badge>}
                  <button aria-label={`Eliminar pareja ${p.nombre}`} onClick={() => { if (confirm(`¿Eliminar la pareja ${p.nombre}?`)) updateTorneo(setData, torneo.id, (t) => ({ ...t, parejas: t.parejas.filter((x) => x.id !== p.id) })); }} className="rounded-lg bg-slate-900/80 p-2 text-rose-400 hover:text-rose-300"><Trash2 size={15} /></button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 px-5 pt-2">
                {integrantes.map(({ clave, j, nombre }) => (
                  <div key={clave} className="flex flex-col items-center rounded-2xl border border-slate-800 bg-slate-950/70 p-3 text-center">
                    <Avatar nombre={nombre} foto={j?.foto || null} size={76} />
                    <p className="mt-2 line-clamp-2 text-sm font-black leading-tight text-white">{nombre}</p>
                    <div className="mt-1.5 flex flex-wrap justify-center gap-1">
                      {j?.categoria && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-bold text-sky-300">{j.categoria}</span>}
                      {j?.posicion && <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">{j.posicion}</span>}
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-5 pt-4">
                <p className="truncate text-center font-display text-lg font-black text-white">{p.nombre}</p>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-white">{p.pj}</p><p className="text-slate-500">PJ</p></div>
                  <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-lime-400">{p.pg}</p><p className="text-slate-500">Ganados</p></div>
                  <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-rose-400">{p.pp}</p><p className="text-slate-500">Perdidos</p></div>
                  <div className="rounded-lg bg-slate-950/70 p-2"><p className="font-display text-base font-black text-amber-300">{p.racha || 0}🔥</p><p className="text-slate-500">Racha</p></div>
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-400"><span>Victorias</span><span className="text-white">{rendimiento}%</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-lime-400" style={{ width: `${rendimiento}%` }} /></div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-950/70 px-3 py-2"><span className="text-slate-500">Sets </span><span className="font-bold text-white">{p.sets_favor}-{p.sets_contra}</span> <span className={difSets >= 0 ? "text-lime-400" : "text-rose-400"}>({difSets > 0 ? "+" : ""}{difSets})</span></div>
                  <div className="rounded-lg bg-slate-950/70 px-3 py-2"><span className="text-slate-500">Games </span><span className="font-bold text-white">{p.games_favor}-{p.games_contra}</span> <span className={difGames >= 0 ? "text-lime-400" : "text-rose-400"}>({difGames > 0 ? "+" : ""}{difGames})</span></div>
                </div>
              </div>
              <div className="mt-3 space-y-2 border-t border-slate-800 px-5 py-4 text-xs">
                <div className="flex items-center gap-2"><span className="w-24 shrink-0 font-bold text-slate-500">Últimos</span>{forma.length ? forma.map((m) => { const gano = m.ganador === p.id; return <span key={m.id} title={`${gano ? "Ganó" : "Perdió"} vs ${nombrePorId(m.pareja_a === p.id ? m.pareja_b : m.pareja_a)} · ${m.sets.map((s) => m.pareja_a === p.id ? `${s.games_a}-${s.games_b}` : `${s.games_b}-${s.games_a}`).join(" ")}`} className={`flex h-6 w-6 items-center justify-center rounded-md text-[10px] font-black ${gano ? "bg-lime-400 text-slate-950" : "bg-rose-500/80 text-white"}`}>{gano ? "G" : "P"}</span>; }) : <span className="text-slate-500">Sin partidos jugados</span>}</div>
                <div className="flex items-start gap-2"><span className="w-24 shrink-0 font-bold text-slate-500">{enJuego ? "Jugando" : "Próximo"}</span>{(enJuego || proximo) ? (() => { const m = (enJuego || proximo)!; return <span className="text-slate-200">vs <strong className="text-white">{nombrePorId(m.pareja_a === p.id ? m.pareja_b : m.pareja_a)}</strong><span className="block text-slate-500"><Clock size={11} className="inline" /> {fmtFecha(m.horario)} · <MapPin size={11} className="inline" /> {m.cancha || "Sin cancha"}</span></span>; })() : <span className="text-slate-500">Sin partidos pendientes</span>}</div>
              </div>
            </Card>
          );
        })}
      </div>
      {parejas.length === 0 && <Empty icon={<Users size={28} />} title="Sin parejas" desc="Primero agregá jugadores al torneo y después armá las parejas." action={<button onClick={() => setOpen(true)} className="rounded-full bg-lime-400 px-5 py-2.5 text-sm font-black text-slate-950">Crear pareja</button>} />}
      {libres.length > 0 && <p className="text-xs text-slate-500">Sin pareja: {libres.map((j) => nombreMostrar(j)).join(", ")}</p>}
      <Modal open={open} onClose={() => setOpen(false)} title="Nueva pareja">
        {torneo.jugadores.length > 0 && libres.length === 0 && <p role="alert" className="mb-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-xs text-amber-200">Todos los jugadores de este torneo ya tienen pareja. Para sumar una pareja nueva, primero agregá más jugadores o quitá una pareja existente. Los jugadores pueden tener pareja en otro torneo.</p>}
        <div className="grid grid-cols-2 gap-4">
          <div><label className={labelCls}>Jugador 1</label><select className={inputCls} value={j1} onChange={(e) => setJ1(e.target.value)}><option value="">Elegir…</option>{libres.filter((j) => !j2 || nombreMostrar(j) !== j2).map((j) => <option key={j.id} value={nombreMostrar(j)}>{nombreMostrar(j)}</option>)}</select></div>
          <div><label className={labelCls}>Jugador 2</label><select className={inputCls} value={j2} onChange={(e) => setJ2(e.target.value)}><option value="">Elegir…</option>{libres.filter((j) => !j1 || nombreMostrar(j) !== j1).map((j) => <option key={j.id} value={nombreMostrar(j)}>{nombreMostrar(j)}</option>)}</select></div>
        </div>
        <button onClick={crear} className="mt-5 w-full rounded-full bg-lime-400 py-3 text-sm font-black text-slate-950 hover:bg-lime-300">Crear pareja</button>
      </Modal>
    </div>
  );
}

// ================= PARTIDOS =================
export function PartidosView({ data, setData, torneo }: { data: AppData; setData: SetData; torneo: Torneo }) {
  const [edit, setEdit] = useState<Partido | null>(null);
  const [open, setOpen] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [nf, setNf] = useState({ a: "", b: "", horario: "", cancha: "Cancha 1", mejor_de: torneo.configuracion.mejor_de || 3 });
  const urlTanteador = obtenerUrlTanteador(data, torneo);
  const parejas = recalcular(torneo);
  const nombre = (id: string) => parejas.find((p) => p.id === id)?.nombre || id || "A definir";
  const partidos = [...torneo.partidos].sort((a, b) => (a.horario || "9999").localeCompare(b.horario || "9999"));

  const generar = () => {
    if (torneo.formato === "eliminatoria") {
      updateTorneo(setData, torneo.id, (t) => crearCuadro(t, undefined, t.configuracion.byes_modo === "sorteo" ? "sorteo" : "automatico", t.configuracion.mejor_de || 3));
      return;
    }
    const fixture = generarFixture(parejas).map((p) => ({ ...p, mejor_de: torneo.configuracion.mejor_de || 3 }));
    updateTorneo(setData, torneo.id, (t) => ({ ...t, partidos: [...t.partidos, ...fixture.map((p) => ({ ...p, id: uid("partido") }))] }));
  };
  const guardarEdit = (p: Partido) => {
    const anterior = torneo.partidos.find((x) => x.id === p.id);
    setEdit(null);
    void guardarPartidoConTanteador(setData, torneo, anterior, p, (res) => {
      setNotice({ text: res.mensaje, error: res.estado === "error" });
    }, urlTanteador);
  };
  const ponerEnJuego = async (p: Partido) => {
    setSyncingId(p.id);
    await guardarPartidoConTanteador(setData, torneo, p, { ...p, estado: "en_juego" }, (res) => {
      setNotice({ text: res.mensaje, error: res.estado === "error" });
    }, urlTanteador);
    setSyncingId(null);
  };
  const toggleInvertir = async (p: Partido) => {
    setSyncingId(p.id);
    const siguiente = { ...p, invertir_tanteador: !p.invertir_tanteador };
    await guardarPartidoConTanteador(setData, torneo, p, siguiente, (res) => {
      setNotice({ text: res.mensaje, error: res.estado === "error" });
    }, urlTanteador);
    setSyncingId(null);
  };
  const reenviarTanteador = async (p: Partido) => {
    setSyncingId(p.id);
    const res = await sincronizarPartidoTanteador(torneo, p, urlTanteador);
    updateTorneo(setData, torneo.id, (t) => ({
      ...t,
      partidos: t.partidos.map((x) => (x.id === p.id ? { ...x, tanteador_estado: res.estado, tanteador_mensaje: res.mensaje } : x)),
    }));
    setNotice({ text: res.mensaje, error: res.estado === "error" });
    setSyncingId(null);
  };
  const cargarAutoTanteador = async (p: Partido) => {
    setSyncingId(p.id);
    const res = await leerResultadoTanteador(torneo, p, urlTanteador);
    setSyncingId(null);
    if (!res.ok) {
      setNotice({ text: res.mensaje, error: true });
      return;
    }
    const setsA = res.sets.filter((s) => s.games_a > s.games_b).length;
    const setsB = res.sets.filter((s) => s.games_b > s.games_a).length;
    if (setsA === setsB) {
      setNotice({ text: "El tanteador tiene sets empatados, todavía no hay ganador.", error: true });
      return;
    }
    const necesario = Math.floor((p.mejor_de || 1) / 2) + 1;
    if (Math.max(setsA, setsB) < necesario) {
      setNotice({ text: `El tanteador tiene ${Math.max(setsA, setsB)} set(s), pero el partido es al mejor de ${p.mejor_de} (necesita ${necesario}).`, error: true });
      return;
    }
    const resumen = res.sets.map((s) => `${s.games_a}-${s.games_b}`).join(", ");
    const aviso = res.matchOver ? "" : "⚠️ El tanteador NO marca el partido como finalizado.\n\n";
    if (!confirm(`${aviso}Se cargará el resultado desde el tanteador (Cancha ${res.court}): ${resumen}. ¿Confirmar?`)) return;
    updateTorneo(setData, torneo.id, (t) => guardarPartido(t, { ...p, sets: res.sets, estado: "finalizado" }));
    setNotice({ text: `Resultado importado del tanteador (Cancha ${res.court}): ${resumen}.` });
  };
  const resetTanteador = async (p: Partido) => {
    if (!confirm(`¿Reiniciar el tanteador de ${p.cancha || "esta cancha"} a 0?`)) return;
    setSyncingId(p.id);
    const res = await reiniciarTanteadorCancha(torneo, p, urlTanteador);
    setSyncingId(null);
    setNotice({ text: res.mensaje, error: !res.ok });
  };
  const crear = () => {
    if (!nf.a || !nf.b) return;
    const p: Partido = { id: uid("partido"), pareja_a: nf.a, pareja_b: nf.b, horario: nf.horario, cancha: nf.cancha, mejor_de: nf.mejor_de, sets: [], ganador: null, estado: "pendiente", fase: "liga", invertir_tanteador: false };
    updateTorneo(setData, torneo.id, (t) => ({ ...t, partidos: [...t.partidos, p] })); setOpen(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Partidos & Fixture</h2><p className="text-sm text-slate-400">Al poner un partido <strong className="text-amber-300">En juego</strong> se envían automáticamente los nombres al tanteador (<span className="font-mono2">POST /api/state</span>).</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={generar} disabled={parejas.length < 2} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-slate-200 disabled:opacity-40"><Shuffle size={16} /> {torneo.formato === "eliminatoria" ? "Generar cuadro" : "Generar fixture"}</button>
          <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300"><Plus size={16} /> Nuevo partido</button>
        </div>
      </div>

      {notice && (
        <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>
          {notice.error ? <AlertCircle size={16} /> : <Radio size={16} />} {notice.text}
        </p>
      )}

      <div className="space-y-3">
        {partidos.map((p) => (
          <Card key={p.id} className={`p-4 ${p.estado === "en_juego" ? "border-amber-400/40 bg-amber-400/5" : ""}`}>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-[150px] flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1"><Clock size={12} /> {fmtFecha(p.horario)}</span>
                  <span className="inline-flex items-center gap-1"><MapPin size={12} /> {p.cancha || "Sin cancha"}</span>
                  <span>Mejor de {p.mejor_de}</span>
                  {p.estado === "finalizado" && <Badge color="#a3e635" text="#0b1220"><CheckCircle2 size={12} /> Finalizado</Badge>}
                  {p.estado === "en_juego" && <Badge color="#fbbf24" text="#0b1220">● En juego</Badge>}
                  {p.estado === "pendiente" && <Badge><Circle size={12} /> Pendiente</Badge>}
                  {p.invertir_tanteador && <Badge color="#38bdf8" text="#0b1220">Lados invertidos</Badge>}
                  {p.estado === "en_juego" && p.tanteador_estado === "enviado" && <Badge color="#a3e635" text="#0b1220"><Radio size={12} /> Tanteador OK</Badge>}
                  {p.estado === "en_juego" && p.tanteador_estado === "simulado" && <Badge color="#334155" text="#fde68a">Tanteador: modo local</Badge>}
                  {p.estado === "en_juego" && p.tanteador_estado === "error" && <Badge color="#fb7185" text="#0b1220">Tanteador: sin cancha/error</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={`font-bold ${p.ganador === p.pareja_a ? "text-lime-400" : "text-white"}`}>{nombre(p.pareja_a)}</span>
                  <span className="rounded-lg bg-slate-950 px-2.5 py-1 font-mono2 text-sm font-bold text-white">{p.sets.length ? p.sets.map((s) => `${s.games_a}-${s.games_b}`).join("  ") : "—"}</span>
                  <span className={`font-bold ${p.ganador === p.pareja_b ? "text-lime-400" : "text-white"}`}>{nombre(p.pareja_b)}</span>
                </div>
                {p.estado === "en_juego" && p.tanteador_mensaje && (
                  <p className="mt-1.5 text-[11px] text-slate-400">{p.tanteador_mensaje}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {p.estado === "pendiente" && (
                  <button onClick={() => void ponerEnJuego(p)} disabled={syncingId === p.id} className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:bg-amber-300 disabled:opacity-40">
                    <Play size={13} /> {syncingId === p.id ? "Enviando…" : "Poner en juego"}
                  </button>
                )}
                {p.estado === "en_juego" && (
                  <>
                    <button onClick={() => void cargarAutoTanteador(p)} disabled={syncingId === p.id} title="Importar resultado desde el tanteador" className="inline-flex items-center gap-1 rounded-full bg-lime-400/15 px-3 py-2 text-xs font-bold text-lime-300 hover:bg-lime-400/25 disabled:opacity-40">
                      <Download size={13} /> Auto
                    </button>
                    <button onClick={() => void toggleInvertir(p)} disabled={syncingId === p.id} title="Intercambiar lados t1 / t2 en el tanteador" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-slate-700 disabled:opacity-40">
                      <ArrowLeftRight size={13} /> {p.invertir_tanteador ? "Normal" : "Invertir"}
                    </button>
                    <button onClick={() => void reenviarTanteador(p)} disabled={syncingId === p.id} title="Reenviar nombres al tanteador" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700 disabled:opacity-40">
                      <RefreshCw size={13} /> Reenviar
                    </button>
                    <button onClick={() => void resetTanteador(p)} disabled={syncingId === p.id} title="Reiniciar marcador de la cancha a 0" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-40">
                      <RotateCcw size={13} /> Reset
                    </button>
                  </>
                )}
                <button onClick={() => setEdit({ ...p, sets: p.sets.length ? [...p.sets] : [{ set: 1, games_a: 0, games_b: 0 }] })} className="rounded-full bg-slate-800 px-4 py-2 text-xs font-bold text-white hover:bg-slate-700">Cargar resultado</button>
                <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, partidos: t.partidos.filter((x) => x.id !== p.id) }))} className="rounded-full bg-slate-800 px-3 py-2 text-rose-400 hover:bg-slate-700"><Trash2 size={14} /></button>
              </div>
            </div>
          </Card>
        ))}
        {partidos.length === 0 && <Empty icon={<Swords size={28} />} title="Sin partidos" desc="Generá el fixture todos contra todos o cargá un partido manualmente." action={<button onClick={generar} className="rounded-full bg-lime-400 px-5 py-2.5 text-sm font-black text-slate-950">{torneo.formato === "eliminatoria" ? "Generar cuadro" : "Generar fixture"}</button>} />}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Nuevo partido">
        <div className="grid grid-cols-2 gap-4">
          <div><label className={labelCls}>Pareja A</label><select className={inputCls} value={nf.a} onChange={(e) => setNf({ ...nf, a: e.target.value })}><option value="">Elegir…</option>{parejas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
          <div><label className={labelCls}>Pareja B</label><select className={inputCls} value={nf.b} onChange={(e) => setNf({ ...nf, b: e.target.value })}><option value="">Elegir…</option>{parejas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
          <div><label className={labelCls}>Fecha y hora</label><input type="datetime-local" className={inputCls} value={nf.horario} onChange={(e) => setNf({ ...nf, horario: e.target.value })} /></div>
          <div><label className={labelCls}>Cancha</label><input className={inputCls} value={nf.cancha} onChange={(e) => setNf({ ...nf, cancha: e.target.value })} /></div>
        </div>
        <button onClick={crear} className="mt-5 w-full rounded-full bg-lime-400 py-3 text-sm font-black text-slate-950 hover:bg-lime-300">Crear partido</button>
      </Modal>

      {edit && <MatchEditor partido={edit} torneo={torneo} onClose={() => setEdit(null)} onSave={guardarEdit} />}
    </div>
  );
}

// ================= TABLA =================
export function TablaView({ torneo, data }: { torneo: Torneo; data?: AppData }) {
  const [descargando, setDescargando] = useState(false);
  const tabla = tablaOrdenada(recalcular(torneo));
  const porZonas = (torneo.formato === "zonas" || torneo.formato === "zonas_eliminatoria") && torneo.zonas.length > 0;
  const jugadores = jugadoresDe(torneo, data?.jugadores_catalogo);
  const descargarImagen = async () => {
    setDescargando(true);
    try { await descargarTablaPNG(torneo, tabla, jugadores, data?.club); } finally { setDescargando(false); }
  };
  // Formato Americano: tabla individual y quiénes juegan en cada ronda.
  if (torneo.formato === "americano") return <AmericanoTorneo torneo={torneo} />;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Tabla de posiciones</h2><p className="text-sm text-slate-400">{torneo.nombre} · Desempate: puntos → diferencia de sets → diferencia de games.</p></div>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-slate-200"><Printer size={15} /> Imprimir</button>
          <button onClick={() => void descargarImagen()} disabled={descargando || !tabla.length} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40"><ImageIcon size={15} /> {descargando ? "Generando…" : "Descargar imagen (PNG)"}</button>
          <button onClick={() => descargarTablaCSV(torneo, tabla)} disabled={!tabla.length} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40"><Download size={15} /> Descargar Excel (CSV)</button>
        </div>
      </div>
      <div className="hidden print:block"><h1 style={{ fontSize: 24, fontWeight: 900 }}>{data?.club?.titulo || "VISOR"} · Tabla de posiciones</h1><p>{torneo.nombre} · {new Date().toLocaleDateString("es-AR")}</p></div>
      {porZonas && (
        <div className="grid gap-4 xl:grid-cols-2">
          {torneo.zonas.map((z) => {
            const filas = tablaZona(torneo, z);
            return (
              <Card key={z.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-4">
                  <h3 className="font-display text-lg font-black text-white">{z.nombre || "Zona"}</h3>
                  <span className="text-xs font-bold text-slate-400">{filas.length} parejas{z.clasifican ? ` · clasifican ${z.clasifican}` : ""}</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Pareja</th><th className="px-3 py-3 text-center">PJ</th><th className="px-3 py-3 text-center">PG</th><th className="px-3 py-3 text-center">PP</th><th className="px-3 py-3 text-center">Sets</th><th className="px-4 py-3 text-center">Pts</th></tr></thead>
                    <tbody>
                      {filas.map((p, i) => (
                        <tr key={p.id} className={`border-t border-slate-800 ${i === 0 ? "bg-lime-400/10" : ""}`}>
                          <td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${i === 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span></td>
                          <td className="px-4 py-3"><div className="flex items-center gap-2"><ParejaFotos jugadores={jugadores} pareja={p} size={34} /><span className="font-bold text-white">{p.nombre}</span>{z.clasifican && i < z.clasifican && <span className="rounded-full bg-lime-400/15 px-2 py-0.5 text-[10px] font-bold text-lime-300">Clasifica</span>}</div></td>
                          <td className="px-3 py-3 text-center text-slate-300">{p.pj}</td>
                          <td className="px-3 py-3 text-center font-bold text-lime-400">{p.pg}</td>
                          <td className="px-3 py-3 text-center text-rose-400">{p.pp}</td>
                          <td className="px-3 py-3 text-center text-slate-300">{p.sets_favor}-{p.sets_contra}</td>
                          <td className="px-4 py-3 text-center font-display text-lg font-black text-white">{p.puntos}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {filas.length === 0 && <p className="p-5 text-sm text-slate-400">Sin resultados en esta zona todavía.</p>}
              </Card>
            );
          })}
        </div>
      )}
      <Card className={`overflow-hidden ${porZonas ? "hidden" : ""}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead><tr className="bg-slate-950 text-left text-xs uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Pareja</th><th className="px-4 py-3 text-center">PJ</th><th className="px-4 py-3 text-center">PG</th><th className="px-4 py-3 text-center">PP</th><th className="px-4 py-3 text-center">Sets</th><th className="px-4 py-3 text-center">Games</th><th className="px-4 py-3 text-center">Dif. Sets</th><th className="px-4 py-3 text-center">Dif. Games</th><th className="px-4 py-3 text-center">Pts</th></tr></thead>
            <tbody>
              {tabla.map((p, i) => (
                <tr key={p.id} className={`border-t border-slate-800 ${i === 0 ? "bg-lime-400/10" : ""}`}>
                  <td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${i === 0 ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span></td>
                  <td className="px-4 py-3"><div className="flex items-center gap-3"><ParejaFotos jugadores={jugadores} pareja={p} size={40} /><span className="font-bold text-white">{p.nombre} {i === 0 && <Crown size={14} className="inline text-amber-400" />}</span></div></td>
                  <td className="px-4 py-3 text-center text-slate-300">{p.pj}</td><td className="px-4 py-3 text-center font-bold text-lime-400">{p.pg}</td><td className="px-4 py-3 text-center text-rose-400">{p.pp}</td>
                  <td className="px-4 py-3 text-center text-slate-300">{p.sets_favor}-{p.sets_contra}</td><td className="px-4 py-3 text-center text-slate-300">{p.games_favor}-{p.games_contra}</td>
                  <td className="px-4 py-3 text-center text-slate-300">{p.sets_favor - p.sets_contra > 0 ? "+" : ""}{p.sets_favor - p.sets_contra}</td><td className="px-4 py-3 text-center text-slate-300">{p.games_favor - p.games_contra > 0 ? "+" : ""}{p.games_favor - p.games_contra}</td>
                  <td className="px-4 py-3 text-center"><span className="font-display text-lg font-black text-white">{p.puntos}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tabla.length === 0 && <div className="p-8"><Empty icon={<ListOrdered size={28} />} title="Sin parejas" desc="Armá parejas y cargá partidos finalizados para ver la tabla." /></div>}
      </Card>
      <p className="text-xs text-slate-500">Sistema de puntos activo: <strong className="text-slate-300">{SISTEMA_LABEL[torneo.configuracion.sistema_puntos]}</strong> — se cambia en Configuración.</p>
    </div>
  );
}

// ================= BRACKET =================
export function BracketView({ setData, torneo }: { setData: SetData; torneo: Torneo }) {
  const [edit, setEdit] = useState<Partido | null>(null);
  const parejas = recalcular(torneo);
  const tabla = tablaOrdenada(parejas);
  const bracket = torneo.bracket;
  const nombre = (id: string | null) => (id ? parejas.find((p) => p.id === id)?.nombre || id : "BYE / A definir");
  const generar = () => {
    if (bracket && !confirm("¿Regenerar el cuadro? Se reemplazarán los cruces anteriores.")) return;
    updateTorneo(setData, torneo.id, (t) => crearCuadro(t, undefined, t.configuracion.byes_modo === "sorteo" ? "sorteo" : "automatico", t.configuracion.mejor_de || 3));
  };
  const rondas = bracket ? [...new Set(bracket.cruces.map((c) => c.ronda))].sort((a, b) => a - b) : [];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Cuadro eliminatorio</h2><p className="text-sm text-slate-400">Siembra automática por posición en la tabla, byes y avance de ganadores. Los cruces futuros esperan el resultado de la ronda anterior.</p></div>
        <div className="flex gap-2"><button onClick={generar} disabled={parejas.length < 2} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40"><GitBranch size={16} /> Generar bracket ({parejas.length} parejas)</button><button onClick={() => window.print()} className="rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white"><Printer size={16} /></button></div>
      </div>
      {!bracket && <Empty icon={<GitBranch size={28} />} title="Sin bracket" desc="Generá el cuadro eliminatorio a partir de la tabla actual. Se completa a la próxima potencia de 2." />}
      {bracket && <div className="overflow-x-auto pb-4"><div className="flex min-w-[900px] gap-6">{rondas.map((r) => <div key={r} className="flex-1"><p className="mb-3 text-center font-display text-sm font-black uppercase tracking-widest text-lime-400">{bracket.cruces.find((c) => c.ronda === r)?.ronda_nombre}</p><div className="flex flex-col justify-around gap-4" style={{ minHeight: 320 }}>{bracket.cruces.filter((c) => c.ronda === r).map((c) => { const p = torneo.partidos.find((p) => p.id === c.partido_id || p.cruce_id === c.id); return <Card key={c.id} className="p-3"><div className={`rounded-xl px-3 py-2.5 ${c.ganador && c.ganador === c.pareja_a ? "bg-lime-400/15" : "bg-slate-950/60"}`}><p className="text-sm font-bold text-white">{nombre(c.pareja_a)}</p><p className="text-[10px] text-slate-500">{c.origen_a}</p></div><div className="my-1 text-center text-[10px] font-black tracking-widest text-slate-500">VS</div><div className={`rounded-xl px-3 py-2.5 ${c.ganador && c.ganador === c.pareja_b ? "bg-lime-400/15" : "bg-slate-950/60"}`}><p className="text-sm font-bold text-white">{nombre(c.pareja_b)}</p><p className="text-[10px] text-slate-500">{c.origen_b}</p></div>{c.bye ? <p className="mt-2 text-center text-[10px] font-bold text-amber-400">BYE — pasa directo</p> : p && c.pareja_a && c.pareja_b && <button onClick={() => setEdit(p)} className="mt-3 w-full rounded-full bg-slate-800 py-2 text-xs font-bold text-white hover:bg-slate-700">{p.estado === "finalizado" ? p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "Cargar resultado"}</button>}</Card>; })}</div></div>)}</div></div>}
      <Card className="p-4 text-xs text-slate-400">Orden de siembra actual: {tabla.map((p, i) => `${i + 1}. ${p.nombre}`).join(" · ") || "—"}</Card>
      {edit && <MatchEditor torneo={torneo} partido={edit} onClose={() => setEdit(null)} onSave={(p) => { const ant = torneo.partidos.find((x) => x.id === p.id); void guardarPartidoConTanteador(setData, torneo, ant, p); }} />}
    </div>
  );
}

// ================= ESTADÍSTICAS =================
export function StatsView({ torneo }: { torneo: Torneo }) {
  const parejas = recalcular(torneo);
  const totalSets = parejas.reduce((s, p) => s + p.sets_favor, 0);
  const totalGames = parejas.reduce((s, p) => s + p.games_favor, 0);
  const mejorAtaque = [...parejas].sort((a, b) => b.games_favor - a.games_favor)[0];
  const mejorDefensa = [...parejas].sort((a, b) => a.games_contra - b.games_contra)[0];
  const winRate = (p: Pareja) => (p.pj ? Math.round((p.pg / p.pj) * 100) : 0);
  return (
    <div className="space-y-5">
      <div><h2 className="font-display text-2xl font-black text-white">Estadísticas</h2><p className="text-sm text-slate-400">Equivalente a <span className="font-mono2">estadisticas.py</span>: rachas, win-rate, ataque y defensa por pareja.</p></div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Sets disputados" value={totalSets} accent="#38bdf8" />
        <StatCard label="Games disputados" value={totalGames} accent="#fbbf24" />
        <StatCard label="Mejor ataque" value={mejorAtaque?.nombre.split(" / ")[0] || "—"} sub={`${mejorAtaque?.games_favor || 0} games a favor`} accent="#a3e635" />
        <StatCard label="Mejor defensa" value={mejorDefensa?.nombre.split(" / ")[0] || "—"} sub={`${mejorDefensa?.games_contra || 0} games en contra`} accent="#fb7185" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {parejas.map((p) => (
          <Card key={p.id} className="p-5">
            <div className="flex items-center gap-3"><Avatar nombre={p.jugador1} size={40} /><Avatar nombre={p.jugador2} size={40} /><div><p className="font-bold text-white">{p.nombre}</p><p className="text-xs text-slate-400">{p.pg} ganados · {p.pp} perdidos</p></div><span className="ml-auto font-display text-2xl font-black text-lime-400">{winRate(p)}%</span></div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-lime-400" style={{ width: `${winRate(p)}%` }} /></div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Badge color="#1e293b"><Flame size={12} /> Racha {p.racha || 0}</Badge>
              <Badge color="#1e293b">Sets {p.sets_favor}-{p.sets_contra}</Badge>
              <Badge color="#1e293b">Games {p.games_favor}-{p.games_contra}</Badge>
              <Badge color="#1e293b">{p.puntos} pts</Badge>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ================= HORARIOS =================
export function HorariosView({ torneo }: { torneo: Torneo }) {
  const parejas = recalcular(torneo);
  const nombre = (id: string) => parejas.find((p) => p.id === id)?.nombre || id;
  const partidos = [...torneo.partidos].sort((a, b) => (a.horario || "9999").localeCompare(b.horario || "9999"));
  const dias = [...new Set(partidos.map((p) => fmtDia(p.horario)))];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Horarios</h2><p className="text-sm text-slate-400">Equivalente a <span className="font-mono2">horarios.html</span> — grilla por día y cancha, lista para imprimir.</p></div>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-slate-200"><Printer size={16} /> Imprimir</button>
      </div>
      {dias.map((dia) => (
        <Card key={dia} className="p-5">
          <h3 className="mb-4 font-display font-bold capitalize text-white">{dia}</h3>
          <div className="space-y-2">
            {partidos.filter((p) => fmtDia(p.horario) === dia).map((p) => (
              <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950/60 px-4 py-3">
                <span className="rounded-lg bg-lime-400 px-2.5 py-1 font-mono2 text-sm font-bold text-slate-950">{fmtHora(p.horario)}</span>
                <span className="flex-1 text-sm font-bold text-white">{nombre(p.pareja_a)} <span className="text-lime-400">vs</span> {nombre(p.pareja_b)}</span>
                <span className="inline-flex items-center gap-1 text-xs text-slate-400"><MapPin size={12} /> {p.cancha || "—"}</span>
                {p.estado === "finalizado" && <span className="font-mono2 text-xs font-bold text-lime-400">{p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" ")}</span>}
                {p.estado === "en_juego" && <Badge color="#fbbf24" text="#0b1220">En juego</Badge>}
              </div>
            ))}
          </div>
        </Card>
      ))}
      {partidos.length === 0 && <Empty icon={<CalendarDays size={28} />} title="Sin horarios" desc="Cargá partidos con fecha y hora para ver la grilla." />}
    </div>
  );
}

// ================= AMISTOSOS =================
export function AmistososView({ setData, torneo }: { setData: SetData; torneo: Torneo }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ titulo: "", fecha: "", cancha: "Cancha 1", jugadores: "" });
  const lista = torneo.amistosos || [];
  const crear = () => {
    if (!f.titulo.trim()) return;
    const a = { id: uid("am"), titulo: f.titulo, fecha: f.fecha, cancha: f.cancha, jugadores: f.jugadores.split(",").map((x) => x.trim()).filter(Boolean), estado: "pendiente" };
    updateTorneo(setData, torneo.id, (t) => ({ ...t, amistosos: [...(t.amistosos || []), a] })); setOpen(false);
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-2xl font-black text-white">Amistosos</h2><p className="text-sm text-slate-400">Equivalente al torneo fantasma <span className="font-mono2">torneo_amistosos_globales</span> de database.py — partidos fuera del torneo oficial.</p></div>
        <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300"><Plus size={16} /> Nuevo amistoso</button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {lista.map((a: any) => (
          <Card key={a.id} className="p-5">
            <div className="flex items-start justify-between"><h3 className="font-display font-bold text-white">{a.titulo}</h3><Badge color={a.estado === "confirmado" ? "#a3e635" : "#fbbf24"} text="#0b1220">{a.estado}</Badge></div>
            <p className="mt-2 text-xs text-slate-400">{fmtFecha(a.fecha)} · {a.cancha}</p>
            <div className="mt-3 flex flex-wrap gap-2">{(a.jugadores || []).map((j: string) => <span key={j} className="rounded-full bg-slate-800 px-3 py-1 text-xs font-bold text-slate-200">{j}</span>)}</div>
            <div className="mt-4 flex gap-2">
              <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, amistosos: (t.amistosos || []).map((x: any) => (x.id === a.id ? { ...x, estado: x.estado === "confirmado" ? "pendiente" : "confirmado" } : x)) }))} className="flex-1 rounded-full bg-slate-800 py-2 text-xs font-bold text-white hover:bg-slate-700">{a.estado === "confirmado" ? "Desconfirmar" : "Confirmar"}</button>
              <button onClick={() => updateTorneo(setData, torneo.id, (t) => ({ ...t, amistosos: (t.amistosos || []).filter((x: any) => x.id !== a.id) }))} className="rounded-full bg-slate-800 px-3 py-2 text-rose-400 hover:bg-slate-700"><Trash2 size={14} /></button>
            </div>
          </Card>
        ))}
      </div>
      {lista.length === 0 && <Empty icon={<Sparkles size={28} />} title="Sin amistosos" desc="Organizá partidos amistosos fuera del torneo oficial." />}
      <Modal open={open} onClose={() => setOpen(false)} title="Nuevo amistoso">
        <div className="space-y-4">
          <div><label className={labelCls}>Título</label><input className={inputCls} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Amistoso sábado" /></div>
          <div className="grid grid-cols-2 gap-4"><div><label className={labelCls}>Fecha y hora</label><input type="datetime-local" className={inputCls} value={f.fecha} onChange={(e) => setF({ ...f, fecha: e.target.value })} /></div><div><label className={labelCls}>Cancha</label><input className={inputCls} value={f.cancha} onChange={(e) => setF({ ...f, cancha: e.target.value })} /></div></div>
          <div><label className={labelCls}>Jugadores (separados por coma)</label><input className={inputCls} value={f.jugadores} onChange={(e) => setF({ ...f, jugadores: e.target.value })} placeholder="Gaby, Caro, Thiara, Eli" /></div>
        </div>
        <button onClick={crear} className="mt-5 w-full rounded-full bg-lime-400 py-3 text-sm font-black text-slate-950 hover:bg-lime-300">Crear amistoso</button>
      </Modal>
    </div>
  );
}



export const NAV_ICONS = { dashboard: <TrendingUp size={18} />, torneos: <Trophy size={18} />, jugadores: <Users size={18} />, parejas: <Layers size={18} />, partidos: <Swords size={18} />, tabla: <ListOrdered size={18} />, bracket: <GitBranch size={18} />, estadisticas: <BarChart3 size={18} />, horarios: <CalendarDays size={18} />, amistosos: <Sparkles size={18} />, config: <Settings size={18} /> };
export { Award, Medal, Filter, ChevronRight, Play, Eye };
