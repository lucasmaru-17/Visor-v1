import { useMemo, useState } from "react";
import {
  CheckCircle2, Download, Eye, Info, Pencil, Plus, ReceiptText, Trash2, UserPlus, Users, Wallet,
  AlertCircle, Banknote, HandCoins, PackagePlus, Search, Trophy,
} from "lucide-react";
import type { AppData, GrupoPadel, Jugador, MovimientoGrupo, Producto } from "../lib/logic";
import { CATEGORIAS_JUGADOR, GENEROS_JUGADOR, uid } from "../lib/logic";
import {
  crearMovimiento, fmtARS, liquidarMovimiento, movimientosDelGrupo, nombreJugadorGrupo, pagosDe,
  registrarPago, saldoGrupo, saldoJugador, saldoMovimiento, totalCargadoGrupo, totalPagadoGrupo,
} from "../lib/grupos";
import { nombreCompleto, normalizarJugador } from "../lib/players";
import { Avatar, Badge, Card, Empty, Modal, StatCard, inputCls, labelCls } from "./ui";

type SetData = React.Dispatch<React.SetStateAction<AppData>>;
const primary = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300";
const secondary = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700";

function hoy() { return new Date().toISOString().slice(0, 10); }
function estadoBadge(m: MovimientoGrupo) {
  if (m.estado === "pagado") return <Badge color="#a3e635" text="#0b1220"><CheckCircle2 size={12} /> Pagado</Badge>;
  if (m.estado === "parcial") return <Badge color="#fbbf24" text="#0b1220">Parcial · cuenta corriente</Badge>;
  return <Badge color="#fb7185" text="#0b1220">Pendiente</Badge>;
}

