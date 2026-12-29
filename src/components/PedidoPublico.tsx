import { useEffect, useState } from "react";
import { CheckCheck, ChefHat, Bike, PackageCheck, Send, WifiOff } from "lucide-react";
import type { AppData } from "../lib/logic";
import type { ModoBackend } from "../lib/api";
import { consultarPedidoBackend } from "../lib/api";
import type { Pedido } from "../lib/tipos";
import { armarPedido, cantidadItems, enviarPedidoCompartido, estadoPedidoLocal, lugarLargo, totalItems } from "../lib/pedidos";
import { nombresCanchas } from "../lib/canchas";
import { ListaProductos, SelectorDestino, useCarrito, type Destino } from "./PedidoBits";

type Props = {
  data: AppData;
  canchaInicial?: string;
  backend: ModoBackend;
  /** true si este navegador ya tiene datos del club guardados (la tablet del mostrador). */
  hayDatosLocales: boolean;
  onSalir: () => void;
};

const campo = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400";

const PASOS = [
  { id: "nuevo", label: "Recibido", icono: Send },
  { id: "preparando", label: "Preparando", icono: ChefHat },
  { id: "encamino", label: "En camino", icono: Bike },
  { id: "entregado", label: "Entregado", icono: PackageCheck },
];

/**
 * Página del cliente (`?pedido=1`): sirve ÚNICAMENTE para armar un pedido.
 * No muestra nada más del sistema y lo único que puede escribir es su propio pedido.
 */
