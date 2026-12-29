import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award, CalendarDays, Coins, Eraser, Gift, Medal, Maximize2, Minimize2, Plus, Save, Search, Trash2, Trophy, User, X,
} from "lucide-react";
import type { AppData, Jugador } from "../lib/logic";
import { uid } from "../lib/logic";
import type { LogroJugador, PiezaPizarron, TipoLogro, TipoPiezaPizarron } from "../lib/tipos";
import { buscarJugador, nombreCompleto, nombreMostrar, normalizarJugador, estadisticasJugadores } from "../lib/players";
import { balancesTodos, enviarCanjeCompartido, getCanjesConfig, historialOperaciones, urlPortalJugador } from "../lib/canje";
import { useUrlRed } from "../lib/red";
import { Avatar, Card, Empty, Modal, StatCard, inputCls, labelCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, btnPrimario, btnSecundario } from "./comunes";
import { QrImage } from "./Qr";
import type { SetData } from "../lib/club";

type Props = { data: AppData; setData: SetData; publico?: boolean; jugadorInicial?: string | null };

const LOGRO_META: Record<TipoLogro, { label: string; icono: string; color: string }> = {
  copa: { label: "Copa", icono: "🏆", color: "#fbbf24" },
  medalla: { label: "Medalla", icono: "🥇", color: "#38bdf8" },
  mencion: { label: "Mención", icono: "⭐", color: "#f472b6" },
};

export default function PortalJugador({ data, setData, publico = false, jugadorInicial = null }: Props) {
  const [busqueda, setBusqueda] = useState("");
  const [jugadorId, setJugadorId] = useState<string | null>(publico ? null : (jugadorInicial || null));
  const [desbloqueados, setDesbloqueados] = useState<string[]>([]);
  const [pinPara, setPinPara] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const jugador = jugadorId ? data.jugadores_catalogo.find((j) => j.id === jugadorId) || null : null;

  // Si la página se abrió con ?portal=1&jugador=ID, pedir el PIN de ese jugador.
  useEffect(() => {
    if (jugadorInicial && data.jugadores_catalogo.some((j) => j.id === jugadorInicial)) {
      if (publico) setPinPara(jugadorInicial);
      else setJugadorId(jugadorInicial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jugadorInicial]);

  // En la página pública, tocar un jugador pide su PIN de 4 dígitos antes de abrir su ficha.
  const elegir = (id: string | null) => {
    if (!publico || !id) { setJugadorId(id); return; }
    if (desbloqueados.includes(id)) { setJugadorId(id); return; }
    setPinPara(id); setPinInput(""); setPinError(false);
  };

  const confirmarPin = () => {
    if (!pinPara) return;
    const j = data.jugadores_catalogo.find((x) => x.id === pinPara);
    const esperado = /^\d{4}$/.test(String(j?.pin || "")) ? String(j?.pin) : "1234";
    if (pinInput === esperado) {
      setDesbloqueados((d) => [...d, pinPara]);
      setJugadorId(pinPara);
      setPinPara(null); setPinInput(""); setPinError(false);
    } else {
      setPinError(true); setPinInput("");
    }
  };

  const contenido = (
    <>
      <BuscadorJugador data={data} busqueda={busqueda} setBusqueda={setBusqueda} jugadorId={jugadorId} onElegir={elegir} />
      {jugador ? (
        <FichaJugador key={jugador.id} data={data} setData={setData} jugador={jugador} publico={publico} />
      ) : (
        <Card className="p-8 text-center">
          <p className="font-display text-xl font-black text-white">{publico ? "Buscate para ver tu página" : "Buscá un jugador para ver su página"}</p>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-400">{publico ? "Tocá tu nombre e ingresá tu PIN de 4 dígitos (por defecto 1234). Ahí ves tus partidos, puntos, canjes y el pizarrón." : "Actividad en torneos y desafíos, puntos para canjes, pizarrón táctico con la cancha de pádel y sus copas y medallas."}</p>
        </Card>
      )}
      {publico ? null : <AsignarLogro data={data} setData={setData} preseleccionado={jugadorId} />}
    </>
  );

  const modalPin = (
    <Modal open={!!pinPara} onClose={() => { setPinPara(null); setPinInput(""); setPinError(false); }} title="Ingresá tu PIN">
      <div className="space-y-4 text-center">
        <p className="text-sm text-slate-300">Para ver la página de <strong className="text-white">{data.jugadores_catalogo.find((x) => x.id === pinPara) ? nombreMostrar(data.jugadores_catalogo.find((x) => x.id === pinPara)!) : ""}</strong> ingresá su PIN de 4 dígitos.</p>
        <input
          autoFocus
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pinInput}
          onChange={(e) => { setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4)); setPinError(false); }}
          onKeyDown={(e) => e.key === "Enter" && confirmarPin()}
          placeholder="••••"
          className="mx-auto block w-40 rounded-2xl border border-slate-700 bg-slate-950 px-4 py-3 text-center font-display text-3xl font-black tracking-[0.5em] text-white outline-none focus:border-lime-400"
        />
        {pinError && <p className="text-sm font-bold text-rose-300">PIN incorrecto. Probá de nuevo (por defecto es 1234).</p>}
        <button onClick={confirmarPin} disabled={pinInput.length !== 4} className={`${btnPrimario} w-full`}>Entrar</button>
        <p className="text-[11px] text-slate-500">¿No lo sabés? Pedíselo al mostrador. El administrador puede verlo y cambiarlo.</p>
      </div>
    </Modal>
  );

  if (publico) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100">
        <header className="sticky top-0 z-10 border-b border-slate-800 bg-[#070b14]/95 px-5 py-4 backdrop-blur">
          <div className="mx-auto flex max-w-3xl items-center gap-3">
            {data.club.logo ? <img src={data.club.logo} alt="" className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 bg-slate-950 object-contain p-1" /> : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-400 font-display text-lg font-black text-slate-950">{((data.club.titulo || data.club.nombre || "V").trim()[0] || "V").toUpperCase()}</div>}
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-base font-black text-white">{(data.club.nombre || "").trim() || (data.club.titulo || "").trim() || "Mi Club de Pádel"}</p>
              <p className="text-[11px] font-bold uppercase tracking-widest text-lime-400">Portal del jugador</p>
            </div>
          </div>
        </header>
        <div className="mx-auto max-w-3xl space-y-5 px-5 py-6">{contenido}</div>
        {modalPin}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<User size={25} className="text-lime-400" />}
        titulo="Portal del jugador"
        descripcion="El jugador se busca, ve su actividad en el club, sus puntos y canjes, arma jugadas en el pizarrón táctico y recibe sus copas y medallas."
      />
      {contenido}
      <PaginaJugadorQR data={data} jugadorId={jugadorId} />
      <GestionPines data={data} setData={setData} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gestión de PINs (administradores): ver y cambiar el PIN de cada uno   */