export default function GruposView({ data, setData }: { data: AppData; setData: SetData }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [groupForm, setGroupForm] = useState<{ id?: string; nombre: string } | null>(null);
  const [membersOpen, setMembersOpen] = useState(false);
  const [qMiembros, setQMiembros] = useState("");
  const [productForm, setProductForm] = useState<Producto | null>(null);
  const [orderOpen, setOrderOpen] = useState(false);
  const [paymentFor, setPaymentFor] = useState<MovimientoGrupo | null>(null);
  const [detailFor, setDetailFor] = useState<MovimientoGrupo | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);

  const [order, setOrder] = useState({ jugadorId: "", concepto: "", productoId: "", cantidad: 1, precioUnitario: 0, fecha: hoy(), estado: "pendiente" as "pendiente" | "pagado", entrega: 0, notas: "" });
  const [payment, setPayment] = useState({ monto: 0, metodo: "Efectivo", fecha: hoy(), nota: "" });
  const [quick, setQuick] = useState({ nombre: "", apellido: "", categoria: "8va", genero: "Dama" });

  const grupos = data.grupos || [];
  const productos = data.productos || [];
  const grupo = grupos.find((g) => g.id === selectedId) || grupos[0];
  const movimientos = grupo ? movimientosDelGrupo(data, grupo.id) : [];
  const miembros = grupo ? grupo.miembros.map((id) => data.jugadores_catalogo.find((j) => j.id === id)).filter((j): j is Jugador => !!j) : [];
  const resumen = useMemo(() => {
    if (!grupo) return [];
    return miembros.map((j) => {
      const movs = movimientos.filter((m) => m.jugadorId === j.id);
      return { jugador: j, cargado: movs.reduce((n, m) => n + m.total, 0), pagado: movs.reduce((n, m) => n + pagosDe(m), 0), saldo: saldoJugador(data, grupo.id, j.id) };
    }).sort((a, b) => b.saldo - a.saldo);
  }, [data, grupo, miembros, movimientos]);

  const guardarGrupo = () => {
    if (!groupForm?.nombre.trim()) { setNotice({ text: "El nombre del grupo es obligatorio.", error: true }); return; }
    if (groupForm.id) {
      setData((d) => ({ ...d, grupos: (d.grupos || []).map((g) => g.id === groupForm.id ? { ...g, nombre: groupForm.nombre.trim() } : g) }));
      setNotice({ text: "Grupo actualizado." });
    } else {
      const g: GrupoPadel = { id: uid("grupo"), nombre: groupForm.nombre.trim(), miembros: [], creado: new Date().toISOString() };
      setData((d) => ({ ...d, grupos: [...(d.grupos || []), g] }));
      setSelectedId(g.id);
      setNotice({ text: `Grupo ${g.nombre} creado. Ahora agregá jugadores.` });
    }
    setGroupForm(null);
  };

  const eliminarGrupo = (g: GrupoPadel) => {
    if (!confirm(`¿Eliminar el grupo ${g.nombre} y todo su historial?`)) return;
    setData((d) => ({ ...d, grupos: (d.grupos || []).filter((x) => x.id !== g.id), movimientos_grupos: (d.movimientos_grupos || []).filter((m) => m.grupoId !== g.id) }));
    if (selectedId === g.id) setSelectedId(null);
    setNotice({ text: "Grupo eliminado." });
  };

  const toggleMiembro = (jugadorId: string) => {
    if (!grupo) return;
    setData((d) => ({ ...d, grupos: (d.grupos || []).map((g) => g.id === grupo.id ? { ...g, miembros: g.miembros.includes(jugadorId) ? g.miembros.filter((id) => id !== jugadorId) : [...g.miembros, jugadorId] } : g) }));
  };

  const crearJugadorRapido = () => {
    if (!grupo || !quick.nombre.trim() || !quick.apellido.trim()) { setNotice({ text: "Para crear un jugador rápido completá nombre y apellido.", error: true }); return; }
    const jugador = normalizarJugador({ id: uid("jug"), nombre: quick.nombre.trim(), apellido: quick.apellido.trim(), categoria: quick.categoria, genero: quick.genero, posicion: "Drive", foto: null, notas: "" });
    setData((d) => ({
      ...d,
      jugadores_catalogo: [...d.jugadores_catalogo, jugador],
      grupos: (d.grupos || []).map((g) => g.id === grupo.id ? { ...g, miembros: [...g.miembros, jugador.id] } : g),
    }));
    setQuick({ nombre: "", apellido: "", categoria: "8va", genero: "Dama" });
    setNotice({ text: `${nombreCompleto(jugador)} se creó y se agregó a ${grupo.nombre}.` });
  };

  const guardarProducto = () => {
    if (!productForm?.nombre.trim()) { setNotice({ text: "El producto necesita un nombre.", error: true }); return; }
    if (!Number.isFinite(productForm.precio) || productForm.precio < 0) { setNotice({ text: "El precio tiene que ser mayor o igual a 0.", error: true }); return; }
    if (productForm.id) {
      setData((d) => ({ ...d, productos: (d.productos || []).map((p) => p.id === productForm.id ? { ...productForm, nombre: productForm.nombre.trim() } : p) }));
      setNotice({ text: "Precio actualizado. Los pedidos anteriores conservan su precio original." });
    } else {
      setData((d) => ({ ...d, productos: [...(d.productos || []), { ...productForm, id: uid("prod"), nombre: productForm.nombre.trim() }] }));
      setNotice({ text: "Producto agregado al catálogo." });
    }
    setProductForm(null);
  };

  const abrirPedido = () => {
    if (!grupo || miembros.length === 0) { setNotice({ text: "Primero agregá al menos un jugador al grupo.", error: true }); return; }
    setOrder({ jugadorId: miembros[0].id, concepto: "", productoId: "", cantidad: 1, precioUnitario: 0, fecha: hoy(), estado: "pendiente", entrega: 0, notas: "" });
    setOrderOpen(true);
  };

  const guardarPedido = () => {
    if (!grupo) return;
    const producto = productos.find((p) => p.id === order.productoId);
    const concepto = producto ? producto.nombre : order.concepto.trim();
    if (!order.jugadorId) { setNotice({ text: "Elegí el jugador al que se imputa el pedido.", error: true }); return; }
    if (!concepto) { setNotice({ text: "Elegí un producto del catálogo o escribí un concepto nuevo.", error: true }); return; }
    if (!Number.isInteger(order.cantidad) || order.cantidad < 1) { setNotice({ text: "La cantidad tiene que ser al menos 1.", error: true }); return; }
    if (!Number.isFinite(order.precioUnitario) || order.precioUnitario < 0) { setNotice({ text: "El precio unitario no puede ser negativo.", error: true }); return; }
    const total = order.cantidad * order.precioUnitario;
    if (order.entrega < 0 || order.entrega > total) { setNotice({ text: "La entrega no puede superar el total del pedido.", error: true }); return; }
    const movimiento = crearMovimiento({ grupoId: grupo.id, jugadorId: order.jugadorId, fecha: order.fecha, concepto, productoId: producto?.id || null, cantidad: order.cantidad, precioUnitario: order.precioUnitario, entrega: order.entrega, estado: order.estado, notas: order.notas });
    setData((d) => ({ ...d, movimientos_grupos: [movimiento, ...(d.movimientos_grupos || [])] }));
    setOrderOpen(false);
    const saldo = saldoMovimiento(movimiento);
    setNotice({ text: saldo > 0 ? `Pedido guardado. ${fmtARS(saldo)} quedaron en cuenta corriente.` : "Pedido guardado y pagado." });
  };

  const guardarPago = () => {
    if (!paymentFor) return;
    const saldo = saldoMovimiento(paymentFor);
    if (!Number.isFinite(payment.monto) || payment.monto <= 0) { setNotice({ text: "El monto de la entrega tiene que ser mayor a 0.", error: true }); return; }
    if (payment.monto > saldo) { setNotice({ text: `La entrega no puede superar el saldo restante de ${fmtARS(saldo)}.`, error: true }); return; }
    const actualizado = registrarPago(paymentFor, { fecha: payment.fecha, monto: payment.monto, metodo: payment.metodo, nota: payment.nota });
    setData((d) => ({ ...d, movimientos_grupos: (d.movimientos_grupos || []).map((m) => m.id === actualizado.id ? actualizado : m) }));
    setPaymentFor(null);
    setNotice({ text: saldoMovimiento(actualizado) > 0 ? `Entrega registrada. Restan ${fmtARS(saldoMovimiento(actualizado))} en cuenta corriente.` : "Pedido liquidado por completo." });
  };

  const marcarPagado = (m: MovimientoGrupo) => {
    const actualizado = liquidarMovimiento(m, hoy());
    setData((d) => ({ ...d, movimientos_grupos: (d.movimientos_grupos || []).map((x) => x.id === actualizado.id ? actualizado : x) }));
    setNotice({ text: "Pedido marcado como pagado." });
  };

  const liquidarJugador = (jugadorId: string) => {
    if (!grupo) return;
    const nombre = nombreJugadorGrupo(data, jugadorId);
    if (!confirm(`¿Liquidar todo el saldo pendiente de ${nombre} en ${grupo.nombre}?`)) return;
    setData((d) => ({ ...d, movimientos_grupos: (d.movimientos_grupos || []).map((m) => m.grupoId === grupo.id && m.jugadorId === jugadorId ? liquidarMovimiento(m, hoy()) : m) }));
    setNotice({ text: `Saldo de ${nombre} liquidado. Su cuenta corriente quedó en $0.` });
  };

  const exportar = () => {
    if (!grupo) return;
    const rows = [["Fecha", "Jugador", "Concepto", "Cantidad", "Precio unitario", "Total", "Pagado", "Saldo", "Estado"], ...movimientos.map((m) => [m.fecha, nombreJugadorGrupo(data, m.jugadorId), m.concepto, m.cantidad, m.precioUnitario, m.total, pagosDe(m), saldoMovimiento(m), m.estado])];
    const csv = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a"); a.href = url; a.download = `${grupo.nombre.replace(/\s+/g, "-")}-cuenta-corriente.csv`; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white"><Wallet className="text-lime-400" size={25} /> Grupos de Pádel</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-400">Grupos, catálogo de productos, pedidos y cuenta corriente con entregas parciales.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setProductForm({ id: "", nombre: "", precio: 0 })} className={secondary}><PackagePlus size={15} /> Nuevo producto</button>
          <button onClick={() => setGroupForm({ nombre: "" })} className={primary}><Plus size={16} /> Nuevo grupo</button>
        </div>
      </div>
      {notice && <p role={notice.error ? "alert" : "status"} className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${notice.error ? "border-rose-400/30 bg-rose-400/10 text-rose-300" : "border-lime-400/30 bg-lime-400/10 text-lime-300"}`}>{notice.error ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}{notice.text}</p>}

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><Info size={18} className="text-lime-400" /> ¿Cómo funciona la cuenta corriente?</h3>
        <div className="mt-3 grid gap-3 text-xs leading-relaxed text-slate-300 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-bold text-white">1 · Pedido imputado</p><p className="mt-1">Cada pedido se carga a un jugador específico del grupo. El total del grupo es la suma de todos.</p></div>
          <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-bold text-white">2 · Precio guardado</p><p className="mt-1">El catálogo completa el precio, pero el historial conserva el precio que tenía al momento del pedido.</p></div>
          <div className="rounded-xl bg-amber-400/10 p-3"><p className="font-bold text-amber-300">3 · Entrega parcial</p><p className="mt-1">Si entrega una parte, el resto queda en cuenta corriente: saldo = total − pagos.</p></div>
          <div className="rounded-xl bg-lime-400/10 p-3"><p className="font-bold text-lime-300">4 · Liquidación</p><p className="mt-1">Con “Marcar pagado” o “Liquidar todo”, el saldo del jugador pasa a $0 y el historial queda completo.</p></div>
        </div>
      </Card>

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="font-display font-bold text-white">Catálogo de productos y servicios</h3><p className="text-xs text-slate-400">Los próximos pedidos toman el precio actual; el historial no se modifica.</p></div>
          <button onClick={() => setProductForm({ id: "", nombre: "", precio: 0 })} className={secondary}><Plus size={14} /> Agregar producto</button>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {productos.map((p) => <div key={p.id} className="flex items-center gap-3 rounded-xl bg-slate-950/70 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{p.nombre}</p><p className="text-xs text-lime-400">{fmtARS(p.precio)}</p></div><button aria-label={`Editar ${p.nombre}`} onClick={() => setProductForm({ ...p })} className="rounded-lg bg-slate-800 p-2 text-slate-300"><Pencil size={13} /></button><button aria-label={`Eliminar ${p.nombre}`} onClick={() => { if (confirm(`¿Eliminar ${p.nombre} del catálogo? El historial no se borra.`)) setData((d) => ({ ...d, productos: (d.productos || []).filter((x) => x.id !== p.id) })); }} className="rounded-lg bg-slate-800 p-2 text-rose-400"><Trash2 size={13} /></button></div>)}
        </div>
        {productos.length === 0 && <p className="mt-4 text-sm text-slate-500">Todavía no hay productos cargados.</p>}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {grupos.map((g) => {
          const saldo = saldoGrupo(data, g.id);
          const pagado = totalPagadoGrupo(data, g.id);
          return (
            <Card key={g.id} className={`p-5 ${grupo?.id === g.id ? "border-lime-400/50" : ""}`}>
              <div className="flex items-start justify-between gap-3"><h3 className="font-display text-lg font-black text-white">{g.nombre}</h3><Badge color={saldo > 0 ? "#fbbf24" : "#a3e635"} text="#0b1220">{saldo > 0 ? "Cuenta corriente" : "Al día"}</Badge></div>
              <p className="mt-1 text-xs text-slate-400">{g.miembros.length} miembros · {movimientosDelGrupo(data, g.id).length} movimientos</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-center">
                <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-display text-lg font-black text-amber-300">{fmtARS(saldo)}</p><p className="text-[10px] uppercase text-slate-500">Pendiente</p></div>
                <div className="rounded-xl bg-slate-950/70 p-3"><p className="font-display text-lg font-black text-lime-400">{fmtARS(pagado)}</p><p className="text-[10px] uppercase text-slate-500">Pagado</p></div>
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={() => setSelectedId(g.id)} className={`${primary} flex-1`}>Abrir grupo</button>
                <button aria-label={`Editar grupo ${g.nombre}`} onClick={() => setGroupForm({ id: g.id, nombre: g.nombre })} className="rounded-full bg-slate-800 px-3 py-2.5 text-slate-300"><Pencil size={14} /></button>
                <button aria-label={`Eliminar grupo ${g.nombre}`} onClick={() => eliminarGrupo(g)} className="rounded-full bg-slate-800 px-3 py-2.5 text-rose-400"><Trash2 size={14} /></button>
              </div>
            </Card>
          );
        })}
      </div>
      {grupos.length === 0 && <Empty icon={<Users size={28} />} title="Sin grupos" desc="Creá tu primer grupo, por ejemplo “Picantes”, y agregá jugadores de la base existente." action={<button onClick={() => setGroupForm({ nombre: "" })} className={primary}><Plus size={16} /> Nuevo grupo</button>} />}

      {grupo && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h3 className="font-display text-xl font-black text-white">Estado de cuenta · {grupo.nombre}</h3><p className="text-xs text-slate-400">Resumen grupal, desglose por jugador e historial de movimientos.</p></div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setMembersOpen(true)} className={secondary}><UserPlus size={14} /> Agregar jugadores</button>
              <button onClick={abrirPedido} className={primary}><ReceiptText size={15} /> Nuevo pedido / movimiento</button>
              <button onClick={exportar} className={secondary}><Download size={14} /> Exportar CSV</button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Saldo total pendiente" value={fmtARS(saldoGrupo(data, grupo.id))} sub="Cuenta corriente del grupo" accent="#fbbf24" />
            <StatCard label="Total cargado" value={fmtARS(totalCargadoGrupo(data, grupo.id))} sub="Suma de pedidos" accent="#38bdf8" />
            <StatCard label="Total pagado" value={fmtARS(totalPagadoGrupo(data, grupo.id))} sub="Entregas y liquidaciones" />
            <StatCard label="Miembros" value={miembros.length} sub="Jugadores del grupo" accent="#fb7185" />
          </div>

          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Desglose por jugador</h3>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {resumen.map((r) => <div key={r.jugador.id} className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4"><div className="flex items-center gap-3"><Avatar nombre={nombreCompleto(r.jugador)} foto={r.jugador.foto} size={42} /><div className="min-w-0 flex-1"><p className="truncate font-bold text-white">{nombreCompleto(r.jugador)}</p><p className="text-xs text-slate-500">Cargado {fmtARS(r.cargado)} · Pagado {fmtARS(r.pagado)}</p></div>{r.saldo > 0 ? <Badge color="#fbbf24" text="#0b1220">Cuenta corriente</Badge> : <Badge color="#a3e635" text="#0b1220">Al día</Badge>}</div><div className="mt-3 flex items-center justify-between"><span className="text-xs text-slate-400">Saldo pendiente</span><span className={`font-display text-xl font-black ${r.saldo > 0 ? "text-amber-300" : "text-lime-400"}`}>{fmtARS(r.saldo)}</span></div>{r.saldo > 0 && <button onClick={() => liquidarJugador(r.jugador.id)} className={`${secondary} mt-3 w-full`}><HandCoins size={14} /> Liquidar todo</button>}</div>)}
            </div>
            {resumen.length === 0 && <p className="mt-3 text-sm text-slate-500">Agregá jugadores al grupo para ver su saldo individual.</p>}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Trophy size={17} className="text-amber-400" /> Ranking del grupo</h3>
              <span className="text-[11px] text-slate-500">Ordenado por consumo total</span>
            </div>
            <div className="mt-4 space-y-2">
              {[...resumen].sort((a, b) => b.cargado - a.cargado).map((r, i) => {
                const compras = movimientos.filter((m) => m.jugadorId === r.jugador.id).length;
                return (
                  <div key={r.jugador.id} className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 ${i === 0 ? "border border-amber-400/30 bg-amber-400/5" : "bg-slate-950/70"}`}>
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-display text-sm font-black ${i === 0 ? "bg-amber-400 text-slate-950" : i === 1 ? "bg-slate-300 text-slate-950" : i === 2 ? "bg-orange-400/80 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{i + 1}</span>
                    <Avatar nombre={nombreCompleto(r.jugador)} foto={r.jugador.foto} size={36} />
                    <span className="min-w-0 flex-1 truncate text-sm font-bold text-white">{nombreCompleto(r.jugador)}</span>
                    <span className="hidden text-xs text-slate-400 sm:block">{compras} compra{compras === 1 ? "" : "s"}</span>
                    <span className="text-xs text-slate-400">Pagado {fmtARS(r.pagado)}</span>
                    <span className="w-24 text-right font-display text-base font-black text-white">{fmtARS(r.cargado)}</span>
                  </div>
                );
              })}
              {resumen.length === 0 && <p className="text-sm text-slate-500">Agregá miembros al grupo para ver su ranking.</p>}
            </div>
          </Card>

          <Card className="overflow-hidden">
            <div className="border-b border-slate-800 px-5 py-4"><h3 className="font-display font-bold text-white">Historial de movimientos</h3><p className="text-xs text-slate-500">Cada pedido guarda el precio de su momento. Las entregas reducen el saldo sin borrar el historial.</p></div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-sm">
                <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Jugador</th><th className="px-4 py-3">Concepto</th><th className="px-3 py-3 text-center">Cant.</th><th className="px-3 py-3 text-right">Unitario</th><th className="px-3 py-3 text-right">Total</th><th className="px-3 py-3 text-right">Pagado</th><th className="px-3 py-3 text-right">Saldo</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Acciones</th></tr></thead>
                <tbody>
                  {movimientos.map((m) => <tr key={m.id} className="border-t border-slate-800 hover:bg-slate-800/40"><td className="px-4 py-3 text-slate-300">{m.fecha}</td><td className="px-4 py-3 font-bold text-white">{nombreJugadorGrupo(data, m.jugadorId)}</td><td className="px-4 py-3 text-slate-300">{m.concepto}</td><td className="px-3 py-3 text-center text-slate-300">{m.cantidad}</td><td className="px-3 py-3 text-right text-slate-300">{fmtARS(m.precioUnitario)}</td><td className="px-3 py-3 text-right font-bold text-white">{fmtARS(m.total)}</td><td className="px-3 py-3 text-right text-lime-400">{fmtARS(pagosDe(m))}</td><td className="px-3 py-3 text-right font-bold text-amber-300">{fmtARS(saldoMovimiento(m))}</td><td className="px-4 py-3">{estadoBadge(m)}</td><td className="px-4 py-3"><div className="flex justify-end gap-1"><button aria-label={`Ver detalle de ${m.concepto}`} onClick={() => setDetailFor(m)} className="rounded-lg bg-slate-800 p-2 text-slate-300"><Eye size={14} /></button>{saldoMovimiento(m) > 0 && <><button onClick={() => { setPaymentFor(m); setPayment({ monto: saldoMovimiento(m), metodo: "Efectivo", fecha: hoy(), nota: "" }); }} className="rounded-lg bg-slate-800 p-2 text-amber-300" title="Registrar entrega"><Banknote size={14} /></button><button onClick={() => marcarPagado(m)} className="rounded-lg bg-lime-400 p-2 text-slate-950" title="Marcar como pagado"><CheckCircle2 size={14} /></button></>}<button aria-label={`Eliminar movimiento ${m.concepto}`} onClick={() => { if (confirm("¿Eliminar este movimiento del historial?")) setData((d) => ({ ...d, movimientos_grupos: (d.movimientos_grupos || []).filter((x) => x.id !== m.id) })); }} className="rounded-lg bg-slate-800 p-2 text-rose-400"><Trash2 size={14} /></button></div></td></tr>)}
                </tbody>
              </table>
            </div>
            {movimientos.length === 0 && <div className="p-6"><Empty icon={<ReceiptText size={28} />} title="Sin movimientos" desc="Cargá el primer pedido para empezar la cuenta corriente del grupo." action={<button onClick={abrirPedido} className={primary}><Plus size={15} /> Nuevo pedido</button>} /></div>}
          </Card>
        </div>
      )}

      <Modal open={!!groupForm} onClose={() => setGroupForm(null)} title={groupForm?.id ? "Editar grupo" : "Nuevo grupo"}>
        {groupForm && <div className="space-y-4"><div><label className={labelCls} htmlFor="grupo-nombre">Nombre del grupo</label><input id="grupo-nombre" className={inputCls} value={groupForm.nombre} onChange={(e) => setGroupForm({ ...groupForm, nombre: e.target.value })} placeholder="Ej.: Picantes" /></div><button onClick={guardarGrupo} className={`${primary} w-full`}>Guardar grupo</button></div>}
      </Modal>

      <Modal open={membersOpen} onClose={() => setMembersOpen(false)} title={grupo ? `Jugadores de ${grupo.nombre}` : "Jugadores"} wide>
        {grupo && (
          <div className="space-y-5">
            <div className="relative"><Search className="absolute left-3 top-3 text-slate-500" size={16} /><input aria-label="Buscar jugador para el grupo" className={`${inputCls} pl-9`} placeholder="Buscar por nombre, apodo o categoría…" value={qMiembros} onChange={(e) => setQMiembros(e.target.value)} /></div>
            <div className="grid gap-2 sm:grid-cols-2">{data.jugadores_catalogo.filter((j) => { const t = qMiembros.trim().toLowerCase(); return !t || `${j.nombre} ${j.apellido || ""} ${j.apodo || ""} ${j.categoria || ""}`.toLowerCase().includes(t); }).map((j) => { const dentro = grupo.miembros.includes(j.id); return <button key={j.id} onClick={() => toggleMiembro(j.id)} className={`flex items-center gap-3 rounded-xl border p-3 text-left ${dentro ? "border-lime-400/50 bg-lime-400/10" : "border-slate-700 bg-slate-950"}`}><Avatar nombre={nombreCompleto(j)} foto={j.foto} size={38} /><span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-white">{nombreCompleto(j)}</span><span className="text-xs text-slate-500">{j.categoria} · {j.genero}</span></span><span className={`rounded-full px-2 py-1 text-[10px] font-black ${dentro ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{dentro ? "En grupo" : "Agregar"}</span></button>; })}</div>
            <div className="rounded-2xl border border-slate-700 bg-slate-950 p-4">
              <p className="font-display font-bold text-white">Crear jugador rápido</p><p className="mt-1 text-xs text-slate-400">Si no existe en la base, lo creás acá y queda agregado al grupo.</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2"><div><label className={labelCls} htmlFor="quick-nombre">Nombre *</label><input id="quick-nombre" className={inputCls} value={quick.nombre} onChange={(e) => setQuick({ ...quick, nombre: e.target.value })} /></div><div><label className={labelCls} htmlFor="quick-apellido">Apellido *</label><input id="quick-apellido" className={inputCls} value={quick.apellido} onChange={(e) => setQuick({ ...quick, apellido: e.target.value })} /></div><div><label className={labelCls} htmlFor="quick-categoria">Categoría</label><select id="quick-categoria" className={inputCls} value={quick.categoria} onChange={(e) => setQuick({ ...quick, categoria: e.target.value })}>{CATEGORIAS_JUGADOR.map((c) => <option key={c}>{c}</option>)}</select></div><div><label className={labelCls} htmlFor="quick-genero">Género</label><select id="quick-genero" className={inputCls} value={quick.genero} onChange={(e) => setQuick({ ...quick, genero: e.target.value })}>{GENEROS_JUGADOR.map((g) => <option key={g}>{g}</option>)}</select></div></div>
              <button onClick={crearJugadorRapido} className={`${primary} mt-3`}><UserPlus size={15} /> Crear y agregar</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!productForm} onClose={() => setProductForm(null)} title={productForm?.id ? "Editar producto" : "Nuevo producto"}>
        {productForm && <div className="space-y-4"><div><label className={labelCls} htmlFor="prod-nombre">Nombre</label><input id="prod-nombre" className={inputCls} value={productForm.nombre} onChange={(e) => setProductForm({ ...productForm, nombre: e.target.value })} placeholder="Ej.: Grip (unidad)" /></div><div><label className={labelCls} htmlFor="prod-precio">Precio ($)</label><input id="prod-precio" type="number" min={0} step={1} className={inputCls} value={productForm.precio} onChange={(e) => setProductForm({ ...productForm, precio: Number(e.target.value) })} /></div><button onClick={guardarProducto} className={`${primary} w-full`}>Guardar producto</button></div>}
      </Modal>

      <Modal open={orderOpen} onClose={() => setOrderOpen(false)} title="Nuevo pedido / movimiento" wide>
        {grupo && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className={labelCls} htmlFor="ped-jugador">Jugador</label><select id="ped-jugador" className={inputCls} value={order.jugadorId} onChange={(e) => setOrder({ ...order, jugadorId: e.target.value })}>{miembros.map((j) => <option key={j.id} value={j.id}>{nombreCompleto(j)}</option>)}</select></div>
              <div><label className={labelCls} htmlFor="ped-fecha">Fecha</label><input id="ped-fecha" type="date" className={inputCls} value={order.fecha} onChange={(e) => setOrder({ ...order, fecha: e.target.value })} /></div>
              <div><label className={labelCls} htmlFor="ped-producto">Concepto del catálogo</label><select id="ped-producto" className={inputCls} value={order.productoId} onChange={(e) => { const p = productos.find((x) => x.id === e.target.value); setOrder({ ...order, productoId: e.target.value, precioUnitario: p?.precio || order.precioUnitario }); }}><option value="">Otro concepto (escribir)</option>{productos.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {fmtARS(p.precio)}</option>)}</select></div>
              <div><label className={labelCls} htmlFor="ped-concepto">Concepto</label><input id="ped-concepto" className={inputCls} value={order.concepto} disabled={!!order.productoId} onChange={(e) => setOrder({ ...order, concepto: e.target.value })} placeholder="Ej.: Gaseosa" /></div>
              <div><label className={labelCls} htmlFor="ped-cantidad">Cantidad</label><input id="ped-cantidad" type="number" min={1} step={1} className={inputCls} value={order.cantidad} onChange={(e) => setOrder({ ...order, cantidad: Number(e.target.value) })} /></div>
              <div><label className={labelCls} htmlFor="ped-precio">Precio unitario ($)</label><input id="ped-precio" type="number" min={0} step={1} className={inputCls} value={order.precioUnitario} onChange={(e) => setOrder({ ...order, precioUnitario: Number(e.target.value) })} /></div>
              <div><label className={labelCls} htmlFor="ped-estado">Estado</label><select id="ped-estado" className={inputCls} value={order.estado} onChange={(e) => setOrder({ ...order, estado: e.target.value as "pendiente" | "pagado" })}><option value="pendiente">Pendiente / cuenta corriente</option><option value="pagado">Pagado en el momento</option></select></div>
              <div><label className={labelCls} htmlFor="ped-entrega">Entrega inicial ($)</label><input id="ped-entrega" type="number" min={0} step={1} disabled={order.estado === "pagado"} className={inputCls} value={order.entrega} onChange={(e) => setOrder({ ...order, entrega: Number(e.target.value) })} /></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950 p-4"><div><p className="text-xs text-slate-500">Total calculado</p><p className="font-display text-2xl font-black text-white">{fmtARS(order.cantidad * order.precioUnitario)}</p></div><p className="max-w-sm text-xs text-slate-400">Si no paga todo, el resto queda en cuenta corriente. Si marca “Pagado”, la entrega se completa automáticamente.</p></div>
            <div><label className={labelCls} htmlFor="ped-notas">Notas</label><textarea id="ped-notas" rows={2} className={inputCls} value={order.notas} onChange={(e) => setOrder({ ...order, notas: e.target.value })} /></div>
            <button onClick={guardarPedido} className={`${primary} w-full`}>Guardar pedido</button>
          </div>
        )}
      </Modal>

      <Modal open={!!paymentFor} onClose={() => setPaymentFor(null)} title="Registrar entrega / pago">
        {paymentFor && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-950 p-4"><p className="text-sm font-bold text-white">{paymentFor.concepto}</p><p className="mt-1 text-xs text-slate-400">{nombreJugadorGrupo(data, paymentFor.jugadorId)} · Saldo restante: <strong className="text-amber-300">{fmtARS(saldoMovimiento(paymentFor))}</strong></p></div>
            <div className="grid gap-4 sm:grid-cols-2"><div><label className={labelCls} htmlFor="pago-monto">Monto de la entrega ($)</label><input id="pago-monto" type="number" min={1} step={1} className={inputCls} value={payment.monto} onChange={(e) => setPayment({ ...payment, monto: Number(e.target.value) })} /></div><div><label className={labelCls} htmlFor="pago-fecha">Fecha</label><input id="pago-fecha" type="date" className={inputCls} value={payment.fecha} onChange={(e) => setPayment({ ...payment, fecha: e.target.value })} /></div><div><label className={labelCls} htmlFor="pago-metodo">Método</label><select id="pago-metodo" className={inputCls} value={payment.metodo} onChange={(e) => setPayment({ ...payment, metodo: e.target.value })}><option>Efectivo</option><option>Transferencia</option><option>Mercado Pago</option><option>Otro</option></select></div><div><label className={labelCls} htmlFor="pago-nota">Nota</label><input id="pago-nota" className={inputCls} value={payment.nota} onChange={(e) => setPayment({ ...payment, nota: e.target.value })} /></div></div>
            <button onClick={guardarPago} className={`${primary} w-full`}><Banknote size={16} /> Registrar entrega</button>
          </div>
        )}
      </Modal>

      <Modal open={!!detailFor} onClose={() => setDetailFor(null)} title="Detalle del movimiento" wide>
        {detailFor && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-slate-950 p-4"><p className="text-xs text-slate-500">Total</p><p className="font-display text-xl font-black text-white">{fmtARS(detailFor.total)}</p></div><div className="rounded-xl bg-slate-950 p-4"><p className="text-xs text-slate-500">Pagado</p><p className="font-display text-xl font-black text-lime-400">{fmtARS(pagosDe(detailFor))}</p></div><div className="rounded-xl bg-slate-950 p-4"><p className="text-xs text-slate-500">Saldo</p><p className="font-display text-xl font-black text-amber-300">{fmtARS(saldoMovimiento(detailFor))}</p></div></div>
            <p className="text-sm text-slate-300">{detailFor.fecha} · {nombreJugadorGrupo(data, detailFor.jugadorId)} · {detailFor.cantidad} × {detailFor.concepto} a {fmtARS(detailFor.precioUnitario)}</p>
            <div><p className="font-display font-bold text-white">Pagos y entregas</p>{detailFor.pagos.length ? <div className="mt-2 space-y-2">{detailFor.pagos.map((p) => <div key={p.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950 p-3 text-sm"><span className="font-bold text-lime-400">{fmtARS(p.monto)}</span><span className="text-slate-300">{p.metodo}</span><span className="text-xs text-slate-500">{p.fecha}</span><span className="text-xs text-slate-500">{p.nota}</span></div>)}</div> : <p className="mt-2 text-sm text-slate-500">Todavía no tiene entregas registradas.</p>}</div>
            {detailFor.notas && <p className="rounded-xl bg-slate-950 p-4 text-sm text-slate-300">{detailFor.notas}</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}
