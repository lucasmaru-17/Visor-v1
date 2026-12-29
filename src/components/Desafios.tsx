import { Archive } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight, CalendarDays, CheckCircle2, Clock, Download, Eye, MapPin, Pencil, Play, Plus, Radio, RefreshCw, RotateCcw, Save,
  Send, Swords, Trash2, Users, X, AlertCircle, BarChart3,
} from "lucide-react";
import type { AppData, Desafio, SetScore, Torneo } from "../lib/logic";
import { CATEGORIAS_JUGADOR, uid } from "../lib/logic";
import { canchasDisponibles, enviarAlTanteador, estadisticasDesafios, nombreJugador, parejasGlobales, parejasDesdeJugadores } from "../lib/desafios";
import { actualizarUrlTanteadorGlobal, leerResultadoTanteadorCancha, obtenerUrlTanteador, reiniciarTanteadorPorCancha } from "../lib/tanteador";
import { fechaKey } from "../lib/competition";
import { nombreCompleto, normalizarJugador } from "../lib/players";
import { Badge, Card, Empty, Modal, StatCard, inputCls, labelCls } from "./ui";
import ArmarPartido from "./ArmarPartido";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";
const NIVELES = ["Libre", ...CATEGORIAS_JUGADOR];

/** Selector de jugador con buscador: escribe parte del nombre y la lista se filtra. */
function SelectorJugadorDesafio({ label, id, value, onChange, catalogo }: {
  label: string; id: string; value: string; onChange: (v: string) => void; catalogo: ReturnType<typeof normalizarJugador>[];
}) {
  const [q, setQ] = useState("");
  const bus = q.trim().toLowerCase();
  const opciones = bus ? catalogo.filter((j) => nombreCompleto(j).toLowerCase().includes(bus)) : catalogo;
  const elegido = catalogo.find((j) => j.id === value);
  return (
    <div>
      <label className={labelCls} htmlFor={id}>{label}</label>
      <input
        value={elegido ? nombreCompleto(elegido) : q}
        onChange={(e) => { setQ(e.target.value); if (value) onChange(""); }}
        onFocus={(e) => e.target.select()}
        onBlur={(e) => {
          const txt = e.target.value.trim().toLowerCase();
          if (!txt) return;
          const exacto = catalogo.find((j) => nombreCompleto(j).toLowerCase() === txt);
          if (exacto) { onChange(exacto.id); setQ(""); }
        }}
        placeholder={`Buscar ${label.toLowerCase()}…`}
        className={inputCls}
        list={`${id}-opciones`}
        autoComplete="off"
      />
      <datalist id={`${id}-opciones`}>
        {opciones.slice(0, 60).map((j) => <option key={j.id} value={nombreCompleto(j)} />)}
      </datalist>
      {!elegido && bus && opciones.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {opciones.slice(0, 5).map((j) => (
            <button key={j.id} type="button" onClick={() => { onChange(j.id); setQ(""); }} className="rounded-full bg-slate-800 px-3 py-1.5 text-xs font-bold text-lime-300 hover:bg-slate-700">
              {nombreCompleto(j)}
            </button>
          ))}
          {opciones.length > 5 && <span className="px-2 py-1.5 text-[11px] text-slate-500">+{opciones.length - 5} más…</span>}
        </div>
      )}
      {/* select oculto de respaldo para compatibilidad */}
      <select id={id} aria-hidden tabIndex={-1} className="hidden" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Elegir…</option>
        {catalogo.map((j) => <option key={j.id} value={j.id}>{nombreCompleto(j)}</option>)}
      </select>
    </div>
  );
}

function hoy() { return fechaKey(); }
function ahora() { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; }
function resultadoTexto(d: Desafio) { return d.sets.length ? d.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "Sin marcador"; }
function tanteadorBadge(d: Desafio) {
  if (d.tanteadorEstado === "enviado") return <Badge color="#a3e635" text="#0b1220"><Radio size={12} /> Tanteador activo</Badge>;
  if (d.tanteadorEstado === "simulado") return <Badge color="#fbbf24" text="#0b1220">Modo local</Badge>;
  if (d.tanteadorEstado === "error") return <Badge color="#fb7185" text="#0b1220">Sin conexión</Badge>;
  return <Badge>Sin enviar</Badge>;
}

