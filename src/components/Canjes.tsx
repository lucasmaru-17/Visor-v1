import { descontarStockPorRecompensa } from "../lib/club";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, CheckCircle2, Coins, Gift, Pencil, Plus, QrCode, Save, ScanLine, Ticket, Trash2,
} from "lucide-react";
import type { AppData, Jugador, Recompensa, TipoRecompensa } from "../lib/logic";
import { uid } from "../lib/logic";
import { balancesTodos, getCanjesConfig, historialOperaciones, nuevaRecompensa, qrTexto, resolverCodigoQR, type BalanceJugador } from "../lib/canje";
import { nombreMostrar, normalizarJugador } from "../lib/players";
import { Avatar, Badge, Card, Empty, Modal, StatCard, inputCls, labelCls } from "./ui";
import { QrImage } from "./Qr";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";

const TIPO_ICONO: Record<TipoRecompensa, string> = { turno: "🎾", descuento: "🏷️", producto: "🎁", otro: "⭐" };
const TIPO_COLOR: Record<TipoRecompensa, string> = { turno: "#38bdf8", descuento: "#fbbf24", producto: "#a3e635", otro: "#f472b6" };

function setCanjes(setData: SetData, fn: (cfg: ReturnType<typeof getCanjesConfig>) => Partial<ReturnType<typeof getCanjesConfig>>) {
  setData((d) => ({ ...d, canjes_config: { ...getCanjesConfig(d), ...fn(getCanjesConfig(d)) } }));
}