export default function PedidoPublico({ data, canchaInicial, backend, hayDatosLocales, onSalir }: Props) {
  const canchas = nombresCanchas(data);
  const [destino, setDestino] = useState<Destino>(() => ({ esCancha: true, nombre: canchaInicial && canchas.includes(canchaInicial) ? canchaInicial : canchas[0] || "" }));
  const [cliente, setCliente] = useState("");
  const [notas, setNotas] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<{ pedido: Pedido; via: "servidor" | "este-equipo" } | null>(null);
  const carrito = useCarrito();
  const total = totalItems(carrito.items);

  // Si el listado de canchas llega después (primera carga), tomar la de la URL o la primera.
  useEffect(() => {
    if (destino.esCancha && !canchas.includes(destino.nombre) && canchas.length) setDestino({ esCancha: true, nombre: canchaInicial && canchas.includes(canchaInicial) ? canchaInicial : canchas[0] });
  }, [canchas.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const enviar = async () => {
    if (!carrito.items.length || enviando) return;
    if (!destino.nombre.trim()) { setError("Elegí tu cancha o escribí dónde estás."); return; }
    setEnviando(true); setError("");
    const pedido = armarPedido({ cancha: destino.nombre, esCancha: destino.esCancha, cliente: destino.esCancha ? cliente : "", items: carrito.items, notas, origen: "celular" });
    const via = await enviarPedidoCompartido(pedido, data);
    setEnviando(false);
    if (via === "rechazado") { setError("No pude enviar el pedido. Revisá la conexión o avisá en el mostrador."); return; }
    setEnviado({ pedido, via });
  };

  const reiniciar = () => { carrito.vaciar(); setNotas(""); setEnviado(null); setError(""); };

  /* ---- Sin datos del club: el celular no llegó al servidor ---- */
  if (backend === "checking" && !hayDatosLocales) return <Pantalla><p className="mt-10 text-center text-sm text-slate-400">Cargando el menú…</p></Pantalla>;
  if (backend === "local" && !hayDatosLocales) {
    return (
      <Pantalla>
        <div className="mt-8 rounded-3xl border border-amber-400/40 bg-amber-400/10 p-6 text-center">
          <WifiOff className="mx-auto text-amber-300" size={32} />
          <p className="mt-3 font-display text-xl font-black text-white">No llego al servidor del club</p>
          <p className="mt-2 text-sm text-amber-100">Conectate a la Wi-Fi del club y volvé a escanear el QR. Si sigue igual, pedí en el mostrador.</p>
        </div>
      </Pantalla>
    );
  }

  /* ---- Pedido enviado + seguimiento ---- */
  if (enviado) return <Seguimiento enviado={enviado} onOtro={reiniciar} onSalir={onSalir} />;

  /* ---- Armar el pedido ---- */
  return (
    <div className="min-h-screen bg-[#070b14] pb-36 text-slate-100">
      <Cabecera data={data} />
      <div className="mx-auto max-w-lg space-y-6 px-5 py-6">
        <section>
          <h2 className="font-display text-lg font-black text-white">1 · ¿Dónde estás?</h2>
          <div className="mt-3"><SelectorDestino data={data} valor={destino} onChange={setDestino} grande /></div>
          {destino.esCancha && <input className={`${campo} mt-3`} placeholder="¿A nombre de quién? (opcional)" value={cliente} onChange={(e) => setCliente(e.target.value)} />}
        </section>

        <section>
          <h2 className="mb-3 font-display text-lg font-black text-white">2 · ¿Qué querés pedir?</h2>
          <ListaProductos stock={data.stock || []} items={carrito.items} onSumar={carrito.sumar} onRestar={carrito.restar} columnas={1} grande />
        </section>

        <section>
          <h2 className="mb-3 font-display text-lg font-black text-white">3 · ¿Alguna aclaración?</h2>
          <textarea className={`${campo} min-h-20`} placeholder="Sin hielo, bien fría…" value={notas} onChange={(e) => setNotas(e.target.value)} />
        </section>
        {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</p>}
      </div>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-800 bg-[#070b14]/95 px-5 py-4 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[10px] font-black uppercase tracking-widest text-slate-500">{destino.nombre.trim() || "Elegí dónde estás"} · {cantidadItems(carrito.items)} prod.</p>
            <p className="font-display text-2xl font-black text-white">${total.toLocaleString("es-AR")}</p>
          </div>
          <button onClick={() => void enviar()} disabled={!carrito.items.length || enviando} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-6 py-3.5 text-sm font-black text-slate-950 disabled:opacity-40"><Send size={16} /> {enviando ? "Enviando…" : "Enviar pedido"}</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
function Cabecera({ data }: { data: AppData }) {
  const nombre = (data.club.nombre || "").trim() || (data.club.titulo || "").trim() || "Mi Club de Pádel";
  const inicial = ((data.club.titulo || nombre).trim()[0] || "V").toUpperCase();
  return (
    <header className="sticky top-0 z-10 border-b border-slate-800 bg-[#070b14]/95 px-5 py-4 backdrop-blur">
      <div className="mx-auto flex max-w-lg items-center gap-3">
        {data.club.logo
          ? <img src={data.club.logo} alt={`Logo de ${nombre}`} className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 bg-slate-950 object-contain p-1" />
          : <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-lime-400 font-display text-lg font-black text-slate-950">{inicial}</div>}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base font-black text-white">{nombre}</p>
          <p className="text-[11px] font-bold uppercase tracking-widest text-lime-400">Hacé tu pedido</p>
        </div>
      </div>
    </header>
  );
}

function Pantalla({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-[#070b14] px-5 py-8 text-slate-100"><div className="mx-auto max-w-lg">{children}</div></div>;
}

function Seguimiento({ enviado, onOtro, onSalir }: { enviado: { pedido: Pedido; via: "servidor" | "este-equipo" }; onOtro: () => void; onSalir: () => void }) {
  const { pedido, via } = enviado;
  const [estado, setEstado] = useState<string>("nuevo");

  useEffect(() => {
    let vivo = true;
    const leer = async () => {
      const r = via === "servidor" ? await consultarPedidoBackend(pedido.id) : estadoPedidoLocal(pedido.id);
      if (vivo && r) setEstado(r.estado);
    };
    const t = window.setInterval(() => void leer(), 4000);
    return () => { vivo = false; window.clearInterval(t); };
  }, [pedido.id, via]);

  const cancelado = estado === "cancelado";
  const indice = Math.max(0, PASOS.findIndex((p) => p.id === estado));

  return (
    <Pantalla>
      <div className="rounded-3xl border border-lime-400/40 bg-lime-400/10 p-6 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-lime-400 text-slate-950"><CheckCheck size={34} /></div>
        <p className="font-display text-2xl font-black text-white">¡Pedido enviado!</p>
        <p className="mt-1 text-sm text-lime-200">{lugarLargo(pedido)} · {cantidadItems(pedido.items)} productos · ${pedido.total.toLocaleString("es-AR")}</p>
        {pedido.codigo && <p className="mt-3 inline-block rounded-full bg-slate-950 px-4 py-1.5 font-mono2 text-sm font-bold tracking-widest text-lime-300">{pedido.codigo}</p>}
      </div>

      <div className="mt-5 rounded-2xl bg-slate-900 p-5">
        {cancelado ? (
          <p className="text-center text-sm font-bold text-rose-300">El mostrador canceló este pedido. Consultá en la recepción.</p>
        ) : (
          <ol className="grid grid-cols-4 gap-2">
            {PASOS.map((p, i) => { const Icono = p.icono; const hecho = i <= indice; return (
              <li key={p.id} className="flex flex-col items-center gap-1.5 text-center">
                <span className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${hecho ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-500"} ${i === indice ? "ring-4 ring-lime-400/30" : ""}`}><Icono size={19} /></span>
                <span className={`text-[10px] font-bold ${hecho ? "text-white" : "text-slate-500"}`}>{p.label}</span>
              </li>
            ); })}
          </ol>
        )}
        <p className="mt-4 text-center text-xs text-slate-500">{via === "servidor" ? "Esta pantalla se actualiza sola." : "Guardado en este equipo: lo ve el mostrador si es esta misma tablet o PC."}</p>
      </div>

      <ul className="mt-5 space-y-1 rounded-2xl border border-slate-800 bg-slate-950 p-4 text-sm">
        {pedido.items.map((i, k) => <li key={k} className="flex justify-between gap-3 text-slate-300"><span>{i.cantidad} × {i.nombre}</span><span className="font-mono2 text-slate-500">${(i.precio * i.cantidad).toLocaleString("es-AR")}</span></li>)}
      </ul>

      <div className="mt-5 flex gap-2">
        <button onClick={onOtro} className="flex-1 rounded-full bg-lime-400 py-3.5 text-sm font-black text-slate-950">Pedir otra cosa</button>
        <button onClick={onSalir} className="rounded-full bg-slate-800 px-5 py-3.5 text-sm font-bold text-slate-300">Salir</button>
      </div>
    </Pantalla>
  );
}