/* ------------------------------------------------------------------ */
function GestionPines({ data, setData }: { data: AppData; setData: SetData }) {
  const [bus, setBus] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [valor, setValor] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const lista = data.jugadores_catalogo.filter((j) => !bus.trim() || nombreMostrar(j).toLowerCase().includes(bus.trim().toLowerCase()));

  const guardar = (id: string) => {
    if (!/^\d{4}$/.test(valor)) { setAviso("El PIN debe tener exactamente 4 dígitos."); return; }
    setData((d) => ({ ...d, jugadores_catalogo: d.jugadores_catalogo.map((j) => (j.id === id ? { ...j, pin: valor } : j)) }));
    setEditando(null); setValor("");
    setAviso("PIN actualizado. El jugador ya puede entrar con el nuevo.");
    window.setTimeout(() => setAviso(null), 3000);
  };
  const restablecer = (id: string) => {
    setData((d) => ({ ...d, jugadores_catalogo: d.jugadores_catalogo.map((j) => (j.id === id ? { ...j, pin: "1234" } : j)) }));
    setAviso("PIN restablecido a 1234.");
    window.setTimeout(() => setAviso(null), 3000);
  };

  return (
    <Card className="p-5">
      <h3 className="font-display text-lg font-black text-white">🔐 PINs del portal (administradores)</h3>
      <p className="mt-1 text-sm text-slate-400">Cada jugador entra a su página con un PIN de 4 dígitos. Por defecto es <strong className="text-white">1234</strong>. Acá los ves y los cambiás si el jugador lo pide.</p>
      {aviso && <div className="mt-3"><Aviso tipo="ok">{aviso}</Aviso></div>}
      <input value={bus} onChange={(e) => setBus(e.target.value)} placeholder="Buscar jugador…" className={`${inputCls} mt-3 w-full sm:w-72`} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {lista.map((j) => {
          const pin = /^\d{4}$/.test(String(j.pin || "")) ? String(j.pin) : "1234";
          const enEdicion = editando === j.id;
          return (
            <div key={j.id} className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-slate-950 p-3">
              <Avatar nombre={nombreMostrar(j)} foto={j.foto} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{nombreMostrar(j)}</p>
                {enEdicion ? (
                  <div className="mt-1 flex gap-1.5">
                    <input autoFocus inputMode="numeric" maxLength={4} value={valor} onChange={(e) => setValor(e.target.value.replace(/\D/g, "").slice(0, 4))} onKeyDown={(e) => e.key === "Enter" && guardar(j.id)} className="w-20 rounded-lg border border-lime-400 bg-slate-900 px-2 py-1 text-center font-mono2 text-sm font-bold text-white outline-none" />
                    <button onClick={() => guardar(j.id)} className="rounded-lg bg-lime-400 px-2 text-xs font-black text-slate-950">OK</button>
                    <button onClick={() => { setEditando(null); setValor(""); }} className="rounded-lg bg-slate-800 px-2 text-xs text-slate-300">✕</button>
                  </div>
                ) : (
                  <p className="font-mono2 text-xs text-slate-400">PIN: <span className="font-bold text-lime-300">{pin}</span></p>
                )}
              </div>
              {!enEdicion && (
                <div className="flex shrink-0 gap-1">
                  <button onClick={() => { setEditando(j.id); setValor(pin); }} className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700">Cambiar</button>
                  {pin !== "1234" && <button onClick={() => restablecer(j.id)} title="Restablecer a 1234" className="rounded-lg bg-slate-800 px-2 py-1.5 text-[11px] text-slate-400 hover:bg-slate-700">1234</button>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Buscador                                                             */
/* ------------------------------------------------------------------ */
function BuscadorJugador({ data, busqueda, setBusqueda, jugadorId, onElegir }: {
  data: AppData; busqueda: string; setBusqueda: (v: string) => void; jugadorId: string | null; onElegir: (id: string | null) => void;
}) {
  const bus = busqueda.trim().toLowerCase();
  const resultados = useMemo(() => {
    const todos = data.jugadores_catalogo.map(normalizarJugador);
    if (!bus) return todos.slice(0, 12);
    return todos.filter((j) => `${nombreCompleto(j)} ${j.apodo || ""} ${j.categoria || ""}`.toLowerCase().includes(bus)).slice(0, 30);
  }, [data.jugadores_catalogo, bus]);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1">
          <input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar jugador por nombre, apodo o categoría…"
            aria-label="Buscar jugador"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-3 pl-10 pr-10 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400"
          />
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          {busqueda && <button aria-label="Limpiar búsqueda" onClick={() => { setBusqueda(""); }} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><X size={13} /></button>}
        </div>
        {jugadorId && <button onClick={() => onElegir(null)} className={btnSecundario}><X size={14} /> Ver otro</button>}
      </div>
      {resultados.length > 0 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {resultados.map((j) => {
            const activo = j.id === jugadorId;
            return (
              <button
                key={j.id}
                onClick={() => onElegir(activo ? null : j.id)}
                className={`flex items-center gap-3 rounded-2xl border p-3 text-left transition ${activo ? "border-lime-400 bg-lime-400/10" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}
              >
                <Avatar nombre={nombreMostrar(j)} foto={j.foto} size={40} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">{nombreMostrar(j)}</span>
                  <span className="block text-[11px] text-slate-500">{j.categoria || "Sin categoría"} · {j.posicion || "Sin posición"}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {bus && resultados.length === 0 && <p className="mt-4 text-sm text-slate-400">Nadie coincide con «{busqueda.trim()}».</p>}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Ficha del jugador: actividad, puntos, canjes, logros y pizarrón      */
/* ------------------------------------------------------------------ */
function FichaJugador({ data, setData, jugador, publico = false }: { data: AppData; setData: SetData; jugador: Jugador; publico?: boolean }) {
  const j = normalizarJugador(jugador);
  const stats = estadisticasJugadores(data).get(j.id);
  const balance = useMemo(() => balancesTodos(data).find((b) => b.jugador.id === j.id), [data, j.id]);
  const historial = useMemo(() => historialOperaciones(data, j.id).slice(0, 10), [data, j.id]);
  const logros = (data.logros || []).filter((l) => l.jugadorId === j.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const partidos = useMemo(() => ultimosPartidos(data, j), [data, j.id]);
  const proximos = useMemo(() => proximosTurnos(data, j), [data, j.id]);

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-4 bg-gradient-to-r from-lime-400/15 to-transparent p-5">
          <Avatar nombre={nombreMostrar(j)} foto={j.foto} size={72} />
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-2xl font-black text-white">{nombreMostrar(j)}</h3>
            <p className="text-sm text-slate-400">
              {[j.categoria, j.posicion, j.genero].filter(Boolean).join(" · ") || "Sin datos"} · Socio N° {j.numeroSocio || "—"}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Pill tono="lime"><Coins size={12} /> {balance?.disponible ?? 0} pts disponibles</Pill>
              {logros.length > 0 && <Pill tono="amber"><Trophy size={12} /> {logros.length} logro{logros.length === 1 ? "" : "s"}</Pill>}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
          <StatCard label="Partidos" value={stats?.pj ?? 0} sub={`${stats?.pg ?? 0} ganados`} />
          <StatCard label="Rendimiento" value={`${stats?.rendimiento ?? 0}%`} sub="Victorias" accent="#38bdf8" />
          <StatCard label="Torneos" value={stats?.torneos ?? 0} sub="Participados" accent="#fbbf24" />
          <StatCard label="Puntos canje" value={balance?.disponible ?? 0} sub={`Ganados: ${(balance?.porPartidos ?? 0) + (balance?.manuales ?? 0)}`} accent="#e879f9" />
        </div>
      </Card>

      {logros.length > 0 && (
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Trophy size={18} className="text-amber-300" /> Copas y medallas</h3>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {logros.map((l) => {
              const meta = LOGRO_META[l.tipo] || LOGRO_META.mencion;
              return (
                <div key={l.id} className="rounded-2xl border border-amber-400/30 bg-gradient-to-b from-amber-400/10 to-transparent p-4 text-center">
                  <p className="text-4xl">{meta.icono}</p>
                  <p className="mt-2 text-[10px] font-black uppercase tracking-widest" style={{ color: meta.color }}>{meta.label}</p>
                  <p className="mt-1 font-display font-black text-white">{l.titulo}</p>
                  <p className="mt-1 text-xs text-slate-400">{l.motivo}</p>
                  <p className="mt-2 text-[11px] text-slate-500">{l.fecha.split("-").reverse().join("/")}</p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><CalendarDays size={17} className="text-lime-400" /> Lo que hizo en el club</h3>
          {proximos.length > 0 && (
            <div className="mt-3 rounded-2xl border border-sky-400/30 bg-sky-400/10 p-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-sky-300">Próximos turnos</p>
              <ul className="mt-1.5 space-y-1 text-xs text-sky-100">
                {proximos.map((t) => <li key={t.id}>📅 {t.fecha.split("-").reverse().join("/")} · {t.inicio} · {t.cancha}</li>)}
              </ul>
            </div>
          )}
          <ul className="mt-3 space-y-2">
            {partidos.length === 0 && <li className="text-sm text-slate-400">Todavía no tiene partidos registrados.</li>}
            {partidos.map((p, i) => (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-black ${p.gano ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{p.gano ? "G" : "P"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-white">{p.rival}</span>
                  <span className="block truncate text-[11px] text-slate-500">{p.competicion} · {p.cuando}</span>
                </span>
                <span className="shrink-0 font-mono2 text-xs text-slate-300">{p.marcador}</span>
              </li>
            ))}
          </ul>
        </Card>

        <CanjearDesdePortal data={data} setData={setData} jugador={j} historial={historial} publico={publico} />
      </div>

      <Pizarron data={data} setData={setData} publico={publico} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página del jugador: link y QR para compartir con los jugadores        */
/* ------------------------------------------------------------------ */
function PaginaJugadorQR({ data, jugadorId }: { data: AppData; jugadorId: string | null }) {
  const [jugadorQR, setJugadorQR] = useState(jugadorId || "");
  const [grande, setGrande] = useState(false);
  useEffect(() => { if (jugadorId) setJugadorQR(jugadorId); }, [jugadorId]);

  const red = useUrlRed(data);
  const link = urlPortalJugador(red.base, jugadorQR || undefined);
  const jugador = jugadorQR ? data.jugadores_catalogo.find((j) => j.id === jugadorQR) : null;

  return (
    <Card className="p-5">
      <h3 className="font-display text-lg font-black text-white">📱 Página del jugador para compartir</h3>
      <p className="mt-1 text-sm text-slate-400">Es una página aparte como la de pedidos: el jugador se busca, ve su actividad y puntos, canjea y usa el pizarrón. No ve nada del sistema.</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div>
          <Campo label="QR para">
            <select value={jugadorQR} onChange={(e) => setJugadorQR(e.target.value)} className={inputCls}>
              <option value="">General (el jugador se busca)</option>
              {data.jugadores_catalogo.map((j) => <option key={j.id} value={j.id}>{nombreMostrar(j)} (entra directo a su página)</option>)}
            </select>
          </Campo>
          <div className="mt-4 flex flex-wrap items-center gap-5">
            <div className="rounded-2xl border border-slate-700 bg-white p-3"><QrImage value={link} size={150} /></div>
            <div className="min-w-0 flex-1 space-y-2 text-xs text-slate-400">
              <p className="break-all font-mono2 text-slate-300">{link}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button onClick={() => setGrande(true)} className={btnSecundario}>Cartel para imprimir</button>
                <button onClick={() => { void navigator.clipboard?.writeText(link); }} className={btnSecundario}>Copiar link</button>
                <a href={link} target="_blank" rel="noreferrer" className={btnPrimario}>Abrir la página</a>
              </div>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-slate-950 p-4 text-sm text-slate-300">
          <p className="font-black text-white">¿Cómo lo usan?</p>
          <ol className="mt-2 space-y-2">
            <li><strong className="text-white">QR general</strong> en la cartelera: cada jugador se busca por nombre.</li>
            <li><strong className="text-white">QR por jugador:</strong> elegilo arriba y ese código abre directo su página (ideal para enviar por WhatsApp).</li>
            <li>Cuando piden un canje, te llega el aviso violeta igual que los pedidos.</li>
          </ol>
        </div>
      </div>
      <Modal open={grande} onClose={() => setGrande(false)} title={`Portal del jugador · ${jugador ? nombreMostrar(jugador) : "General"}`} wide>
        <div className="flex flex-col items-center gap-5 rounded-2xl bg-white p-8 text-slate-900">
          <div className="text-center"><p className="font-display text-3xl font-black">{data.club.nombre}</p><p className="text-sm font-bold uppercase tracking-widest">Portal del jugador</p></div>
          <QrImage value={link} size={260} dark="#000000" />
          <div className="text-center"><p className="font-display text-4xl font-black">{jugador ? nombreMostrar(jugador) : "Escaneá y mirá tu página"}</p><p className="text-sm font-semibold">Tus partidos, puntos, canjes y el pizarrón táctico.</p></div>
        </div>
        <div className="mt-4 print:hidden"><button onClick={() => window.print()} className={btnPrimario}>Imprimir cartel</button></div>
      </Modal>
    </Card>
  );
}

interface PartidoResumen { rival: string; competicion: string; cuando: string; marcador: string; gano: boolean }

function ultimosPartidos(data: AppData, j: Jugador): PartidoResumen[] {
  const out: PartidoResumen[] = [];
  for (const t of data.torneos) {
    for (const p of t.partidos.filter((x) => x.estado === "finalizado")) {
      const pa = t.parejas.find((x) => x.id === p.pareja_a);
      const pb = t.parejas.find((x) => x.id === p.pareja_b);
      if (!pa || !pb) continue;
      const nombres = [pa.jugador1, pa.jugador2, pb.jugador1, pb.jugador2];
      const juega = nombres.some((n) => buscarJugador(data.jugadores_catalogo, n)?.id === j.id);
      if (!juega) continue;
      const esA = [pa.jugador1, pa.jugador2].some((n) => buscarJugador(data.jugadores_catalogo, n)?.id === j.id);
      const gano = (p.ganador === p.pareja_a) === esA;
      out.push({
        rival: esA ? pb.nombre : pa.nombre,
        competicion: t.nombre,
        cuando: (p.horario || "").slice(0, 10).split("-").reverse().join("/"),
        marcador: p.sets.length ? p.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "—",
        gano,
      });
    }
  }
  for (const d of (data.desafios || []).filter((x) => x.estado === "finalizado")) {
    const enA = (d.jugadoresA || []).some((n) => buscarJugador(data.jugadores_catalogo, n)?.id === j.id);
    const enB = (d.jugadoresB || []).some((n) => buscarJugador(data.jugadores_catalogo, n)?.id === j.id);
    if (!enA && !enB) continue;
    out.push({
      rival: enA ? d.parejaB : d.parejaA,
      competicion: `Desafío · ${d.fecha.split("-").reverse().join("/")}`,
      cuando: d.hora,
      marcador: d.sets.length ? d.sets.map((s) => `${s.games_a}-${s.games_b}`).join(" · ") : "—",
      gano: (d.ganador === d.parejaA) === enA,
    });
  }
  return out.slice(-8).reverse();
}

function proximosTurnos(data: AppData, j: Jugador) {
  const hoy = new Date().toISOString().slice(0, 10);
  const nombre = nombreCompleto(j).toLowerCase();
  return (data.reservas || [])
    .filter((r) => r.fecha >= hoy && r.estado !== "cancelada" && (r.jugadores || []).some((n) => n.toLowerCase().includes(j.nombre.toLowerCase()) || nombre.includes(n.toLowerCase())))
    .sort((a, b) => `${a.fecha}${a.inicio}`.localeCompare(`${b.fecha}${b.inicio}`))
    .slice(0, 3);
}

/* ------------------------------------------------------------------ */
/* Canjear desde el portal (llega como pendiente, igual que un pedido)  */
/* ------------------------------------------------------------------ */
function CanjearDesdePortal({ data, setData, jugador, historial, publico = false }: {
  data: AppData; setData: SetData; jugador: Jugador;
  historial: { id: string; fecha: string; tipo: "carga" | "canje"; detalle: string; puntos: number; estado?: string }[];
  publico?: boolean;
}) {
  const cfg = getCanjesConfig(data);
  const balance = balancesTodos(data).find((b) => b.jugador.id === jugador.id);
  const disponible = balance?.disponible ?? 0;
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);

  const pedir = async (recompensaId: string) => {
    const r = cfg.catalogo.find((x) => x.id === recompensaId);
    if (!r || enviando) return;
    if (disponible < r.costo) { setAviso({ tipo: "error", texto: `Te faltan puntos: tenés ${disponible} y «${r.nombre}» cuesta ${r.costo}.` }); return; }
    if (!confirm(`¿Pedir «${r.nombre}» por ${r.costo} pts? Lo ve el mostrador para entregártelo.`)) return;
    if (!publico) {
      setData((d) => ({
        ...d,
        canjes_config: {
          ...getCanjesConfig(d),
          canjes: [{
            id: uid("canje"), jugadorId: jugador.id, recompensaId: r.id,
            nombre: `${r.nombre} (pedido desde el Portal)`, costo: r.costo,
            fecha: new Date().toISOString(), estado: "pendiente" as const,
          }, ...getCanjesConfig(d).canjes],
        },
      }));
      setAviso({ tipo: "ok", texto: `¡Pedido enviado! «${r.nombre}» quedó pendiente: el mostrador lo prepara y te avisa.` });
      return;
    }
    setEnviando(true);
    const res = await enviarCanjeCompartido({ jugadorId: jugador.id, recompensaId: r.id, nombre: r.nombre, costo: r.costo, pin: /^\d{4}$/.test(String(jugador.pin || "")) ? String(jugador.pin) : "1234" }, data);
    setEnviando(false);
    if (res === "rechazado") setAviso({ tipo: "error", texto: "No se pudo enviar el canje (¿te alcanzan los puntos?). Probá de nuevo o avisá en el mostrador." });
    else setAviso({ tipo: "ok", texto: `¡Pedido enviado! «${r.nombre}» quedó pendiente: el mostrador lo prepara y te avisa.` });
  };

  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 font-display font-bold text-white"><Gift size={17} className="text-lime-400" /> Puntos y canjes</h3>
      <p className="mt-1 text-sm text-slate-400">Tenés <strong className="text-lime-300">{disponible} pts</strong> disponibles. Pedí tu premio y aparece en el mostrador como un pedido nuevo.</p>
      {aviso && <div className="mt-3"><Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso></div>}
      <div className="mt-4 space-y-2">
        {cfg.catalogo.filter((r) => r.activo).map((r) => {
          const alcanza = disponible >= r.costo;
          return (
            <div key={r.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${alcanza ? "border-slate-700 bg-slate-950" : "border-slate-800 bg-slate-950/50 opacity-70"}`}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-400/20 text-lg">{r.tipo === "turno" ? "🎾" : r.tipo === "descuento" ? "🏷️" : r.tipo === "producto" ? "🎁" : "⭐"}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{r.nombre}</p>
                <p className="truncate text-[11px] text-slate-500">{r.descripcion} · {r.costo} pts</p>
              </div>
              <button onClick={() => void pedir(r.id)} disabled={!alcanza || enviando} className="shrink-0 rounded-full bg-lime-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-lime-300 disabled:opacity-30">{enviando ? "Enviando…" : "Canjear"}</button>
            </div>
          );
        })}
        {cfg.catalogo.filter((r) => r.activo).length === 0 && <p className="text-sm text-slate-400">Todavía no hay premios en el catálogo.</p>}
      </div>
      {historial.length > 0 && (
        <div className="mt-4 border-t border-slate-800 pt-3">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Últimos movimientos</p>
          <ul className="mt-2 space-y-1.5">
            {historial.map((h) => (
              <li key={h.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-slate-300">{h.detalle}{h.estado && h.estado !== "entregado" ? ` · ${h.estado}` : ""}</span>
                <span className={`font-mono2 font-bold ${h.puntos >= 0 ? "text-lime-300" : "text-violet-300"}`}>{h.puntos >= 0 ? "+" : ""}{h.puntos}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Asignar copas y medallas (administradores)                           */
/* ------------------------------------------------------------------ */
function AsignarLogro({ data, setData, preseleccionado }: { data: AppData; setData: SetData; preseleccionado: string | null }) {
  const [jugadorId, setJugadorId] = useState(preseleccionado || "");
  const [tipo, setTipo] = useState<TipoLogro>("copa");
  const [titulo, setTitulo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [ver, setVer] = useState<LogroJugador | null>(null);

  const guardar = () => {
    if (!jugadorId) { setAviso({ tipo: "error", texto: "Elegí el jugador." }); return; }
    if (!titulo.trim()) { setAviso({ tipo: "error", texto: "Poné un título (ej: Campeón 5ta · Apertura 2026)." }); return; }
    if (!motivo.trim()) { setAviso({ tipo: "error", texto: "Explicá por qué se le otorga (lo ve el jugador en su página)." }); return; }
    const logro: LogroJugador = {
      id: uid("logro"), jugadorId, tipo, titulo: titulo.trim(), motivo: motivo.trim(),
      fecha: new Date().toISOString().slice(0, 10),
    };
    setData((d) => ({ ...d, logros: [logro, ...(d.logros || [])] }));
    const j = data.jugadores_catalogo.find((x) => x.id === jugadorId);
    setAviso({ tipo: "ok", texto: `${LOGRO_META[tipo].icono} ${LOGRO_META[tipo].label} otorgado a ${j ? nombreMostrar(j) : "el jugador"}. Ya lo ve en su página.` });
    setTitulo(""); setMotivo("");
  };

  const quitar = (id: string) => {
    if (!confirm("¿Quitar este logro?")) return;
    setData((d) => ({ ...d, logros: (d.logros || []).filter((l) => l.id !== id) }));
  };

  const todos = [...(data.logros || [])].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 12);

  return (
    <Card className="p-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Medal size={18} className="text-amber-300" /> Copas y medallas (administradores)</h3>
      <p className="mt-1 text-sm text-slate-400">Otorgá copas, medallas o menciones y explicá el motivo: el jugador lo ve en su página del portal.</p>
      {aviso && <div className="mt-3"><Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso></div>}
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <Campo label="Jugador" className="xl:col-span-2">
          <select value={jugadorId} onChange={(e) => setJugadorId(e.target.value)} className={inputCls}>
            <option value="">Elegir jugador…</option>
            {data.jugadores_catalogo.map((j) => <option key={j.id} value={j.id}>{nombreMostrar(j)}</option>)}
          </select>
        </Campo>
        <Campo label="Tipo">
          <div className="flex gap-2">
            {(Object.keys(LOGRO_META) as TipoLogro[]).map((t) => (
              <button key={t} onClick={() => setTipo(t)} className={`flex-1 rounded-xl px-2 py-2.5 text-xs font-black ${tipo === t ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>
                {LOGRO_META[t].icono} {LOGRO_META[t].label}
              </button>
            ))}
          </div>
        </Campo>
        <Campo label="Título"><input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ej: Campeón 5ta · Apertura 2026" className={inputCls} /></Campo>
        <Campo label="Motivo"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por qué se lo ganó…" className={inputCls} /></Campo>
      </div>
      <button onClick={guardar} className={`${btnPrimario} mt-3`}><Award size={15} /> Otorgar {LOGRO_META[tipo].label.toLowerCase()}</button>

      {todos.length > 0 && (
        <div className="mt-5 border-t border-slate-800 pt-4">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Últimos otorgados</p>
          <ul className="mt-2 space-y-1.5">
            {todos.map((l) => {
              const j = data.jugadores_catalogo.find((x) => x.id === l.jugadorId);
              return (
                <li key={l.id} className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-xs">
                  <span className="text-base">{LOGRO_META[l.tipo]?.icono || "⭐"}</span>
                  <span className="min-w-0 flex-1 truncate text-slate-200"><strong className="text-white">{l.titulo}</strong> · {j ? nombreMostrar(j) : "—"} · <span className="text-slate-500">{l.motivo}</span></span>
                  <button onClick={() => setVer(l)} className="shrink-0 font-bold text-lime-400 hover:underline">Ver</button>
                  <button aria-label="Quitar logro" onClick={() => quitar(l.id)} className="shrink-0 rounded-lg bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-500/20"><Trash2 size={12} /></button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Modal open={!!ver} onClose={() => setVer(null)} title="Vista del jugador">
        {ver && (
          <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-b from-amber-400/10 to-transparent p-6 text-center">
            <p className="text-5xl">{LOGRO_META[ver.tipo]?.icono}</p>
            <p className="mt-2 text-[10px] font-black uppercase tracking-widest text-amber-300">{LOGRO_META[ver.tipo]?.label}</p>
            <p className="mt-1 font-display text-xl font-black text-white">{ver.titulo}</p>
            <p className="mt-1 text-sm text-slate-300">{ver.motivo}</p>
            <p className="mt-2 text-[11px] text-slate-500">{ver.fecha.split("-").reverse().join("/")}</p>
          </div>
        )}
      </Modal>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pizarrón táctico: cancha de pádel para armar jugadas                 */
/* ------------------------------------------------------------------ */
const PIEZA_META: Record<TipoPiezaPizarron, { label: string; color: string; texto: string; forma: "circulo" | "pelota" | "cono" }> = {
  equipoA: { label: "Equipo A", color: "#38bdf8", texto: "#0b1220", forma: "circulo" },
  equipoB: { label: "Equipo B", color: "#fb923c", texto: "#0b1220", forma: "circulo" },
  pelota: { label: "Pelota", color: "#a3e635", texto: "#0b1220", forma: "pelota" },
  cono: { label: "Cono", color: "#facc15", texto: "#0b1220", forma: "cono" },
};

const PIEZAS_INICIALES: PiezaPizarron[] = [
  { id: "a1", tipo: "equipoA", x: 35, y: 48, etiqueta: "A1" },
  { id: "a2", tipo: "equipoA", x: 65, y: 48, etiqueta: "A2" },
  { id: "b1", tipo: "equipoB", x: 35, y: 102, etiqueta: "B1" },
  { id: "b2", tipo: "equipoB", x: 65, y: 102, etiqueta: "B2" },
  { id: "pelota", tipo: "pelota", x: 50, y: 75, etiqueta: "" },
];

function Pizarron({ data, setData, publico = false }: { data: AppData; setData: SetData; publico?: boolean }) {
  const [piezas, setPiezas] = useState<PiezaPizarron[]>(PIEZAS_INICIALES);
  const [seleccionada, setSeleccionada] = useState<string | null>(null);
  const [nombreJugada, setNombreJugada] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const [locales, setLocales] = useState<{ id: string; nombre: string; piezas: PiezaPizarron[] }[]>([]);
  const svgRef = useRef<SVGSVGElement>(null);
  const arrastrando = useRef<string | null>(null);

  // En la página pública las jugadas se guardan solo en ese equipo (no tocan el sistema).
  const guardadas = publico ? locales : (data.jugadas_pizarron || []).map((j) => ({ id: j.id, nombre: j.nombre, piezas: j.piezas }));

  const punto = (e: React.PointerEvent) => {
    const svg = svgRef.current;
    if (!svg) return { x: 50, y: 75 };
    const r = svg.getBoundingClientRect();
    return {
      x: Math.min(96, Math.max(4, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(146, Math.max(4, ((e.clientY - r.top) / r.height) * 150)),
    };
  };

  const agregar = (tipo: TipoPiezaPizarron) => {
    const n = piezas.filter((p) => p.tipo === tipo).length + 1;
    const etiqueta = tipo === "pelota" ? "" : tipo === "cono" ? `C${n}` : `${tipo === "equipoA" ? "A" : "B"}${n}`;
    setPiezas((ps) => [...ps, { id: uid("pieza"), tipo, x: 50, y: 75, etiqueta }]);
  };

  const guardarJugada = () => {
    if (!nombreJugada.trim()) { setAviso("Poné un nombre para guardar la jugada."); return; }
    const nueva = { id: uid("jugada"), nombre: nombreJugada.trim(), piezas: piezas.map((p) => ({ ...p })), actualizada: new Date().toISOString() };
    if (publico) {
      setLocales((ls) => [{ id: nueva.id, nombre: nueva.nombre, piezas: nueva.piezas }, ...ls]);
    } else {
      setData((d) => ({ ...d, jugadas_pizarron: [nueva, ...(d.jugadas_pizarron || [])] }));
    }
    setNombreJugada("");
    setAviso(publico ? "Jugada guardada en este equipo." : "Jugada guardada. Queda en el pizarrón para abrirla cuando quieras.");
    window.setTimeout(() => setAviso(null), 3000);
  };

  const abrirJugada = (id: string) => {
    const j = guardadas.find((x) => x.id === id);
    if (!j) return;
    setPiezas(j.piezas.map((p) => ({ ...p })));
    setSeleccionada(null);
  };

  const borrarJugada = (id: string) => {
    if (!confirm("¿Borrar esta jugada guardada?")) return;
    if (publico) {
      setLocales((ls) => ls.filter((x) => x.id !== id));
    } else {
      setData((d) => ({ ...d, jugadas_pizarron: (d.jugadas_pizarron || []).filter((x) => x.id !== id) }));
    }
  };

  const sel = piezas.find((p) => p.id === seleccionada) || null;

  const herramientas = (
    <div className="flex flex-wrap gap-1.5">
      {(Object.keys(PIEZA_META) as TipoPiezaPizarron[]).map((t) => (
        <button key={t} onClick={() => agregar(t)} className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1.5 text-[11px] font-black text-white hover:bg-slate-700">
          <Plus size={12} /> {t === "equipoA" ? "Jugador A" : t === "equipoB" ? "Jugador B" : PIEZA_META[t].label}
        </button>
      ))}
      <button onClick={() => { setPiezas(PIEZAS_INICIALES); setSeleccionada(null); }} className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-slate-700"><Eraser size={12} /> Reiniciar</button>
      <button onClick={() => setPantallaCompleta((v) => !v)} className="inline-flex items-center gap-1 rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-lime-300">
        {pantallaCompleta ? <Minimize2 size={12} /> : <Maximize2 size={12} />} {pantallaCompleta ? "Salir" : "Pantalla completa"}
      </button>
    </div>
  );

  const cancha = (
    <svg
      ref={svgRef}
      viewBox="0 0 100 150"
      className="block h-auto w-full touch-none select-none"
      onPointerMove={(e) => {
        if (!arrastrando.current) return;
        const { x, y } = punto(e);
        const id = arrastrando.current;
        setPiezas((ps) => ps.map((p) => (p.id === id ? { ...p, x, y } : p)));
      }}
      onPointerUp={() => { arrastrando.current = null; }}
      onPointerLeave={() => { arrastrando.current = null; }}
    >
      {/* alrededores */}
      <rect x="0" y="0" width="100" height="150" fill="#3f7fc4" />
      {/* piso de la cancha */}
      <rect x="20" y="10" width="60" height="130" fill="#4a90d9" />
      {/* bancos laterales */}
      <rect x="4" y="58" width="10" height="34" rx="1.5" fill="#5b6b82" />
      <rect x="86" y="58" width="10" height="34" rx="1.5" fill="#5b6b82" />
      {/* laterales blancos */}
      <line x1="20" y1="10" x2="20" y2="140" stroke="#f1f5f9" strokeWidth="1" />
      <line x1="80" y1="10" x2="80" y2="140" stroke="#f1f5f9" strokeWidth="1" />
      {/* fondos negros (muros) */}
      <line x1="20" y1="10" x2="80" y2="10" stroke="#0b1220" strokeWidth="2.6" />
      <line x1="20" y1="140" x2="80" y2="140" stroke="#0b1220" strokeWidth="2.6" />
      {/* líneas de fondo interiores */}
      <line x1="20" y1="14" x2="80" y2="14" stroke="#f1f5f9" strokeWidth="0.8" />
      <line x1="20" y1="136" x2="80" y2="136" stroke="#f1f5f9" strokeWidth="0.8" />
      {/* líneas de saque */}
      <line x1="20" y1="42" x2="80" y2="42" stroke="#f1f5f9" strokeWidth="0.9" />
      <line x1="20" y1="108" x2="80" y2="108" stroke="#f1f5f9" strokeWidth="0.9" />
      {/* línea central de saque */}
      <line x1="50" y1="42" x2="50" y2="108" stroke="#f1f5f9" strokeWidth="0.8" />
      {/* red verde con postes */}
      <rect x="13" y="72.6" width="3" height="4.8" rx="0.8" fill="#334155" />
      <rect x="84" y="72.6" width="3" height="4.8" rx="0.8" fill="#334155" />
      <line x1="14" y1="75" x2="86" y2="75" stroke="#22c55e" strokeWidth="1.4" />

      {piezas.map((p) => {
        const meta = PIEZA_META[p.tipo];
        const esSel = p.id === seleccionada;
        return (
          <g
            key={p.id}
            transform={`translate(${p.x},${p.y})`}
            onPointerDown={(e) => { e.preventDefault(); (e.target as Element).setPointerCapture?.(e.pointerId); arrastrando.current = p.id; setSeleccionada(p.id); }}
            style={{ cursor: "grab" }}
          >
            {esSel && <circle r="5" fill="none" stroke="#a3e635" strokeWidth="0.6" strokeDasharray="1.2 0.9" />}
            {meta.forma === "cono" ? (
              <polygon points="0,-3.2 2.6,2.4 -2.6,2.4" fill={meta.color} stroke="#0b1220" strokeWidth="0.4" />
            ) : (
              <circle r={meta.forma === "pelota" ? 1.9 : 3.4} fill={meta.color} stroke="#0b1220" strokeWidth="0.5" />
            )}
            {p.etiqueta && (
              <text y="1.2" textAnchor="middle" fontSize="2.4" fontWeight="900" fill={meta.texto}>{p.etiqueta.slice(0, 3)}</text>
            )}
          </g>
        );
      })}
    </svg>
  );

  const editorPieza = sel && (
    <div className="mt-3 flex flex-wrap items-end gap-2 rounded-2xl border border-lime-400/30 bg-lime-400/5 p-3">
      <Campo label={`Pieza: ${PIEZA_META[sel.tipo].label}`} className="min-w-32 flex-1">
        <input
          value={sel.etiqueta || ""}
          onChange={(e) => setPiezas((ps) => ps.map((p) => (p.id === sel.id ? { ...p, etiqueta: e.target.value.slice(0, 3) } : p)))}
          placeholder="Etiqueta (A1, B2…)"
          className={inputCls}
        />
      </Campo>
      <button onClick={() => { setPiezas((ps) => ps.filter((p) => p.id !== sel.id)); setSeleccionada(null); }} className={btnSecundario}><Trash2 size={14} /> Sacar pieza</button>
      <button onClick={() => setSeleccionada(null)} className={btnSecundario}>Listo</button>
    </div>
  );

  const guardado = (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">Guardar jugada actual</p>
        <div className="mt-2 flex gap-2">
          <input value={nombreJugada} onChange={(e) => setNombreJugada(e.target.value)} placeholder="Ej: Salida de drive + globo" className={`${inputCls} min-w-0 flex-1`} />
          <button onClick={guardarJugada} className={btnPrimario}><Save size={14} /> Guardar</button>
        </div>
        {aviso && <p className="mt-2 text-xs text-lime-300">{aviso}</p>}
      </div>
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">Jugadas guardadas ({guardadas.length})</p>
        {guardadas.length === 0 && <p className="mt-2 text-xs text-slate-500">Todavía no guardaste jugadas.</p>}
        <ul className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
          {guardadas.map((j) => (
            <li key={j.id} className="flex items-center gap-2 text-xs">
              <button onClick={() => abrirJugada(j.id)} className="min-w-0 flex-1 truncate rounded-xl bg-slate-800 px-3 py-2 text-left font-bold text-white hover:bg-slate-700">{j.nombre} <span className="font-normal text-slate-500">· {j.piezas.length} piezas</span></button>
              <button aria-label={`Borrar ${j.nombre}`} onClick={() => borrarJugada(j.id)} className="rounded-lg bg-slate-800 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={12} /></button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  if (pantallaCompleta) {
    return (
      <div className="fixed inset-0 z-[80] overflow-y-auto bg-[#070b14] p-4 sm:p-6">
        <div className="mx-auto max-w-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-black text-white">📋 Pizarrón táctico · pantalla completa</h3>
            {herramientas}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-700">{cancha}</div>
          {editorPieza}
          <p className="text-center text-xs text-slate-500">Arrastrá las piezas con el dedo o el mouse. Tocá “Salir” para volver.</p>
        </div>
      </div>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-lg font-black text-white">📋 Pizarrón táctico · cancha de pádel</h3>
        {herramientas}
      </div>
      <p className="mt-1 text-xs text-slate-400">Arrastrá a los jugadores, la pelota y los conos por la cancha para armar jugadas. Tocá una pieza para cambiarle el nombre o sacarla, o abrilo en pantalla completa.</p>

      <div className="mx-auto mt-4 max-w-xs overflow-hidden rounded-2xl border border-slate-700">
        {cancha}
      </div>

      {editorPieza}
      {guardado}
    </Card>
  );
}