export default function DesafiosView({ data, setData, torneo }: { data: AppData; setData: SetData; torneo?: Torneo }) {
  const [modo, setModo] = useState<"parejas" | "individuales" | "armar">("armar");
  const [parejaAId, setParejaAId] = useState("");
  const [parejaBId, setParejaBId] = useState("");
  const [jA1, setJA1] = useState(""); const [jA2, setJA2] = useState(""); const [jB1, setJB1] = useState(""); const [jB2, setJB2] = useState("");
  const [nivel, setNivel] = useState("Libre");
  const [fecha, setFecha] = useState(hoy());
  const [hora, setHora] = useState(ahora());
  const [cancha, setCancha] = useState("");
  const [invertido, setInvertido] = useState(false);
  const [mostrarTV, setMostrarTV] = useState(false);
  const urlGlobal = obtenerUrlTanteador(data, torneo);
  const [tanteadorUrl, setTanteadorUrl] = useState(urlGlobal);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { setTanteadorUrl(urlGlobal); }, [urlGlobal]);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [edit, setEdit] = useState<Desafio | null>(null);
  const [resultado, setResultado] = useState<Desafio | null>(null);
  const [sets, setSets] = useState<SetScore[]>([{ set: 1, games_a: 0, games_b: 0 }]);
  const [fechaFiltro, setFechaFiltro] = useState("");

  const parejas = useMemo(() => parejasGlobales(data), [data]);
  const canchas = useMemo(() => canchasDisponibles(data, torneo), [data, torneo]);
  const canchaSeleccionada = cancha || canchas[0] || "Cancha 1";
  const catalogo = data.jugadores_catalogo.map(normalizarJugador);
  const desafios = data.desafios || [];
  const archivados = desafios.filter((d) => d.archivado);
  const activos = desafios.filter((d) => !d.archivado);
  const [verArchivados, setVerArchivados] = useState(false);
  const base = verArchivados ? archivados : activos;
  const filtrados = base.filter((d) => !fechaFiltro || d.fecha === fechaFiltro).sort((a, b) => `${b.fecha}T${b.hora}`.localeCompare(`${a.fecha}T${a.hora}`));
  const programados = filtrados.filter((d) => d.estado === "programado");
  const enJuego = filtrados.filter((d) => d.estado === "en_juego");
  const finalizados = filtrados.filter((d) => d.estado === "finalizado" || d.estado === "cancelado");
  const stats = useMemo(() => estadisticasDesafios(filtrados), [filtrados]);
  const jugadorPorId = (id: string) => catalogo.find((j) => j.id === id);

  const guardarUrl = () => {
    actualizarUrlTanteadorGlobal(setData, tanteadorUrl);
    setNotice({ text: "URL del tanteador guardada para todo el sistema (Partidos, Resultados y Desafíos)." });
  };

  const crear = async () => {
    let parejaA = "", parejaB = "", jugadoresA: string[] = [], jugadoresB: string[] = [];
    if (modo === "parejas") {
      const pa = parejas.find((p) => p.id === parejaAId);
      const pb = parejas.find((p) => p.id === parejaBId);
      if (!pa || !pb) { setNotice({ text: "Elegí las dos parejas del desafío.", error: true }); return; }
      if (pa.id === pb.id) { setNotice({ text: "Las dos parejas no pueden ser la misma.", error: true }); return; }
      parejaA = pa.nombre; parejaB = pb.nombre; jugadoresA = pa.jugadores; jugadoresB = pb.jugadores;
    } else {
      const ids = [jA1, jA2, jB1, jB2];
      if (ids.some((id) => !id)) { setNotice({ text: "Completá los 4 jugadores para armar las parejas temporales.", error: true }); return; }
      if (new Set(ids).size !== 4) { setNotice({ text: "Los 4 jugadores tienen que ser diferentes.", error: true }); return; }
      jugadoresA = ids.slice(0, 2).map((id) => nombreJugador(jugadorPorId(id)!));
      jugadoresB = ids.slice(2).map((id) => nombreJugador(jugadorPorId(id)!));
      ({ parejaA, parejaB } = parejasDesdeJugadores(jugadoresA, jugadoresB));
    }
    if (!fecha || !hora) { setNotice({ text: "Completá fecha y hora del desafío.", error: true }); return; }
    const modoDesafio: "parejas" | "individuales" = modo === "parejas" ? "parejas" : "individuales";
    const base: Desafio = {
      id: uid("desafio"), fecha, hora, cancha: canchaSeleccionada, nivel, modo: modoDesafio, parejaA, parejaB, jugadoresA, jugadoresB,
      estado: "programado", sets: [], ganador: null, mostrarTV, invertido, tanteadorEstado: "sin-enviar", tanteadorMensaje: "", ultimoEnvio: null,
    };
    setEnviando(true);
    const envio = await enviarAlTanteador(tanteadorUrl, base, data.jugadores_catalogo);
    const desafio: Desafio = { ...base, tanteadorEstado: envio.estado, tanteadorMensaje: envio.mensaje, ultimoEnvio: new Date().toISOString() };
    setData((d) => ({ ...d, desafios: [desafio, ...(d.desafios || [])] }));
    setEnviando(false);
    setNotice({ text: envio.mensaje, error: envio.estado === "error" });
  };

  const actualizar = (id: string, patch: Partial<Desafio>) => setData((d) => ({ ...d, desafios: (d.desafios || []).map((x) => x.id === id ? { ...x, ...patch } : x) }));
  const iniciar = async (d: Desafio) => {
    setEnviando(true);
    // Al ponerse en juego, el tanteador de la cancha se reinicia a 0 automáticamente.
    const reset = await reiniciarTanteadorPorCancha(tanteadorUrl, d.cancha);
    const envio = await enviarAlTanteador(tanteadorUrl, d, data.jugadores_catalogo);
    const mensaje = `${reset.ok ? "Marcador reiniciado a 0. " : ""}${envio.mensaje}`;
    actualizar(d.id, { estado: "en_juego", tanteadorEstado: envio.estado, tanteadorMensaje: mensaje, ultimoEnvio: new Date().toISOString() });
    setEnviando(false);
    setNotice({ text: mensaje, error: envio.estado === "error" });
  };
  const reenviar = async (d: Desafio) => {
    setEnviando(true);
    const envio = await enviarAlTanteador(tanteadorUrl, d, data.jugadores_catalogo);
    actualizar(d.id, { tanteadorEstado: envio.estado, tanteadorMensaje: envio.mensaje, ultimoEnvio: new Date().toISOString() });
    setEnviando(false);
    setNotice({ text: envio.mensaje, error: envio.estado === "error" });
  };
  const toggleInvertir = async (d: Desafio) => {
    setEnviando(true);
    const siguiente = { ...d, invertido: !d.invertido };
    const envio = await enviarAlTanteador(tanteadorUrl, siguiente, data.jugadores_catalogo);
    actualizar(d.id, { invertido: siguiente.invertido, tanteadorEstado: envio.estado, tanteadorMensaje: envio.mensaje, ultimoEnvio: new Date().toISOString() });
    setEnviando(false);
    setNotice({ text: envio.mensaje, error: envio.estado === "error" });
  };
  const cargarAuto = async (d: Desafio) => {
    setEnviando(true);
    const res = await leerResultadoTanteadorCancha(tanteadorUrl, d.cancha, !!d.invertido);
    setEnviando(false);
    if (!res.ok) { setNotice({ text: res.mensaje, error: true }); return; }
    const setsA = res.sets.filter((s) => s.games_a > s.games_b).length;
    const setsB = res.sets.filter((s) => s.games_b > s.games_a).length;
    if (setsA === setsB) { setNotice({ text: "El tanteador tiene sets empatados, todavía no hay ganador.", error: true }); return; }
    const resumen = res.sets.map((s) => `${s.games_a}-${s.games_b}`).join(", ");
    const aviso = res.matchOver ? "" : "⚠️ El tanteador NO marca el partido como finalizado.\n\n";
    if (!confirm(`${aviso}Se cargará el resultado desde el tanteador (Cancha ${res.court}): ${resumen}. ¿Confirmar?`)) return;
    actualizar(d.id, {
      sets: res.sets,
      ganador: setsA > setsB ? d.parejaA : d.parejaB,
      estado: "finalizado",
      mostrarTV: false,
      tanteadorMensaje: `Resultado importado del tanteador (Cancha ${res.court}): ${resumen}.`,
    });
    setNotice({ text: `Resultado importado del tanteador (Cancha ${res.court}): ${resumen}.` });
  };
  const resetTanteador = async (d: Desafio) => {
    if (!confirm(`¿Reiniciar el tanteador de ${d.cancha} a 0?`)) return;
    setEnviando(true);
    const res = await reiniciarTanteadorPorCancha(tanteadorUrl, d.cancha);
    setEnviando(false);
    setNotice({ text: res.mensaje, error: !res.ok });
  };
  const abrirResultado = (d: Desafio) => {
    setResultado(d);
    setSets(d.sets.length ? d.sets.map((s) => ({ ...s })) : [{ set: 1, games_a: 0, games_b: 0 }]);
  };
  const guardarResultado = () => {
    if (!resultado) return;
    const limpios = sets.filter((s) => Number.isInteger(s.games_a) && Number.isInteger(s.games_b) && s.games_a >= 0 && s.games_b >= 0 && s.games_a !== s.games_b);
    const a = limpios.filter((s) => s.games_a > s.games_b).length;
    const b = limpios.filter((s) => s.games_b > s.games_a).length;
    if (!limpios.length || a === b) { setNotice({ text: "Cargá al menos un set válido y sin empate para finalizar.", error: true }); return; }
    actualizar(resultado.id, { sets: limpios.map((s, i) => ({ ...s, set: i + 1 })), ganador: a > b ? resultado.parejaA : resultado.parejaB, estado: "finalizado", mostrarTV: false, tanteadorMensaje: "Marcador final guardado. La cancha quedó liberada." });
    setResultado(null);
    setNotice({ text: "Resultado guardado en el historial y cancha liberada." });
  };
  const guardarEdicion = () => {
    if (!edit) return;
    if (!edit.fecha || !edit.hora) { setNotice({ text: "La fecha y la hora son obligatorias.", error: true }); return; }
    actualizar(edit.id, { ...edit, tanteadorEstado: "sin-enviar", tanteadorMensaje: "Cambios pendientes de reenviar al tanteador." });
    setEdit(null);
    setNotice({ text: "Desafío actualizado. Reenviá al tanteador si cambió la cancha o el orden." });
  };

  const tarjeta = (d: Desafio) => (
    <Card key={d.id} className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="inline-flex items-center gap-1"><CalendarDays size={12} />{d.fecha} · {d.hora}</span>
            <span className="inline-flex items-center gap-1"><MapPin size={12} />{d.cancha}</span>
            <Badge>{d.nivel}</Badge>
            {d.invertido && <Badge color="#fbbf24" text="#0b1220">Lados invertidos</Badge>}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
            <div><p className="text-[10px] font-bold uppercase text-slate-500">Pareja A</p><p className="font-bold text-white">{d.parejaA}</p></div>
            <span className="rounded-xl bg-slate-950 px-3 py-2 font-mono2 text-sm font-bold text-lime-400">{resultadoTexto(d)}</span>
            <div className="sm:text-right"><p className="text-[10px] font-bold uppercase text-slate-500">Pareja B</p><p className="font-bold text-white">{d.parejaB}</p></div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">{tanteadorBadge(d)}{d.estado === "en_juego" && <Badge color="#fbbf24" text="#0b1220">● En juego</Badge>}{d.estado === "finalizado" && <Badge color="#a3e635" text="#0b1220"><CheckCircle2 size={12} /> Finalizado</Badge>}{d.estado === "cancelado" && <Badge color="#fb7185" text="#0b1220">Cancelado</Badge>}{d.mostrarTV && <Badge color="#38bdf8" text="#0b1220"><Eye size={12} /> En TV</Badge>}</div>
          {d.tanteadorMensaje && <p className="mt-2 text-[11px] text-slate-500">{d.tanteadorMensaje}</p>}
        </div>
        <label className="flex items-center gap-2 rounded-full bg-slate-950 px-3 py-2 text-xs font-bold text-slate-200">
          <input type="checkbox" checked={d.mostrarTV} onChange={(e) => actualizar(d.id, { mostrarTV: e.target.checked })} className="h-4 w-4 accent-lime-400" /> Mostrar en TV
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {d.estado === "programado" && <button onClick={() => void iniciar(d)} disabled={enviando} className="inline-flex items-center gap-1 rounded-full bg-lime-400 px-3 py-2 text-xs font-black text-slate-950 disabled:opacity-40"><Play size={13} /> Iniciar</button>}
        {d.estado === "en_juego" && (
          <>
            <button onClick={() => void cargarAuto(d)} disabled={enviando} title="Importar resultado automático desde el tanteador" className="inline-flex items-center gap-1 rounded-full bg-lime-400/15 px-3 py-2 text-xs font-bold text-lime-300 hover:bg-lime-400/25 disabled:opacity-40"><Download size={13} /> Auto</button>
            <button onClick={() => void toggleInvertir(d)} disabled={enviando} title="Intercambiar lados t1 / t2 en el tanteador" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-sky-300 hover:bg-slate-700 disabled:opacity-40"><ArrowLeftRight size={13} /> {d.invertido ? "Normal" : "Invertir"}</button>
            <button onClick={() => void resetTanteador(d)} disabled={enviando} title="Reiniciar el tanteador de esta cancha a 0" className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-40"><RotateCcw size={13} /> Reset</button>
            <button onClick={() => abrirResultado(d)} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-2 text-xs font-black text-slate-950"><CheckCircle2 size={13} /> Cargar resultado</button>
          </>
        )}
        <button onClick={() => void reenviar(d)} disabled={enviando} className={secondary}><RefreshCw size={13} /> Reenviar</button>
        <button onClick={() => setEdit({ ...d })} className={secondary}><Pencil size={13} /> Editar</button>
        <button onClick={() => { actualizar(d.id, { archivado: !d.archivado, mostrarTV: false }); setNotice({ text: d.archivado ? "Desafío restaurado: vuelve a la lista de activos." : "Desafío archivado: queda oculto en la lista y fuera del Visor TV. Podés verlo en «Ver archivados»." }); }} className={secondary}><Archive size={13} /> {d.archivado ? "Restaurar" : "Archivar"}</button>
        {(d.estado === "programado" || d.estado === "en_juego") && <button onClick={() => { if (confirm("¿Cancelar este desafío?")) actualizar(d.id, { estado: "cancelado", mostrarTV: false }); }} className="rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-rose-400"><Trash2 size={13} /></button>}
      </div>
    </Card>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><Swords className="text-lime-400" size={25} /> Desafío</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Carga rápida de partidos fuera de torneo, envío al tanteador, control en vivo y estadísticas de frecuencia.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge color="#1e293b">{activos.length} activos{archivados.length ? ` · ${archivados.length} archivados` : ""}</Badge>
          <button onClick={() => setVerArchivados((v) => !v)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold ${verArchivados ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}><Archive size={12} /> {verArchivados ? "Ver desafíos activos" : `Ver archivados (${archivados.length})`}</button>
        </div>
      </div>
      {notice && <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</p>}

      <div className="grid gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Send size={18} className="text-lime-400" /> Carga rápida del partido</h3>
            <div className="mt-4 grid grid-cols-3 gap-2">
              <button onClick={() => setModo("armar")} className={`rounded-xl px-2.5 py-2.5 text-xs font-black ${modo === "armar" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}><Swords size={14} className="mr-1 inline" /> Armar partido</button>
              <button onClick={() => setModo("individuales")} className={`rounded-xl px-2.5 py-2.5 text-xs font-black ${modo === "individuales" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}><Plus size={14} className="mr-1 inline" /> 4 jugadores</button>
              <button onClick={() => setModo("parejas")} className={`rounded-xl px-2.5 py-2.5 text-xs font-black ${modo === "parejas" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}><Users size={14} className="mr-1 inline" /> Parejas</button>
            </div>
            <p className="mt-2 rounded-lg bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
              {modo === "armar" && <><strong className="text-lime-300">Armar partido:</strong> elegí el nivel abajo (Libre = todos los jugadores) y tocá los jugadores para armar el vs. A los que tengan teléfono les podés enviar la invitación por WhatsApp con una plantilla.</>}
              {modo === "individuales" && <><strong className="text-lime-300">4 jugadores:</strong> elegí 4 jugadores sueltos y el sistema arma Pareja A (A1/A2) y Pareja B (B1/B2) solo para este desafío.</>}
              {modo === "parejas" && <><strong className="text-lime-300">Parejas existentes:</strong> elegí dos parejas ya armadas en los torneos para el desafío.</>}
            </p>
            {modo === "armar" ? (
              <ArmarPartido
                data={data} nivel={nivel} fecha={fecha} hora={hora} cancha={canchaSeleccionada}
                a1={jA1} a2={jA2} b1={jB1} b2={jB2}
                setA1={setJA1} setA2={setJA2} setB1={setJB1} setB2={setJB2}
              />
            ) : modo === "parejas" ? (
              <div className="mt-4 space-y-3">
                <div><label className={labelCls} htmlFor="des-pareja-a">Pareja A</label><select id="des-pareja-a" className={inputCls} value={parejaAId} onChange={(e) => setParejaAId(e.target.value)}><option value="">Elegir pareja A…</option>{parejas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
                <div><label className={labelCls} htmlFor="des-pareja-b">Pareja B</label><select id="des-pareja-b" className={inputCls} value={parejaBId} onChange={(e) => setParejaBId(e.target.value)}><option value="">Elegir pareja B…</option>{parejas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></div>
                {parejas.length === 0 && <p className="text-xs text-slate-500">Todavía no hay parejas cargadas en ningún torneo.</p>}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <SelectorJugadorDesafio label="Jugador A1" id="des-A1" value={jA1} onChange={setJA1} catalogo={catalogo} />
                <div className="grid grid-cols-2 gap-3">
                  <SelectorJugadorDesafio label="Jugador A2" id="des-A2" value={jA2} onChange={setJA2} catalogo={catalogo} />
                  <SelectorJugadorDesafio label="Jugador B1" id="des-B1" value={jB1} onChange={setJB1} catalogo={catalogo} />
                </div>
                <SelectorJugadorDesafio label="Jugador B2" id="des-B2" value={jB2} onChange={setJB2} catalogo={catalogo} />
                <p className="text-xs text-slate-500">El sistema agrupa A1/A2 como Pareja A y B1/B2 como Pareja B, solo para este desafío.</p>
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div><label className={labelCls} htmlFor="des-nivel">Nivel / categoría</label><select id="des-nivel" className={inputCls} value={nivel} onChange={(e) => setNivel(e.target.value)}>{NIVELES.map((n) => <option key={n}>{n}</option>)}</select></div>
              <div><label className={labelCls} htmlFor="des-cancha">Cancha</label><select id="des-cancha" className={inputCls} value={canchaSeleccionada} onChange={(e) => setCancha(e.target.value)}>{canchas.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className={labelCls} htmlFor="des-fecha">Fecha</label><input id="des-fecha" type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></div>
              <div><label className={labelCls} htmlFor="des-hora">Hora</label><input id="des-hora" type="time" className={inputCls} value={hora} onChange={(e) => setHora(e.target.value)} /></div>
            </div>
            <div className="mt-4 space-y-2">
              <label className="flex items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-sm text-slate-200">Invertir lados del tanteador <input type="checkbox" checked={invertido} onChange={(e) => setInvertido(e.target.checked)} className="h-5 w-5 accent-lime-400" /></label>
              <label className="flex items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-sm text-slate-200">Mostrar en TV al crear <input type="checkbox" checked={mostrarTV} onChange={(e) => setMostrarTV(e.target.checked)} className="h-5 w-5 accent-lime-400" /></label>
            </div>
            <button onClick={() => void crear()} disabled={enviando} className={`${primary} mt-4 w-full`}><Send size={16} />{enviando ? "Enviando…" : "Enviar al Tanteador"}</button>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Envía <span className="font-mono2 text-slate-300">POST /api/state</span> (mismo protocolo del sistema base) con <span className="font-mono2 text-slate-300">court_id</span>, los 4 nombres y <span className="font-mono2 text-slate-300">invertir_tanteador</span>.</p>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Radio size={18} className="text-lime-400" /> Conexión al tanteador</h3>
              <Badge color="#1e293b">URL global</Badge>
            </div>
            <div className="mt-4 space-y-3">
              <div><label className={labelCls} htmlFor="tanteador-url">URL base (compartida con todo el sistema)</label><input id="tanteador-url" className={inputCls} value={tanteadorUrl} onChange={(e) => setTanteadorUrl(e.target.value)} placeholder="http://localhost:8000" /></div>
              <div className="flex gap-2"><button onClick={guardarUrl} className={`${secondary} flex-1`}><Save size={14} /> Guardar para todo el sistema</button><button onClick={() => void reenviar({ id: "test", fecha, hora, cancha: canchaSeleccionada, nivel, modo: modo === "parejas" ? "parejas" : "individuales", parejaA: "Prueba A", parejaB: "Prueba B", jugadoresA: [], jugadoresB: [], estado: "programado", sets: [], ganador: null, mostrarTV: false, invertido, tanteadorEstado: "sin-enviar", tanteadorMensaje: "", ultimoEnvio: null })} disabled={enviando} className={secondary}><RefreshCw size={14} /> Probar</button></div>
              <p className="text-xs text-slate-500">Es la misma URL que en <strong>Configuración</strong> y se usa tanto en <strong>Partidos</strong> de todos los torneos como en <strong>Desafíos</strong>.</p>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Programados" value={programados.length} accent="#38bdf8" />
            <StatCard label="En juego" value={enJuego.length} sub="Con tanteador" accent="#fbbf24" />
            <StatCard label="Finalizados" value={filtrados.filter((d) => d.estado === "finalizado").length} sub="En el historial" />
            <StatCard label="En TV" value={desafios.filter((d) => d.mostrarTV && (d.estado === "programado" || d.estado === "en_juego")).length} sub="Diapositivas activas" accent="#fb7185" />
          </div>

          <Card className="p-4">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="font-display font-bold text-white">Tablero de control</h3>
              <div className="ml-auto flex items-center gap-2"><label className={labelCls} htmlFor="des-filtro-fecha">Filtro por fecha</label><input id="des-filtro-fecha" type="date" className={`${inputCls} !w-auto`} value={fechaFiltro} onChange={(e) => setFechaFiltro(e.target.value)} />{fechaFiltro && <button onClick={() => setFechaFiltro("")} className="rounded-full bg-slate-800 p-2 text-slate-300"><X size={14} /></button>}</div>
            </div>
          </Card>

          <section className="space-y-3">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Clock size={18} className="text-sky-400" /> Programados ({programados.length})</h3>
            {programados.map(tarjeta)}
            {programados.length === 0 && <Empty icon={<Clock size={26} />} title="Sin programados" desc="Creá un desafío con la carga rápida y programá su fecha, hora y cancha." />}
          </section>

          <section className="space-y-3">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Radio size={18} className="text-amber-400" /> En juego ({enJuego.length})</h3>
            {enJuego.map(tarjeta)}
            {enJuego.length === 0 && <Empty icon={<Radio size={26} />} title="Sin desafíos en juego" desc="Iniciá un desafío programado para enviarlo al tanteador y verlo en vivo." />}
          </section>

          <section className="space-y-3">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><CheckCircle2 size={18} className="text-lime-400" /> Finalizados ({finalizados.length})</h3>
            {finalizados.map(tarjeta)}
            {finalizados.length === 0 && <Empty icon={<CheckCircle2 size={26} />} title="Sin finalizados" desc="Cargá el resultado de un desafío en juego para guardarlo en el historial." />}
          </section>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><BarChart3 size={18} className="text-lime-400" /> Historial y estadísticas</h3>
            <p className="mt-1 text-xs text-slate-400">Se calculan con los desafíos finalizados del filtro de fecha seleccionado.</p>
            <div className="mt-4 grid gap-5 lg:grid-cols-2">
              <div>
                <p className="font-display text-sm font-bold text-white">Ranking de frecuencia</p>
                <div className="mt-3 space-y-2">{stats.frecuencia.slice(0, 8).map((f, i) => <div key={f.nombre} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2"><span className="font-display font-black text-slate-400">{i + 1}</span><span className="flex-1 text-sm font-bold text-white">{f.nombre}</span><span className="text-xs text-slate-400">{f.participaciones} desafíos</span><span className="text-xs font-bold text-lime-400">{f.rendimiento}%</span></div>)}{stats.frecuencia.length === 0 && <p className="text-sm text-slate-500">Todavía no hay desafíos finalizados.</p>}</div>
              </div>
              <div>
                <p className="font-display text-sm font-bold text-white">Balance de parejas</p>
                <div className="mt-3 space-y-2">{stats.parejas.slice(0, 8).map((p, i) => <div key={p.nombre} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2"><span className="font-display font-black text-slate-400">{i + 1}</span><span className="flex-1 text-sm font-bold text-white">{p.nombre}</span><span className="text-xs text-slate-400">{p.pg}G · {p.pp}P</span><span className="text-xs font-bold text-lime-400">{p.rendimiento}%</span></div>)}{stats.parejas.length === 0 && <p className="text-sm text-slate-500">Todavía no hay parejas con resultados.</p>}</div>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Editar desafío">
        {edit && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div><label className={labelCls} htmlFor="edit-fecha">Fecha</label><input id="edit-fecha" type="date" className={inputCls} value={edit.fecha} onChange={(e) => setEdit({ ...edit, fecha: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="edit-hora">Hora</label><input id="edit-hora" type="time" className={inputCls} value={edit.hora} onChange={(e) => setEdit({ ...edit, hora: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="edit-cancha">Cancha</label><select id="edit-cancha" className={inputCls} value={edit.cancha} onChange={(e) => setEdit({ ...edit, cancha: e.target.value })}>{canchas.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className={labelCls} htmlFor="edit-nivel">Nivel</label><select id="edit-nivel" className={inputCls} value={edit.nivel} onChange={(e) => setEdit({ ...edit, nivel: e.target.value })}>{NIVELES.map((n) => <option key={n}>{n}</option>)}</select></div>
            </div>
            <label className="flex items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-sm text-slate-200">Invertir lados <input type="checkbox" checked={edit.invertido} onChange={(e) => setEdit({ ...edit, invertido: e.target.checked })} className="h-5 w-5 accent-lime-400" /></label>
            <label className="flex items-center justify-between rounded-xl bg-slate-950 px-4 py-3 text-sm text-slate-200">Mostrar en TV <input type="checkbox" checked={edit.mostrarTV} onChange={(e) => setEdit({ ...edit, mostrarTV: e.target.checked })} className="h-5 w-5 accent-lime-400" /></label>
            <div><label className={labelCls} htmlFor="edit-notas">Notas</label><textarea id="edit-notas" rows={2} className={inputCls} value={edit.notas || ""} onChange={(e) => setEdit({ ...edit, notas: e.target.value })} /></div>
            <button onClick={guardarEdicion} className={`${primary} w-full`}><Save size={16} /> Guardar cambios</button>
          </div>
        )}
      </Modal>

      <Modal open={!!resultado} onClose={() => setResultado(null)} title="Cargar resultado rápido">
        {resultado && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3"><div className="rounded-xl bg-slate-950 p-3"><p className="text-[10px] uppercase text-slate-500">Pareja A</p><p className="font-bold text-white">{resultado.parejaA}</p></div><div className="rounded-xl bg-slate-950 p-3"><p className="text-[10px] uppercase text-slate-500">Pareja B</p><p className="font-bold text-white">{resultado.parejaB}</p></div></div>
            <div className="space-y-2">
              {sets.map((s, i) => <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-950 p-3"><span className="w-12 text-xs font-black text-slate-400">SET {i + 1}</span><input aria-label={`Games pareja A set ${i + 1}`} type="number" min={0} className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono2 text-white" value={s.games_a} onChange={(e) => setSets(sets.map((x, n) => n === i ? { ...x, games_a: Number(e.target.value) } : x))} /><span className="text-slate-500">—</span><input aria-label={`Games pareja B set ${i + 1}`} type="number" min={0} className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono2 text-white" value={s.games_b} onChange={(e) => setSets(sets.map((x, n) => n === i ? { ...x, games_b: Number(e.target.value) } : x))} /><button aria-label={`Eliminar set ${i + 1}`} onClick={() => setSets(sets.filter((_, n) => n !== i))} className="ml-auto text-rose-400"><Trash2 size={16} /></button></div>)}
            </div>
            <button onClick={() => setSets([...sets, { set: sets.length + 1, games_a: 0, games_b: 0 }])} className="text-xs font-bold text-lime-400">+ Agregar set</button>
            <button onClick={guardarResultado} className={`${primary} w-full`}><CheckCircle2 size={16} /> Finalizar y liberar cancha</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
