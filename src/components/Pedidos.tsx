import { useRef, useState } from "react";
import {
  Bell, Bike, CheckCheck, ChefHat, ClipboardList, Clock, Coffee, Copy, ExternalLink, Printer, QrCode,
  ShoppingBag, Trash2, Utensils, Wallet, X,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import type * as club from "../lib/club";
import type { EstadoPedido, Pedido } from "../lib/tipos";
import type { ModoBackend } from "../lib/api";
import {
  cambiarEstadoPedido, cantidadItems, cobrarPedido, crearPedido, esDeCancha, etiquetaEstado, lugarCorto, lugarLargo,
  lugaresQueMasPiden, pedidosAbiertos, pedidosConfig, pedidosPorDia, productosMasPedidos, quitarPedido,
  recaudacionPedidos, sonarCampana, sonarPedido, textoPedido, totalItems, turnoActualDeCancha, urlMenuDigital,
} from "../lib/pedidos";
import { nombresCanchas } from "../lib/canchas";
import { useUrlRed } from "../lib/red";
import { Aviso, Campo, PageHeader, Pill, Tabs, btnPeligro, btnPrimario, btnSecundario } from "./comunes";
import { Card, inputCls, Modal } from "./ui";
import { QrImage } from "./Qr";
import { ListaProductos, SelectorDestino, useCarrito, type Destino } from "./PedidoBits";

type Vista = "activos" | "armar" | "historial" | "menu";
const VISTA_POR_TAB: Record<string, Vista> = { pedidos: "activos", pedidos_armar: "armar", pedidos_historial: "historial", pedidos_menu: "menu" };
const $ = (n: number) => `$${n.toLocaleString("es-AR")}`;

type Props = { data: AppData; setData: club.SetData; tab?: string; go?: (v: string) => void; backend?: ModoBackend };

export default function PedidosView({ data, setData, tab, go, backend }: Props) {
  const [local, setLocal] = useState<Vista>(VISTA_POR_TAB[tab || "pedidos"] || "activos");
  const vista = go ? VISTA_POR_TAB[tab || "pedidos"] || "activos" : local;
  const abiertos = pedidosAbiertos(data);

  const cambiar = (v: string) => {
    setLocal(v as Vista);
    const entrada = Object.entries(VISTA_POR_TAB).find(([, val]) => val === v);
    if (entrada && go) go(entrada[0]);
  };

  const tabs = [
    { id: "activos", label: "Pedidos en curso", icon: <Bell size={15} />, badge: abiertos.filter((p) => p.estado === "nuevo").length || undefined },
    { id: "armar", label: "Armar pedido", icon: <ClipboardList size={15} /> },
    { id: "historial", label: "Historial y caja", icon: <Wallet size={15} /> },
    { id: "menu", label: "Página del cliente · QR", icon: <QrCode size={15} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Coffee size={25} className="text-lime-400" />}
        titulo="Pedidos"
        descripcion="Lo que piden los clientes desde una cancha o sin cancha (mostrador, mesa, para llevar): llega la notificación, se prepara, se entrega y al cobrarlo entra a Caja y descuenta Stock."
      >
        <button onClick={() => cambiar("armar")} className={btnPrimario}><Utensils size={15} /> Tomar pedido</button>
        <button onClick={() => cambiar("menu")} className={btnSecundario}><QrCode size={15} /> Página del cliente</button>
      </PageHeader>

      <Tabs items={tabs} value={vista} onChange={cambiar} />

      {vista === "activos" && <Activos data={data} setData={setData} abiertos={abiertos} go={go} />}
      {vista === "armar" && <Armar data={data} setData={setData} onListo={() => cambiar("activos")} />}
      {vista === "historial" && <Historial data={data} setData={setData} />}
      {vista === "menu" && <PaginaCliente data={data} setData={setData} backend={backend} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pedidos en curso                                                    */
/* ------------------------------------------------------------------ */
const minutos = (p: Pedido) => Math.max(0, Math.round((Date.now() - new Date(p.creado).getTime()) / 60000));

function Activos({ data, setData, abiertos, go }: { data: AppData; setData: club.SetData; abiertos: Pedido[]; go?: (v: string) => void }) {
  const [cobrar, setCobrar] = useState<Pedido | null>(null);
  const [metodo, setMetodo] = useState("Efectivo");
  const [aviso, setAviso] = useState<string | null>(null);

  if (!abiertos.length) {
    return (
      <Card className="p-8">
        <p className="font-display text-xl font-black text-white">No hay pedidos pendientes 🎾</p>
        <p className="mt-2 max-w-xl text-sm text-slate-400">Cuando un cliente pida algo desde una cancha, desde su celular o en el mostrador, aparece acá con la campana. Podés probarlo con «Tomar pedido».</p>
        {go && <button onClick={() => go("pedidos_armar")} className={`${btnPrimario} mt-4`}><Utensils size={15} /> Tomar pedido</button>}
      </Card>
    );
  }

  const siguiente: Record<string, EstadoPedido | null> = { nuevo: "preparando", preparando: "encamino", encamino: null };
  const etiquetaSig: Record<string, string> = { nuevo: "Empezar a preparar", preparando: "Marcar en camino" };

  return (
    <div className="space-y-4">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-2">
        {abiertos.map((p) => {
          const est = etiquetaEstado(p.estado);
          const mins = minutos(p);
          const sig = siguiente[p.estado];
          const retrasado = p.estado !== "nuevo" && mins > 25;
          return (
            <Card key={p.id} className={`overflow-hidden ${p.estado === "nuevo" ? "border-amber-500/50" : ""}`}>
              <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950/60 px-4 py-3">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-display text-lg font-black ${esDeCancha(p) ? "bg-lime-400 text-slate-950" : "bg-sky-400 text-slate-950"}`}>{lugarCorto(p)}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-black text-white">{lugarLargo(p)}</p>
                  <p className="truncate text-xs text-slate-400">{p.cliente !== lugarLargo(p) ? p.cliente : esDeCancha(p) ? "Cancha" : "Sin cancha"}{p.codigo ? ` · ${p.codigo}` : ""}</p>
                </div>
                <span className="rounded-full px-2.5 py-1 text-[11px] font-black" style={{ background: est.color, color: est.texto }}>{est.label}</span>
              </div>
              <div className="px-4 py-4">
                <ul className="space-y-1.5">
                  {p.items.map((i, idx) => (
                    <li key={`${i.itemId}-${idx}`} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-slate-200"><strong className="font-display text-lime-300">{i.cantidad}×</strong> {i.nombre}</span>
                      <span className="font-mono2 text-xs text-slate-500">{$(i.precio * i.cantidad)}</span>
                    </li>
                  ))}
                </ul>
                {p.notas && <p className="mt-3 rounded-xl border border-amber-500/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">📝 {p.notas}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <Pill tono={p.origen === "celular" ? "sky" : "slate"}>{p.origen === "celular" ? "Pedido desde el celular" : "Cargado en mostrador"}</Pill>
                  <span className={`inline-flex items-center gap-1 ${retrasado ? "font-bold text-rose-300" : ""}`}><Clock size={13} /> {mins} min · {p.hora}</span>
                  <span className="ml-auto font-display text-base font-black text-white">{$(p.total)}</span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  {sig && <button onClick={() => cambiarEstadoPedido(setData, p.id, sig)} className={btnPrimario}>{p.estado === "nuevo" ? <ChefHat size={14} /> : <Bike size={14} />} {etiquetaSig[p.estado]}</button>}
                  {p.estado === "encamino" && <button onClick={() => cambiarEstadoPedido(setData, p.id, "entregado")} className={btnPrimario}><CheckCheck size={14} /> Marcar entregado</button>}
                  {!p.cobrado && <button onClick={() => { setCobrar(p); setMetodo("Efectivo"); }} className={btnSecundario}><Wallet size={14} /> Cobrar</button>}
                  <button onClick={() => { if (confirm(`¿Cancelar el pedido de ${lugarLargo(p)}?`)) cambiarEstadoPedido(setData, p.id, "cancelado"); }} className={btnPeligro}><X size={14} /> Cancelar</button>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={!!cobrar} onClose={() => setCobrar(null)} title={cobrar ? `Cobrar pedido · ${lugarLargo(cobrar)}` : ""}>
        {cobrar && (
          <div className="space-y-4">
            <ul className="space-y-1 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm">
              {cobrar.items.map((i, idx) => <li key={idx} className="flex justify-between gap-3"><span className="text-slate-300">{i.cantidad} × {i.nombre}</span><span className="font-mono2 text-slate-400">{$(i.precio * i.cantidad)}</span></li>)}
              <li className="mt-2 flex justify-between border-t border-slate-800 pt-2 font-display text-lg font-black text-white"><span>Total</span><span>{$(cobrar.total)}</span></li>
            </ul>
            <Campo label="Medio de pago">
              <div className="flex flex-wrap gap-2">
                {["Efectivo", "Mercado Pago", "Transferencia", "Cuenta corriente"].map((m) => <button key={m} onClick={() => setMetodo(m)} className={`rounded-full px-3.5 py-2 text-xs font-bold ${metodo === m ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{m}</button>)}
              </div>
            </Campo>
            <Aviso tipo="info">Al confirmar se registra el ingreso en Caja (categoría Cantina) y se descuenta el stock de cada producto.</Aviso>
            <button onClick={() => { const m = cobrarPedido(setData, data, cobrar.id, metodo); setAviso(m || `Pedido cobrado: ${$(cobrar.total)} (${metodo}).`); setCobrar(null); }} className={`${btnPrimario} w-full`}><CheckCheck size={15} /> Confirmar cobro de {$(cobrar.total)}</button>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Armar pedido (mostrador)                                            */
/* ------------------------------------------------------------------ */
function Armar({ data, setData, onListo }: { data: AppData; setData: club.SetData; onListo: () => void }) {
  const canchas = nombresCanchas(data);
  const [destino, setDestino] = useState<Destino>({ esCancha: true, nombre: canchas[0] || "Cancha 1" });
  const [cliente, setCliente] = useState("");
  const [notas, setNotas] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const carrito = useCarrito();

  const sugerido = destino.esCancha ? turnoActualDeCancha(data, destino.nombre) : "";
  const total = totalItems(carrito.items);
  const listoParaEnviar = carrito.items.length > 0 && destino.nombre.trim().length > 0;

  const enviar = () => {
    if (!carrito.items.length) { setAviso("Agregá al menos un producto al pedido."); return; }
    if (!destino.nombre.trim()) { setAviso("Elegí una cancha o escribí el cliente o lugar."); return; }
    crearPedido(setData, { cancha: destino.nombre, esCancha: destino.esCancha, cliente: destino.esCancha ? cliente || sugerido : "", items: carrito.items, notas, origen: "mostrador" });
    sonarPedido(data, 1);
    carrito.vaciar(); setCliente(""); setNotas("");
    onListo();
  };

  return (
    <div className="space-y-4">
      {aviso && <Aviso tipo="error">{aviso}</Aviso>}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h3 className="font-display text-lg font-black text-white">1 · ¿Para dónde?</h3>
          <div className="mt-3"><SelectorDestino data={data} setData={setData} valor={destino} onChange={setDestino} esStaff /></div>
          <div className="mt-5 space-y-3">
            {destino.esCancha && (
              <Campo label="Cliente (opcional)">
                <input className={inputCls} value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder={sugerido || "Nombre de quien pide"} list="jugadores-pedido" />
                <datalist id="jugadores-pedido">{data.jugadores_catalogo.map((j) => <option key={j.id} value={j.apodo && j.usarApodo ? j.apodo : `${j.nombre} ${j.apellido || ""}`.trim()} />)}</datalist>
                {sugerido && !cliente && <p className="mt-1.5 text-[11px] text-lime-300">Turno actual de esa cancha: {sugerido}</p>}
              </Campo>
            )}
            <Campo label="Notas del pedido"><textarea className={`${inputCls} min-h-20`} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Sin hielo, bien fría…" /></Campo>
          </div>
        </Card>
        <Card className="p-5 lg:col-span-2">
          <h3 className="font-display text-lg font-black text-white">2 · ¿Qué pide?</h3>
          <p className="mb-4 mt-1 text-xs text-slate-400">Sale del stock del club (Caja → Stock). Lo agotado no se puede pedir.</p>
          <ListaProductos stock={data.stock || []} items={carrito.items} onSumar={carrito.sumar} onRestar={carrito.restar} />
        </Card>
      </div>

      <Card className="sticky bottom-4 p-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Pedido para {destino.nombre.trim() || "…"}</p>
            <p className="truncate text-sm text-slate-300">{carrito.items.length ? `${cantidadItems(carrito.items)} productos · ${carrito.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(", ")}` : "Todavía no elegiste nada"}</p>
          </div>
          <p className="font-display text-2xl font-black text-white">{$(total)}</p>
          <button onClick={enviar} disabled={!listoParaEnviar} className={btnPrimario}><ShoppingBag size={15} /> Enviar pedido</button>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Historial                                                           */
/* ------------------------------------------------------------------ */
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function Historial({ data, setData }: { data: AppData; setData: club.SetData }) {
  const [fecha, setFecha] = useState(iso(new Date()));
  const [detalle, setDetalle] = useState<Pedido | null>(null);
  const delDia = pedidosPorDia(data, fecha).slice().sort((a, b) => b.creado.localeCompare(a.creado));
  const top = productosMasPedidos(data);
  const lugares = lugaresQueMasPiden(data);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Campo label="Ver el día" className="w-44"><input type="date" className={inputCls} value={fecha} onChange={(e) => setFecha(e.target.value)} /></Campo>
          <div className="flex flex-wrap gap-2">
            {[0, -1, -2].map((o) => { const d = new Date(); d.setDate(d.getDate() + o); const v = iso(d); return <button key={o} onClick={() => setFecha(v)} className={`rounded-full px-3.5 py-2 text-xs font-bold ${fecha === v ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{o === 0 ? "Hoy" : o === -1 ? "Ayer" : "Anteayer"}</button>; })}
          </div>
          <div className="text-right">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Recaudado en cantina</p>
            <p className="font-display text-2xl font-black text-lime-400">{$(recaudacionPedidos(data, fecha))}</p>
            <p className="text-[11px] text-slate-500">{delDia.length} pedidos</p>
          </div>
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="font-display font-black text-white">Pedidos del {fecha.split("-").reverse().join("/")}</h3>
        {delDia.length === 0 ? <p className="mt-3 text-sm text-slate-400">No hubo pedidos ese día.</p> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-slate-800 text-left text-[10px] font-black uppercase tracking-wider text-slate-500"><th className="py-2">Hora</th><th>Lugar</th><th>Cliente</th><th>Pedido</th><th>Estado</th><th className="text-right">Total</th><th /></tr></thead>
              <tbody>
                {delDia.map((p) => { const est = etiquetaEstado(p.estado); return (
                  <tr key={p.id} className="border-b border-slate-900">
                    <td className="py-2.5 font-mono2 text-xs text-slate-400">{p.hora}</td>
                    <td className="font-bold text-white">{lugarLargo(p)}</td>
                    <td className="text-slate-300">{p.cliente !== lugarLargo(p) ? p.cliente : "—"}</td>
                    <td className="max-w-[260px] truncate text-slate-400">{p.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(", ")}</td>
                    <td><span className="rounded-full px-2 py-0.5 text-[10px] font-black" style={{ background: est.color, color: est.texto }}>{est.label}{p.cobrado ? " · cobrado" : ""}</span></td>
                    <td className="text-right font-mono2 text-white">{$(p.total)}</td>
                    <td className="pl-2 text-right"><button onClick={() => setDetalle(p)} className="text-xs font-bold text-lime-400 hover:underline">Ver</button></td>
                  </tr>
                ); })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-display font-black text-white">Lo más pedido del club</h3>
          <ul className="mt-3 space-y-2">
            {top.length === 0 && <li className="text-sm text-slate-400">Todavía no hay pedidos registrados.</li>}
            {top.map((t, i) => <li key={t.nombre} className="flex items-center gap-3 text-sm"><span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-800 font-mono2 text-[11px] font-bold text-lime-300">{i + 1}</span><span className="min-w-0 flex-1 truncate text-slate-200">{t.nombre}</span><span className="text-xs text-slate-500">{t.cantidad} u.</span><span className="font-mono2 text-xs text-slate-300">{$(t.monto)}</span></li>)}
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="font-display font-black text-white">Lugares que más piden</h3>
          <ul className="mt-3 space-y-2">
            {lugares.map((c) => <li key={c.lugar} className="flex items-center gap-3 text-sm"><span className="min-w-0 flex-1 truncate text-slate-200">{c.lugar}</span><span className="text-xs text-slate-500">{c.pedidos} pedidos</span><span className="font-mono2 text-xs text-slate-300">{$(c.monto)}</span></li>)}
          </ul>
          <p className="mt-4 text-xs text-slate-500">Dato útil para decidir qué reponer primero y a qué canchas llegar más rápido.</p>
        </Card>
      </div>

      <Modal open={!!detalle} onClose={() => setDetalle(null)} title={detalle ? `Pedido ${lugarLargo(detalle)} · ${detalle.hora}` : ""}>
        {detalle && (
          <div className="space-y-4">
            <ul className="space-y-1 rounded-xl border border-slate-800 bg-slate-950 p-4 text-sm">
              {detalle.items.map((i, idx) => <li key={idx} className="flex justify-between gap-3 text-slate-300"><span>{i.cantidad} × {i.nombre}</span><span className="font-mono2 text-slate-400">{$(i.precio * i.cantidad)}</span></li>)}
              <li className="mt-2 flex justify-between border-t border-slate-800 pt-2 font-display text-lg font-black text-white"><span>Total</span><span>{$(detalle.total)}</span></li>
            </ul>
            {detalle.notas && <p className="rounded-xl bg-slate-950 p-3 text-xs text-amber-200">📝 {detalle.notas}</p>}
            <p className="text-xs text-slate-500">{detalle.cliente !== lugarLargo(detalle) ? `Cliente: ${detalle.cliente} · ` : ""}Llegó {detalle.origen === "celular" ? "desde el celular" : "desde el mostrador"} · {detalle.cobrado ? `Cobrado (${detalle.metodo})` : "Sin cobrar"}</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => { void navigator.clipboard?.writeText(textoPedido(detalle, data.club.nombre)); }} className={btnSecundario}><Copy size={14} /> Copiar detalle</button>
              {!detalle.cobrado && <button onClick={() => { cobrarPedido(setData, data, detalle.id, "Efectivo"); setDetalle(null); }} className={btnPrimario}><Wallet size={14} /> Cobrar ahora</button>}
              <button onClick={() => { if (confirm("¿Borrar este pedido del historial?")) { quitarPedido(setData, detalle.id); setDetalle(null); } }} className={btnPeligro}><Trash2 size={14} /> Borrar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página del cliente · QR                                              */
/* ------------------------------------------------------------------ */
function PaginaCliente({ data, setData, backend }: { data: AppData; setData: club.SetData; backend?: ModoBackend }) {
  const canchas = nombresCanchas(data);
  const config = pedidosConfig(data);
  const [cancha, setCancha] = useState<string>("");
  const [grande, setGrande] = useState(false);
  const [urlRed, setUrlRed] = useState(config.urlRed || "");
  const [recordatorio, setRecordatorio] = useState(config.recordatorio);
  const [guardado, setGuardado] = useState(false);
  const sonidoActual = (config as { sonido?: { modo?: "default" | "custom"; audio?: string | null; nombre?: string } }).sonido;
  const [modoSonido, setModoSonido] = useState<"default" | "custom">(sonidoActual?.modo === "custom" && sonidoActual.audio ? "custom" : "default");
  const [audioCustom, setAudioCustom] = useState<string | null>(sonidoActual?.audio || null);
  const [nombreAudio, setNombreAudio] = useState(sonidoActual?.nombre || "");
  const [avisoSonido, setAvisoSonido] = useState<string | null>(null);
  const audioRef = useRef<HTMLInputElement>(null);

  const red = useUrlRed(data);
  const base = urlRed.trim() ? (/^https?:\/\//i.test(urlRed.trim()) ? urlRed.trim() : `http://${urlRed.trim()}`) : red.base;
  const link = urlMenuDigital(base, cancha || undefined);
  const enRed = !!urlRed.trim() || !red.esLocal;
  const hayBackend = backend === "python";

  const guardar = () => {
    const sonido = modoSonido === "custom" && audioCustom
      ? { modo: "custom" as const, audio: audioCustom, nombre: nombreAudio.trim() || "Sonido personalizado" }
      : { modo: "default" as const, audio: null, nombre: "" };
    setData((d) => ({ ...d, pedidos_config: { ...pedidosConfig(d), urlRed: urlRed.trim(), recordatorio: Math.max(0, recordatorio), sonido } }));
    setGuardado(true);
    window.setTimeout(() => setGuardado(false), 2500);
  };

  const subirAudio = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 8_000_000) { setAvisoSonido("El audio pesa más de 8 MB: puede que el navegador no lo guarde. Probá con un archivo más corto."); return; }
    if (file.size > 1_000_000) setAvisoSonido("Ojo: el archivo pesa más de 1 MB. Funciona igual, pero el audio se guarda dentro de los datos del club y la TV los vuelve a leer cada pocos segundos: conviene uno corto (unos segundos).");
    else setAvisoSonido(null);
    const reader = new FileReader();
    reader.onload = () => {
      setAudioCustom(String(reader.result));
      setNombreAudio((n) => n || file.name.replace(/\.[^.]+$/, ""));
      setModoSonido("custom");
    };
    reader.readAsDataURL(file);
  };

  const restaurarSonido = () => {
    setModoSonido("default");
    setAudioCustom(null);
    setNombreAudio("");
    setAvisoSonido(null);
    setData((d) => ({ ...d, pedidos_config: { ...pedidosConfig(d), sonido: { modo: "default", audio: null, nombre: "" } } }));
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><QrCode size={18} className="text-lime-400" /> Página para que el cliente arme su pedido</h3>
          <p className="mt-1 text-sm text-slate-400">Es una página aparte que <strong className="text-slate-200">solo sirve para armar pedidos</strong>: no ve nada más del sistema. Elige su cancha (o «sin cancha»), los productos y lo envía.</p>

          <div className="mt-4">
            <p className="mb-2 text-[11px] font-black uppercase tracking-widest text-slate-500">QR para</p>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setCancha("")} className={`rounded-xl px-4 py-2.5 text-xs font-black ${cancha === "" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>General</button>
              {canchas.map((c) => <button key={c} onClick={() => setCancha(c)} className={`rounded-xl px-4 py-2.5 text-xs font-black ${cancha === c ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{c}</button>)}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">«General» deja que el cliente elija cancha o lugar. El QR de una cancha la trae ya elegida.</p>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-5">
            <div className="rounded-2xl border border-slate-700 bg-white p-3"><QrImage value={link} size={150} /></div>
            <div className="min-w-0 flex-1 space-y-2 text-xs text-slate-400">
              <p className="break-all font-mono2 text-slate-300">{link}</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button onClick={() => setGrande(true)} className={btnSecundario}><Printer size={14} /> Cartel para imprimir</button>
                <button onClick={() => { void navigator.clipboard?.writeText(link); }} className={btnSecundario}><Copy size={14} /> Copiar link</button>
                <a href={link} target="_blank" rel="noreferrer" className={btnPrimario}><ExternalLink size={14} /> Abrir la página</a>
              </div>
            </div>
          </div>
          {!enRed && <div className="mt-4"><Aviso tipo="error">Este QR apunta a «localhost»: en un celular no abre. Detectando la IP de red del servidor… si no aparece, completá la dirección de la red del club (abajo).</Aviso></div>}
        </Card>

        <Card className="p-5">
          <h3 className="font-display text-lg font-black text-white">Cómo llega el pedido (sin internet)</h3>
          <ol className="mt-3 space-y-3 text-sm text-slate-300">
            <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-lime-400 font-black text-slate-950">1</span><span><strong className="text-white">Celular del cliente:</strong> conectado a la Wi-Fi del club escanea el QR. El pedido entra solo, suena la campana y el cliente ve en su pantalla si está «preparando», «en camino» o «entregado».</span></li>
            <li className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-sky-400 font-black text-slate-950">2</span><span><strong className="text-white">Tablet del mostrador:</strong> abrí «Abrir la página» en esa misma tablet o PC y el cliente pide ahí mismo.</span></li>
          </ol>
          <div className="mt-4">{hayBackend ? <Aviso tipo="ok">Servidor del club detectado: los pedidos de los celulares se guardan en el servidor.</Aviso> : <Aviso tipo="info">No detecto el servidor Python. Los celulares necesitan que esté corriendo (<span className="font-mono2">python main.py</span>) en una PC de la red del club.</Aviso>}</div>

          <div className="mt-5 space-y-3 border-t border-slate-800 pt-4">
            <Campo label="Dirección del servidor en la red del club">
              <input className={inputCls} value={urlRed} onChange={(e) => setUrlRed(e.target.value)} placeholder="http://192.168.1.20:3000" />
              <p className="mt-1.5 text-[11px] text-slate-500">En la PC del servidor: Windows → <span className="font-mono2">ipconfig</span> y buscá «Dirección IPv4». Después agregale <span className="font-mono2">:3000</span>.</p>
            </Campo>
            <Campo label="Repetir la campana cada (minutos) si nadie atiende un pedido nuevo · 0 = no repetir">
              <input type="number" min={0} max={120} className={inputCls} value={recordatorio} onChange={(e) => setRecordatorio(Number(e.target.value))} />
            </Campo>
            <div className="rounded-2xl border border-slate-800 bg-slate-950 p-4">
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">Sonido cuando llega un pedido</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => setModoSonido("default")} className={`rounded-xl px-3 py-2.5 text-xs font-black ${modoSonido === "default" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>🔔 Campana incluida</button>
                <button onClick={() => { setModoSonido("custom"); if (!audioCustom) audioRef.current?.click(); }} className={`rounded-xl px-3 py-2.5 text-xs font-black ${modoSonido === "custom" ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>🎵 Sonido propio</button>
              </div>
              {/* El selector de archivos tiene que existir siempre: si no, el botón «Sonido propio» no tiene nada que abrir. */}
              <input ref={audioRef} type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac" className="hidden" onChange={(e) => { subirAudio(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              {modoSonido === "custom" && (
                <div className="mt-3 space-y-2">
                  {!audioCustom ? (
                    <button onClick={() => audioRef.current?.click()} className={btnSecundario}>Subir audio desde el equipo</button>
                  ) : (
                    <>
                      <p className="truncate text-xs font-bold text-lime-300">🎵 {nombreAudio || "Audio cargado"}</p>
                      <audio src={audioCustom} controls className="w-full" />
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => audioRef.current?.click()} className={btnSecundario}>Cambiar audio</button>
                        <button onClick={() => sonarCampana(1, audioCustom)} className={btnSecundario}>▶ Probar</button>
                        <button onClick={restaurarSonido} className={btnSecundario}>↩ Restaurar campana incluida</button>
                      </div>
                    </>
                  )}
                  {avisoSonido && <p className="text-[11px] text-amber-300">{avisoSonido}</p>}
                </div>
              )}
              {modoSonido === "default" && (
                <button onClick={() => sonarCampana(1)} className={`${btnSecundario} mt-3`}>▶ Probar campana</button>
              )}
              <p className="mt-2 text-[11px] text-slate-500">Suena en este equipo cuando entra un pedido nuevo o un canje del Portal del jugador. Acordate de Guardar.</p>
            </div>
            <button onClick={guardar} className={btnPrimario}>{guardado ? "¡Guardado!" : "Guardar"}</button>
          </div>
        </Card>
      </div>

      <Modal open={grande} onClose={() => setGrande(false)} title={`Cartel · ${cancha || "General"}`} wide>
        <div className="flex flex-col items-center gap-5 rounded-2xl bg-white p-8 text-slate-900">
          <div className="text-center"><p className="font-display text-3xl font-black">{data.club.nombre}</p><p className="text-sm font-bold uppercase tracking-widest">Pedí desde donde estés</p></div>
          <QrImage value={link} size={260} dark="#000000" />
          <div className="text-center"><p className="font-display text-4xl font-black">{cancha || "Escaneá y pedí"}</p><p className="text-sm font-semibold">Elegí lo que querés y envialo: llega directo al mostrador.</p></div>
        </div>
        <div className="mt-4 print:hidden"><button onClick={() => window.print()} className={btnPrimario}><Printer size={15} /> Imprimir cartel</button></div>
      </Modal>
    </div>
  );
}