export default function CanjesView({ data, setData }: { data: AppData; setData: SetData }) {
  const cfg = getCanjesConfig(data);
  const balances = useMemo(() => balancesTodos(data), [data]);
  const historial = useMemo(() => historialOperaciones(data), [data]);
  const [panelJugador, setPanelJugador] = useState<Jugador | null>(null);
  const [recompensaForm, setRecompensaForm] = useState<Recompensa | null>(null);
  const [codigo, setCodigo] = useState("");
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [carga, setCarga] = useState({ puntos: 100, motivo: "" });
  const [puntosCfg, setPuntosCfg] = useState({ partido: cfg.puntosPorPartido, victoria: cfg.puntosPorVictoria });
  const bufferRef = useRef<{ texto: string; ultimo: number }>({ texto: "", ultimo: 0 });

  const resolver = (raw: string) => {
    const jugador = resolverCodigoQR(data, raw);
    if (!jugador) {
      setNotice({ text: `No se encontró ningún jugador con el código "${raw.trim()}".`, error: true });
      return;
    }
    setPanelJugador(jugador);
    setNotice({ text: `QR reconocido: ${nombreMostrar(normalizarJugador(jugador))} · Socio N° ${jugador.numeroSocio || "—"}.` });
  };

  // Los lectores QR USB escriben el código de golpe y terminan con Enter.
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      const ahora = Date.now();
      if (e.key === "Enter") {
        const buf = bufferRef.current;
        if (buf.texto.length >= 6) resolver(buf.texto);
        bufferRef.current = { texto: "", ultimo: 0 };
        return;
      }
      if (e.key.length !== 1) return;
      const buf = bufferRef.current;
      if (ahora - buf.ultimo > 400) buf.texto = "";
      buf.texto += e.key;
      buf.ultimo = ahora;
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const guardarPuntosCfg = () => {
    setCanjes(setData, () => ({ puntosPorPartido: puntosCfg.partido, puntosPorVictoria: puntosCfg.victoria }));
    setNotice({ text: `Regla de puntos actualizada: ${puntosCfg.partido} por jugar y ${puntosCfg.victoria} extra por ganar.` });
  };

  const cargarPuntos = (jugador: Jugador) => {
    if (!Number.isInteger(carga.puntos) || carga.puntos === 0) { setNotice({ text: "Ingresá puntos distintos de cero (negativos para restar).", error: true }); return; }
    if (!carga.motivo.trim()) { setNotice({ text: "El motivo de la carga es obligatorio.", error: true }); return; }
    setCanjes(setData, (c) => ({ cargas: [...c.cargas, { id: uid("carga"), jugadorId: jugador.id, puntos: carga.puntos, motivo: carga.motivo.trim(), fecha: new Date().toISOString() }] }));
    setCarga({ puntos: 100, motivo: "" });
    setNotice({ text: `Se cargaron ${carga.puntos > 0 ? "+" : ""}${carga.puntos} pts a ${nombreMostrar(normalizarJugador(jugador))}.` });
  };

  const canjear = (jugador: Jugador, recompensa: Recompensa) => {
    const balance = balances.find((b) => b.jugador.id === jugador.id);
    if (!balance || balance.disponible < recompensa.costo) { setNotice({ text: `Saldo insuficiente: ${nombreMostrar(normalizarJugador(jugador))} tiene ${balance?.disponible ?? 0} pts y "${recompensa.nombre}" cuesta ${recompensa.costo}.`, error: true }); return; }
    if (!confirm(`¿Canjear "${recompensa.nombre}" (${recompensa.costo} pts) para ${nombreMostrar(normalizarJugador(jugador))}?`)) return;
    setCanjes(setData, (c) => ({ canjes: [{ id: uid("canje"), jugadorId: jugador.id, recompensaId: recompensa.id, nombre: recompensa.nombre, costo: recompensa.costo, fecha: new Date().toISOString(), estado: "pendiente" as const }, ...c.canjes] }));
    setNotice({ text: `Canje registrado: "${recompensa.nombre}" quedó pendiente de entrega.` });
  };

  const estadoCanje = (id: string, estado: "entregado" | "cancelado") => {
    let extra = "";
    if (estado === "entregado") {
      const canje = cfg.canjes.find((x) => x.id === id);
      const recompensa = cfg.catalogo.find((r) => r.id === canje?.recompensaId);
      const avisoStock = descontarStockPorRecompensa(setData, data, recompensa, canje?.nombre || recompensa?.nombre || "recompensa");
      extra = avisoStock ? ` ${avisoStock}` : "";
    }
    setCanjes(setData, (c) => ({ canjes: c.canjes.map((x) => (x.id === id ? { ...x, estado } : x)) }));
    setNotice({ text: (estado === "entregado" ? "Canje marcado como entregado." : "Canje cancelado: los puntos vuelven al saldo.") + extra });
  };

  const guardarRecompensa = () => {
    if (!recompensaForm) return;
    if (!recompensaForm.nombre.trim()) { setNotice({ text: "La recompensa necesita un nombre.", error: true }); return; }
    if (!Number.isFinite(recompensaForm.costo) || recompensaForm.costo < 1) { setNotice({ text: "El costo debe ser mayor a 0.", error: true }); return; }
    setCanjes(setData, (c) => ({ catalogo: c.catalogo.some((r) => r.id === recompensaForm.id) ? c.catalogo.map((r) => (r.id === recompensaForm.id ? { ...recompensaForm, nombre: recompensaForm.nombre.trim() } : r)) : [...c.catalogo, { ...recompensaForm, nombre: recompensaForm.nombre.trim() }] }));
    setRecompensaForm(null);
    setNotice({ text: "Catálogo de recompensas actualizado." });
  };

  const totalDisponible = balances.reduce((n, b) => n + b.disponible, 0);
  const pendientes = cfg.canjes.filter((c) => c.estado === "pendiente").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><Coins className="text-lime-400" size={25} /> Canjes</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Sistema de puntos del club: se gana jugando (torneos y desafíos), se puede cargar por QR y se canjea por turnos, descuentos y productos.</p>
        </div>
        <div className="flex items-end gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-3">
          <div><label className={labelCls} htmlFor="pts-partido">Pts por jugar</label><input id="pts-partido" type="number" className={`${inputCls} !w-24`} value={puntosCfg.partido} onChange={(e) => setPuntosCfg({ ...puntosCfg, partido: Number(e.target.value) })} /></div>
          <div><label className={labelCls} htmlFor="pts-victoria">Pts extra por ganar</label><input id="pts-victoria" type="number" className={`${inputCls} !w-24`} value={puntosCfg.victoria} onChange={(e) => setPuntosCfg({ ...puntosCfg, victoria: Number(e.target.value) })} /></div>
          <button onClick={guardarPuntosCfg} className={secondary}><Save size={14} /> Guardar</button>
        </div>
      </div>
      {notice && <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</p>}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Puntos en circulación" value={totalDisponible} sub="Saldo disponible total" />
        <StatCard label="Canjes pendientes" value={pendientes} sub="Esperando entrega" accent="#fbbf24" />
        <StatCard label="Recompensas activas" value={cfg.catalogo.filter((r) => r.activo).length} sub="En el catálogo" accent="#38bdf8" />
        <StatCard label="Socios con puntos" value={balances.filter((b) => b.disponible > 0).length} sub="Pueden canjear hoy" accent="#fb7185" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[400px_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card className="relative overflow-hidden p-5">
            <div className="pointer-events-none absolute inset-0 opacity-10" style={{ backgroundImage: "repeating-linear-gradient(-45deg, #a3e635 0 2px, transparent 2px 12px)" }} />
            <div className="relative">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><ScanLine size={18} className="animate-pulse-dot text-lime-400" /> Escanear QR del carnet</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">Apoyá el lector sobre el carnet del socio: el código se detecta solo (los lectores USB escriben y aprietan Enter). También podés tipearlo.</p>
              <div className="mt-3 flex gap-2">
                <div className="relative flex-1">
                  <QrCode className="absolute left-3 top-3 text-slate-500" size={18} />
                  <input aria-label="Código QR del socio" className={`${inputCls} pl-10 font-mono2`} placeholder="PADCLUB:jug_1 o N° de socio" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { resolver(codigo); setCodigo(""); } }} />
                </div>
                <button onClick={() => { resolver(codigo); setCodigo(""); }} className={primary}><ScanLine size={15} /> Leer</button>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">El QR del carnet abre la ficha de puntos del socio: cargar puntos y canjear.</p>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Gift size={18} className="text-lime-400" /> Catálogo de recompensas</h3>
              <button onClick={() => setRecompensaForm(nuevaRecompensa())} className={secondary}><Plus size={14} /> Nueva</button>
            </div>
            <div className="mt-4 space-y-3">
              {cfg.catalogo.map((r) => (
                <div key={r.id} className={`flex items-start gap-3 rounded-2xl border p-3.5 ${r.activo ? "border-slate-700 bg-slate-950/70" : "border-slate-800 bg-slate-950/40 opacity-60"}`}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl" style={{ background: `${TIPO_COLOR[r.tipo]}22`, border: `1px solid ${TIPO_COLOR[r.tipo]}55` }}>{TIPO_ICONO[r.tipo]}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-white">{r.nombre}</p>
                      <span className="rounded-full px-2.5 py-0.5 font-display text-xs font-black text-slate-950" style={{ background: TIPO_COLOR[r.tipo] }}>{r.costo} pts</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{r.descripcion || "Sin descripción"}</p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button aria-label={`Editar ${r.nombre}`} onClick={() => setRecompensaForm({ ...r })} className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><Pencil size={13} /></button>
                    <button aria-label={r.activo ? `Desactivar ${r.nombre}` : `Activar ${r.nombre}`} onClick={() => setCanjes(setData, (c) => ({ catalogo: c.catalogo.map((x) => (x.id === r.id ? { ...x, activo: !x.activo } : x)) }))} className={`rounded-lg p-1.5 ${r.activo ? "bg-lime-400/15 text-lime-300" : "bg-slate-800 text-slate-500"}`}><CheckCircle2 size={13} /></button>
                    <button aria-label={`Eliminar ${r.nombre}`} onClick={() => { if (confirm(`¿Eliminar "${r.nombre}" del catálogo?`)) setCanjes(setData, (c) => ({ catalogo: c.catalogo.filter((x) => x.id !== r.id) })); }} className="rounded-lg bg-slate-800 p-1.5 text-rose-400 hover:bg-slate-700"><Trash2 size={13} /></button>
                  </div>
                </div>
              ))}
              {cfg.catalogo.length === 0 && <Empty icon={<Gift size={26} />} title="Sin recompensas" desc="Creá la primera recompensa del catálogo." />}
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="overflow-hidden">
            <div className="border-b border-slate-800 px-5 py-4">
              <h3 className="font-display font-bold text-white">Saldo de los socios</h3>
              <p className="text-xs text-slate-500">Ordenado por puntos disponibles. Clic en un socio para cargar puntos o canjear.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-sm">
                <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">Socio</th><th className="px-3 py-3 text-center">Jugó</th><th className="px-3 py-3 text-center">Ganó</th><th className="px-3 py-3 text-right">Por jugar</th><th className="px-3 py-3 text-right">Cargado</th><th className="px-3 py-3 text-right">Canjeado</th><th className="px-3 py-3 text-right">Disponible</th><th className="px-4 py-3 text-right">Acciones</th></tr></thead>
                <tbody>
                  {balances.map((b) => (
                    <tr key={b.jugador.id} className="border-t border-slate-800 hover:bg-slate-800/40">
                      <td className="px-4 py-2.5"><button onClick={() => setPanelJugador(b.jugador)} className="flex items-center gap-3 text-left"><Avatar nombre={nombreMostrar(b.jugador)} foto={b.jugador.foto} size={38} /><span><span className="block font-bold text-white hover:text-lime-400">{nombreMostrar(b.jugador)}</span><span className="text-[11px] text-slate-500">Socio N° {b.jugador.numeroSocio || "—"}</span></span></button></td>
                      <td className="px-3 py-2.5 text-center text-slate-300">{b.jugados}</td>
                      <td className="px-3 py-2.5 text-center text-lime-400">{b.ganados}</td>
                      <td className="px-3 py-2.5 text-right text-slate-300">{b.porPartidos}</td>
                      <td className="px-3 py-2.5 text-right text-sky-300">{b.manuales > 0 ? `+${b.manuales}` : "0"}</td>
                      <td className="px-3 py-2.5 text-right text-rose-300">{b.canjeado > 0 ? `−${b.canjeado}` : "0"}</td>
                      <td className="px-3 py-2.5 text-right"><span className={`font-display text-lg font-black ${b.disponible > 0 ? "text-lime-400" : "text-slate-500"}`}>{b.disponible}</span></td>
                      <td className="px-4 py-2.5 text-right"><button onClick={() => setPanelJugador(b.jugador)} className={`${secondary}`}>Abrir ficha</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Ticket size={18} className="text-lime-400" /> Últimas operaciones</h3>
            <div className="mt-4 space-y-2">
              {historial.slice(0, 12).map((o) => {
                const jugador = data.jugadores_catalogo.find((j) => j.id === o.jugadorId);
                return (
                  <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950/70 px-3.5 py-2.5 text-xs">
                    <Avatar nombre={jugador ? nombreMostrar(jugador) : "?"} foto={jugador?.foto} size={30} />
                    <span className="font-bold text-white">{jugador ? nombreMostrar(jugador) : o.jugadorId}</span>
                    <Badge color={o.tipo === "carga" ? "#0ea5e9" : "#a3e635"} text="#0b1220">{o.tipo === "carga" ? "Carga" : "Canje"}</Badge>
                    <span className="flex-1 text-slate-400">{o.detalle}{o.estado && o.estado !== "pendiente" ? ` · ${o.estado}` : ""}</span>
                    <span className={`font-display text-base font-black ${o.puntos >= 0 ? "text-lime-400" : "text-rose-400"}`}>{o.puntos > 0 ? "+" : ""}{o.puntos}</span>
                    <span className="text-slate-600">{new Date(o.fecha).toLocaleDateString("es-AR")}</span>
                  </div>
                );
              })}
              {historial.length === 0 && <p className="text-sm text-slate-500">Todavía no hay cargas ni canjes registrados.</p>}
            </div>
          </Card>
        </div>
      </div>

      {/* Panel del socio (se abre al escanear el QR) */}
      <Modal open={!!panelJugador} onClose={() => setPanelJugador(null)} title={panelJugador ? `Ficha de puntos · ${nombreMostrar(normalizarJugador(panelJugador))}` : "Ficha de puntos"} wide>
        {panelJugador && (() => {
          const b: BalanceJugador = balances.find((x) => x.jugador.id === panelJugador.id) || { jugador: panelJugador, jugados: 0, ganados: 0, porPartidos: 0, manuales: 0, canjeado: 0, disponible: 0, operaciones: 0 };
          const ops = historialOperaciones(data, panelJugador.id).slice(0, 8);
          return (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-700 bg-slate-950 p-4">
                  <QrImage value={qrTexto(panelJugador)} size={150} />
                  <p className="font-mono2 text-xs text-slate-400">{qrTexto(panelJugador)}</p>
                  <p className="text-[11px] text-slate-500">Socio N° {panelJugador.numeroSocio || "—"}</p>
                </div>
                <div className="space-y-3">
                  <div className="flex items-center gap-3"><Avatar nombre={nombreMostrar(panelJugador)} foto={panelJugador.foto} size={56} /><div><p className="font-display text-xl font-black text-white">{nombreMostrar(normalizarJugador(panelJugador))}</p><p className="text-xs text-slate-400">{panelJugador.categoria} · {panelJugador.genero} · {panelJugador.posicion}</p></div><span className="ml-auto rounded-2xl bg-lime-400/10 px-4 py-3 text-center"><span className="block font-display text-2xl font-black text-lime-400">{b.disponible}</span><span className="text-[10px] font-bold uppercase text-slate-400">pts disponibles</span></span></div>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-slate-950 p-2.5"><p className="font-display text-lg font-black text-white">{b.jugados}</p><p className="text-slate-500">Jugó</p></div>
                    <div className="rounded-xl bg-slate-950 p-2.5"><p className="font-display text-lg font-black text-lime-400">{b.ganados}</p><p className="text-slate-500">Ganó</p></div>
                    <div className="rounded-xl bg-slate-950 p-2.5"><p className="font-display text-lg font-black text-sky-300">+{b.manuales}</p><p className="text-slate-500">Cargado</p></div>
                    <div className="rounded-xl bg-slate-950 p-2.5"><p className="font-display text-lg font-black text-rose-300">−{b.canjeado}</p><p className="text-slate-500">Canjeado</p></div>
                  </div>
                  <div className="flex gap-2">
                    <div className="flex-1"><label className={labelCls} htmlFor="carga-puntos">Puntos a cargar</label><input id="carga-puntos" type="number" className={inputCls} value={carga.puntos} onChange={(e) => setCarga({ ...carga, puntos: Number(e.target.value) })} /></div>
                    <div className="flex-[2]"><label className={labelCls} htmlFor="carga-motivo">Motivo *</label><input id="carga-motivo" className={inputCls} value={carga.motivo} onChange={(e) => setCarga({ ...carga, motivo: e.target.value })} placeholder="Ej.: pago de cuota, bono por torneo…" /></div>
                    <button onClick={() => cargarPuntos(panelJugador)} className={`${primary} self-end`}><Plus size={15} /> Cargar</button>
                  </div>
                </div>
              </div>

              <div>
                <p className="font-display font-bold text-white">Canjear ahora</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {cfg.catalogo.filter((r) => r.activo).map((r) => {
                    const alcanza = b.disponible >= r.costo;
                    return (
                      <div key={r.id} className={`flex items-center gap-3 rounded-2xl border p-3.5 ${alcanza ? "border-slate-700 bg-slate-950/80" : "border-slate-800 bg-slate-950/40 opacity-70"}`}>
                        <span className="text-xl">{TIPO_ICONO[r.tipo]}</span>
                        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{r.nombre}</p><p className="text-xs text-slate-500">{r.costo} pts{alcanza ? "" : " · no alcanza"}</p></div>
                        <button disabled={!alcanza} onClick={() => canjear(panelJugador, r)} className={`rounded-full px-3.5 py-2 text-xs font-black ${alcanza ? "bg-lime-400 text-slate-950 hover:bg-lime-300" : "bg-slate-800 text-slate-500"}`}>Canjear</button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="font-display font-bold text-white">Movimientos del socio</p>
                <div className="mt-2 space-y-1.5">
                  {ops.map((o) => (
                    <div key={o.id} className="flex items-center gap-2 rounded-lg bg-slate-950/70 px-3 py-2 text-xs">
                      <Badge color={o.tipo === "carga" ? "#0ea5e9" : "#a3e635"} text="#0b1220">{o.tipo === "carga" ? "Carga" : "Canje"}</Badge>
                      <span className="flex-1 truncate text-slate-300">{o.detalle}{o.estado && o.estado !== "pendiente" ? ` · ${o.estado}` : ""}</span>
                      {o.tipo === "canje" && o.estado === "pendiente" && (
                        <span className="flex gap-1">
                          <button onClick={() => estadoCanje(o.id, "entregado")} className="rounded-full bg-lime-400/15 px-2.5 py-1 font-bold text-lime-300 hover:bg-lime-400/30">Entregar</button>
                          <button onClick={() => estadoCanje(o.id, "cancelado")} className="rounded-full bg-rose-400/10 px-2.5 py-1 font-bold text-rose-300 hover:bg-rose-400/25">Cancelar</button>
                        </span>
                      )}
                      <span className={`font-bold ${o.puntos >= 0 ? "text-lime-400" : "text-rose-400"}`}>{o.puntos > 0 ? "+" : ""}{o.puntos}</span>
                      <span className="text-slate-600">{new Date(o.fecha).toLocaleDateString("es-AR")}</span>
                    </div>
                  ))}
                  {ops.length === 0 && <p className="text-xs text-slate-500">Sin movimientos todavía.</p>}
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal open={!!recompensaForm} onClose={() => setRecompensaForm(null)} title={cfg.catalogo.some((r) => r.id === recompensaForm?.id) ? "Editar recompensa" : "Nueva recompensa"}>
        {recompensaForm && (
          <div className="space-y-4">
            <div><label className={labelCls} htmlFor="rew-nombre">Nombre</label><input id="rew-nombre" className={inputCls} value={recompensaForm.nombre} onChange={(e) => setRecompensaForm({ ...recompensaForm, nombre: e.target.value })} placeholder="Ej.: Turno de cancha (1 hora)" /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><label className={labelCls} htmlFor="rew-costo">Costo en puntos</label><input id="rew-costo" type="number" min={1} className={inputCls} value={recompensaForm.costo} onChange={(e) => setRecompensaForm({ ...recompensaForm, costo: Number(e.target.value) })} /></div>
              <div><label className={labelCls} htmlFor="rew-tipo">Tipo</label><select id="rew-tipo" className={inputCls} value={recompensaForm.tipo} onChange={(e) => setRecompensaForm({ ...recompensaForm, tipo: e.target.value as TipoRecompensa })}><option value="turno">Turno de cancha</option><option value="descuento">Descuento</option><option value="producto">Producto</option><option value="otro">Otro</option></select></div>
            </div>
            <div><label className={labelCls} htmlFor="rew-desc">Descripción</label><textarea id="rew-desc" rows={2} className={inputCls} value={recompensaForm.descripcion} onChange={(e) => setRecompensaForm({ ...recompensaForm, descripcion: e.target.value })} /></div>
            <div className="flex items-center justify-between gap-2"><p className="text-xs text-slate-500">Los canjes ya hechos conservan el costo que tenían al momento.</p><button onClick={guardarRecompensa} className={primary}><Save size={15} /> Guardar</button></div>
          </div>
        )}
      </Modal>
    </div>
  );
}

