import { useMemo, useRef, useState } from "react";
import {
  Wallet, TrendingUp, Package, AlertTriangle, ScanLine, Plus, Trash2, Pencil,
  CalendarCheck, BarChart3, ArrowUpCircle, ArrowDownCircle, CheckCircle2, Users, Clock, MapPin, X,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { StockItem } from "../lib/tipos";
import { nombreCompleto } from "../lib/players";
import { resolverCodigoQR } from "../lib/canje";
import { Avatar, Card, Empty, Modal, StatCard, inputCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, Tabs, btnPrimario, btnSecundario } from "./comunes";
import * as club from "../lib/club";

type Props = { data: AppData; setData: club.SetData; tab?: string; go?: (v: string) => void };
type Vista = "movimientos" | "ventas" | "cierre" | "stock" | "cuotas" | "reportes";

const VISTA_POR_TAB: Record<string, Vista> = {
  caja: "movimientos", caja_ventas: "ventas", caja_cierre: "cierre", caja_stock: "stock", caja_cuotas: "cuotas", caja_reportes: "reportes",
};
const TAB_POR_VISTA: Record<Vista, string> = {
  movimientos: "caja", ventas: "caja_ventas", cierre: "caja_cierre", stock: "caja_stock", cuotas: "caja_cuotas", reportes: "caja_reportes",
};

export default function CajaView({ data, setData, tab, go }: Props) {
  const derivada: Vista = VISTA_POR_TAB[tab || "caja"] || "movimientos";
  const [local, setLocal] = useState<Vista>(derivada);
  const vista = go ? derivada : local;
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const cambiar = (v: Vista) => {
    setLocal(v);
    setAviso(null);
    if (go) go(TAB_POR_VISTA[v]);
  };

  const bajos = club.itemsStockBajo(data).length;
  const deudores = club.deudores(data).length;
  const tabs = [
    { id: "movimientos", label: "Movimientos", icon: <Wallet size={16} /> },
    { id: "ventas", label: "Ventas", icon: <TrendingUp size={16} /> },
    { id: "cierre", label: "Cierre diario", icon: <CalendarCheck size={16} /> },
    { id: "stock", label: "Stock", icon: <Package size={16} />, badge: bajos || undefined },
    { id: "cuotas", label: "Cuotas", icon: <Users size={16} />, badge: deudores || undefined },
    { id: "reportes", label: "Reportes", icon: <BarChart3 size={16} /> },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Wallet className="text-lime-400" size={25} />}
        titulo="Caja"
        descripcion="Ingresos, gastos y cierre diario del club. El stock, las cuotas de socios y los reportes viven como submenús de Caja y se alimentan solos de turnos, clases, ventas y canjes."
      />
      <Tabs items={tabs} value={vista} onChange={(v) => cambiar(v as Vista)} />
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {vista === "movimientos" && <Movimientos data={data} setData={setData} onAviso={setAviso} irAStock={() => cambiar("stock")} irACuotas={() => cambiar("cuotas")} />}
      {vista === "ventas" && <Ventas data={data} setData={setData} onAviso={setAviso} irAStock={() => cambiar("stock")} />}
      {vista === "cierre" && <CierreDiario data={data} setData={setData} onAviso={setAviso} />}
      {vista === "stock" && <Stock data={data} setData={setData} onAviso={setAviso} />}
      {vista === "cuotas" && <Cuotas data={data} setData={setData} onAviso={setAviso} />}
      {vista === "reportes" && <Reportes data={data} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Movimientos                                                          */
/* ------------------------------------------------------------------ */
function Movimientos({ data, setData, onAviso, irAStock, irACuotas }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; irAStock: () => void; irACuotas: () => void }) {
  const hoy = club.hoyISO();
  const [form, setForm] = useState({ tipo: "ingreso" as "ingreso" | "egreso", fecha: hoy, concepto: "", categoria: "Turnos", monto: "", metodo: "Efectivo" });
  const [filtroFecha, setFiltroFecha] = useState("");
  const [q, setQ] = useState("");
  const resumenHoy = club.resumenCajaDia(data, hoy);
  const mes = club.mesISO();
  const movsMes = (data.caja || []).filter((m) => (m.fecha || "").slice(0, 7) === mes);
  const ingresosMes = movsMes.filter((m) => m.tipo === "ingreso").reduce((n, m) => n + m.monto, 0);
  const egresosMes = movsMes.filter((m) => m.tipo === "egreso").reduce((n, m) => n + m.monto, 0);
  const categorias = form.tipo === "ingreso" ? club.CATEGORIAS_INGRESO : club.CATEGORIAS_EGRESO;
  const bajos = club.itemsStockBajo(data);

  const lista = useMemo(() => (data.caja || [])
    .filter((m) => (!filtroFecha || m.fecha === filtroFecha) && (!q.trim() || `${m.concepto} ${m.categoria} ${m.metodo}`.toLowerCase().includes(q.trim().toLowerCase())))
    .sort((a, b) => `${b.fecha}${b.id}`.localeCompare(`${a.fecha}${a.id}`)), [data.caja, filtroFecha, q]);

  const registrar = () => {
    const monto = Number(form.monto);
    if (!form.concepto.trim()) return onAviso({ tipo: "error", texto: "Escribí el concepto del movimiento." });
    if (!Number.isFinite(monto) || monto <= 0) return onAviso({ tipo: "error", texto: "El monto debe ser mayor a cero." });
    club.registrarCaja(setData, { fecha: form.fecha, tipo: form.tipo, concepto: form.concepto.trim(), categoria: form.categoria, monto, metodo: form.metodo, origen: "manual" });
    setForm((f) => ({ ...f, concepto: "", monto: "" }));
    onAviso({ tipo: "ok", texto: `${form.tipo === "ingreso" ? "Ingreso" : "Gasto"} de ${club.money(monto)} registrado en ${form.categoria}.` });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Ingresos de hoy" value={club.money(resumenHoy.ingresos)} sub={`${resumenHoy.movimientos.filter((m) => m.tipo === "ingreso").length} movimientos`} />
        <StatCard label="Gastos de hoy" value={club.money(resumenHoy.egresos)} sub={`${resumenHoy.movimientos.filter((m) => m.tipo === "egreso").length} movimientos`} accent="#fb7185" />
        <StatCard label="Neto de hoy" value={club.money(resumenHoy.neto)} sub="Ingresos − gastos" accent="#38bdf8" />
        <StatCard label={`Neto de ${mes}`} value={club.money(ingresosMes - egresosMes)} sub={`Ingresos ${club.money(ingresosMes)} · Gastos ${club.money(egresosMes)}`} accent="#fbbf24" />
      </div>

      {bajos.length > 0 && (
        <button onClick={irAStock} className="flex w-full items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-left text-sm text-amber-200 hover:bg-amber-400/20">
          <AlertTriangle size={18} className="shrink-0" />
          <span><strong className="font-black">Faltantes de stock:</strong> {bajos.map((b) => `${b.nombre} (${b.cantidad})`).join(", ")}. Tocá para reponer.</span>
        </button>
      )}

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><Plus size={17} className="text-lime-400" /> Registrar movimiento</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
          <Campo label="Tipo">
            <select value={form.tipo} onChange={(e) => { const tipo = e.target.value as "ingreso" | "egreso"; setForm((f) => ({ ...f, tipo, categoria: tipo === "ingreso" ? "Turnos" : "Servicios" })); }} className={inputCls}>
              <option value="ingreso">Ingreso</option>
              <option value="egreso">Gasto</option>
            </select>
          </Campo>
          <Campo label="Fecha"><input type="date" value={form.fecha} onChange={(e) => setForm((f) => ({ ...f, fecha: e.target.value }))} className={inputCls} /></Campo>
          <Campo label="Concepto" className="xl:col-span-2"><input value={form.concepto} onChange={(e) => setForm((f) => ({ ...f, concepto: e.target.value }))} placeholder="Ej: alquiler de cancha, luz, sueldo profe…" className={inputCls} /></Campo>
          <Campo label="Categoría">
            <select value={form.categoria} onChange={(e) => setForm((f) => ({ ...f, categoria: e.target.value }))} className={inputCls}>{categorias.map((c) => <option key={c}>{c}</option>)}</select>
          </Campo>
          <Campo label="Monto ($)"><input type="number" min={0} value={form.monto} onChange={(e) => setForm((f) => ({ ...f, monto: e.target.value }))} placeholder="0" className={inputCls} /></Campo>
          <Campo label="Medio de pago">
            <select value={form.metodo} onChange={(e) => setForm((f) => ({ ...f, metodo: e.target.value }))} className={inputCls}>{club.METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}</select>
          </Campo>
          <div className="flex items-end xl:col-span-2">
            <button onClick={registrar} className={`${form.tipo === "ingreso" ? btnPrimario : "inline-flex items-center justify-center gap-2 rounded-full bg-rose-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-rose-300"}`}>
              {form.tipo === "ingreso" ? <ArrowUpCircle size={15} /> : <ArrowDownCircle size={15} />} Registrar {form.tipo === "ingreso" ? "ingreso" : "gasto"}
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Los turnos cobrados, las seños, las clases, las cuotas, las ventas de stock y los canjes entregados se registran acá automáticamente.</p>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 p-4">
          <h3 className="font-display font-bold text-white">Movimientos</h3>
          <span className="text-xs text-slate-500">{lista.length} registros</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <input type="date" aria-label="Filtrar por fecha" value={filtroFecha} onChange={(e) => setFiltroFecha(e.target.value)} className={`${inputCls} w-auto`} />
            <input aria-label="Buscar movimiento" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar concepto…" className={`${inputCls} w-48`} />
            {(filtroFecha || q) && <button onClick={() => { setFiltroFecha(""); setQ(""); }} className={btnSecundario}>Limpiar</button>}
          </div>
        </div>
        <div className="max-h-[560px] overflow-y-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="sticky top-0 bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400">
              <tr><th className="px-4 py-3">Fecha</th><th className="px-4 py-3">Concepto</th><th className="px-4 py-3">Categoría</th><th className="px-4 py-3">Medio</th><th className="px-4 py-3 text-right">Monto</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody>
              {lista.map((m) => (
                <tr key={m.id} className="border-t border-slate-800">
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{club.fechaCorta(m.fecha)}</td>
                  <td className="px-4 py-3 font-bold text-white">{m.concepto}{m.origen && m.origen !== "manual" && <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-400">{m.origen}</span>}</td>
                  <td className="px-4 py-3 text-slate-300">{m.categoria}</td>
                  <td className="px-4 py-3 text-slate-400">{m.metodo}</td>
                  <td className={`whitespace-nowrap px-4 py-3 text-right font-display font-black ${m.tipo === "ingreso" ? "text-lime-400" : "text-rose-400"}`}>{m.tipo === "ingreso" ? "+" : "−"}{club.money(m.monto)}</td>
                  <td className="px-2 py-3 text-right">
                    <button aria-label={`Eliminar movimiento ${m.concepto}`} onClick={() => { if (confirm(`¿Eliminar el movimiento «${m.concepto}» de ${club.money(m.monto)}?`)) { setData((d) => ({ ...d, caja: (d.caja || []).filter((x) => x.id !== m.id) })); onAviso({ tipo: "info", texto: "Movimiento eliminado." }); } }} className="rounded-lg bg-slate-800 p-1.5 text-rose-300 hover:bg-rose-500/20"><Trash2 size={13} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {lista.length === 0 && <div className="p-8"><Empty icon={<Wallet size={28} />} title="Sin movimientos" desc="Registrá el primer ingreso o gasto, o cobrá un turno desde Reservas para verlo acá." /></div>}
      </Card>
      <p className="text-xs text-slate-500">¿Buscás las cuotas de socios? <button onClick={irACuotas} className="font-bold text-lime-400 underline">Ir a Cuotas</button>.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ventas · punto de venta rápido con buscador                          */
/* ------------------------------------------------------------------ */
function Ventas({ data, setData, onAviso, irAStock }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; irAStock: () => void }) {
  const items = (data.stock || []).filter((i) => i.activo !== false);
  const [q, setQ] = useState("");
  const [carrito, setCarrito] = useState<Record<string, number>>({});
  const [metodo, setMetodo] = useState("Efectivo");
  const [cliente, setCliente] = useState("");
  // Productos comunes: no están en stock ni en el sistema, solo descripción + precio.
  const [comunes, setComunes] = useState<{ id: string; nombre: string; precio: number; cantidad: number }[]>([]);
  const [comNombre, setComNombre] = useState("");
  const [comPrecio, setComPrecio] = useState("");
  const [comCant, setComCant] = useState("1");

  const filtrados = useMemo(() => {
    const bus = q.trim().toLowerCase();
    return items.filter((i) => !bus || `${i.nombre} ${i.categoria || ""}`.toLowerCase().includes(bus));
  }, [items, q]);

  const lineas = useMemo(() => Object.entries(carrito)
    .map(([id, cant]) => ({ item: items.find((i) => i.id === id), cant }))
    .filter((l): l is { item: StockItem; cant: number } => !!l.item && l.cant > 0), [carrito, items]);
  const totalComunes = comunes.reduce((n, c) => n + c.precio * c.cantidad, 0);
  const total = lineas.reduce((n, l) => n + l.item.precio * l.cant, 0) + totalComunes;
  const ganancia = lineas.reduce((n, l) => n + ((l.item.precio || 0) - (l.item.costo || 0)) * l.cant, 0);
  const tieneCosto = lineas.some((l) => (l.item.costo || 0) > 0);

  const sumar = (id: string) => setCarrito((c) => {
    const item = items.find((i) => i.id === id);
    const actual = c[id] || 0;
    if (item && actual >= item.cantidad) { onAviso({ tipo: "error", texto: `Solo quedan ${item.cantidad} de «${item.nombre}».` }); return c; }
    return { ...c, [id]: actual + 1 };
  });
  const restar = (id: string) => setCarrito((c) => {
    const actual = (c[id] || 0) - 1;
    const next = { ...c };
    if (actual <= 0) delete next[id]; else next[id] = actual;
    return next;
  });

  const agregarComun = () => {
    const nombre = comNombre.trim();
    const precio = Number(comPrecio);
    const cant = Math.max(1, Number(comCant) || 1);
    if (!nombre) return onAviso({ tipo: "error", texto: "Escribí la descripción del producto común." });
    if (!Number.isFinite(precio) || precio <= 0) return onAviso({ tipo: "error", texto: "El precio debe ser mayor a cero." });
    setComunes((cs) => {
      const ex = cs.find((c) => c.nombre.toLowerCase() === nombre.toLowerCase());
      if (ex) return cs.map((c) => (c.id === ex.id ? { ...c, cantidad: c.cantidad + cant } : c));
      return [...cs, { id: `comun_${Date.now()}`, nombre, precio, cantidad: cant }];
    });
    setComNombre(""); setComPrecio(""); setComCant("1");
  };
  const sumarComun = (id: string) => setComunes((cs) => cs.map((c) => (c.id === id ? { ...c, cantidad: c.cantidad + 1 } : c)));
  const restarComun = (id: string) => setComunes((cs) => cs.flatMap((c) => (c.id !== id ? [c] : c.cantidad > 1 ? [{ ...c, cantidad: c.cantidad - 1 }] : [])));

  const cobrar = () => {
    if (!lineas.length && !comunes.length) return onAviso({ tipo: "error", texto: "Agregá al menos un producto a la venta." });
    for (const l of lineas) {
      if (l.item.cantidad < l.cant) return onAviso({ tipo: "error", texto: `Stock insuficiente de «${l.item.nombre}»: quedan ${l.item.cantidad}.` });
    }
    const nomCliente = cliente.trim();
    for (const l of lineas) {
      club.registrarMovimientoStock(setData, { itemId: l.item.id, tipo: "venta", cantidad: l.cant, motivo: `Venta en mostrador${nomCliente ? ` a ${nomCliente}` : ""}`, ref: l.item.nombre });
    }
    const detalle = [...lineas.map((l) => `${l.item.nombre} x${l.cant}`), ...comunes.map((c) => `${c.nombre} x${c.cantidad}`)].join(" + ");
    club.registrarCaja(setData, {
      fecha: club.hoyISO(), tipo: "ingreso",
      concepto: `Venta mostrador${nomCliente ? ` · ${nomCliente}` : ""} · ${detalle}`,
      categoria: "Stock", monto: total, metodo, origen: "venta", ref: lineas[0]?.item.id || "comun",
    });
    setCarrito({}); setComunes([]); setCliente("");
    onAviso({ tipo: "ok", texto: `Venta cobrada: ${club.money(total)} (${metodo}). Entró a Caja${lineas.length ? " y descontó stock" : ""}.` });
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="font-display font-bold text-white">Cobrar productos</h3>
          <span className="text-xs text-slate-500">{filtrados.length} productos</span>
          <div className="relative ml-auto w-full sm:w-64">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto para vender" className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400" />
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">⌕</span>
            {q && <button aria-label="Limpiar búsqueda" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"><X size={13} /></button>}
          </div>
        </div>
        {items.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-center">
            <p className="text-sm font-bold text-white">Todavía no hay productos en stock</p>
            <p className="mt-1 text-xs text-slate-400">Podés vender igual un producto común desde el ticket (descripción + precio), o cargar el stock.</p>
            <button onClick={irAStock} className={`${btnSecundario} mt-3`}><Plus size={13} /> Ir a Stock</button>
          </div>
        )}
        {items.length > 0 && filtrados.length === 0 && <p className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">Ningún producto coincide con «{q.trim()}».</p>}
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {filtrados.map((i) => {
            const cant = carrito[i.id] || 0;
            const agotado = i.cantidad <= 0;
            return (
              <div key={i.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${cant ? "border-lime-400/50 bg-lime-400/10" : "border-slate-800 bg-slate-950"}`}>
                {i.foto
                  ? <img src={i.foto} alt={i.nombre} className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover" />
                  : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-lg">📦</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{i.nombre}</p>
                  <p className="text-xs text-slate-500">{agotado ? "Sin stock" : `${i.cantidad} disp. · ${club.money(i.precio)}`}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button aria-label={`Quitar ${i.nombre}`} disabled={!cant} onClick={() => restar(i.id)} className="h-8 w-8 rounded-xl bg-slate-800 font-black text-slate-200 hover:bg-slate-700 disabled:opacity-30">−</button>
                  <span className="w-5 text-center font-display text-sm font-black text-white">{cant}</span>
                  <button aria-label={`Agregar ${i.nombre}`} disabled={agotado} onClick={() => sumar(i.id)} className="h-8 w-8 rounded-xl bg-lime-400 font-black text-slate-950 hover:bg-lime-300 disabled:opacity-30">+</button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card className="h-fit p-5 xl:sticky xl:top-20">
        <h3 className="font-display font-bold text-white">Ticket de venta</h3>
        {lineas.length === 0 && comunes.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">Tocá + en los productos para armar la venta, o agregá un producto común abajo.</p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {lineas.map((l) => (
              <li key={l.item.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-slate-200"><strong className="text-lime-300">{l.cant}×</strong> {l.item.nombre}</span>
                <span className="font-mono2 text-xs text-slate-400">{club.money(l.item.precio * l.cant)}</span>
                <button aria-label={`Quitar ${l.item.nombre}`} onClick={() => restar(l.item.id)} className="rounded-lg bg-slate-800 p-1 text-slate-400 hover:text-rose-300"><Trash2 size={12} /></button>
              </li>
            ))}
            {comunes.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate text-slate-200"><strong className="text-lime-300">{c.cantidad}×</strong> {c.nombre} <span className="rounded-full bg-slate-800 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-400">común</span></span>
                <span className="font-mono2 text-xs text-slate-400">{club.money(c.precio * c.cantidad)}</span>
                <div className="flex items-center gap-1">
                  <button aria-label={`Menos ${c.nombre}`} onClick={() => restarComun(c.id)} className="h-6 w-6 rounded-lg bg-slate-800 text-xs font-black text-slate-200 hover:bg-slate-700">−</button>
                  <button aria-label={`Más ${c.nombre}`} onClick={() => sumarComun(c.id)} className="h-6 w-6 rounded-lg bg-lime-400 text-xs font-black text-slate-950 hover:bg-lime-300">+</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
          <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 p-3">
            <p className="text-[11px] font-black uppercase tracking-widest text-slate-400">Producto común (sin stock)</p>
            <div className="mt-2 space-y-2">
              <input value={comNombre} onChange={(e) => setComNombre(e.target.value)} placeholder="Descripción (ej: servicio, alquiler, otro)" className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" min={0} value={comPrecio} onChange={(e) => setComPrecio(e.target.value)} placeholder="Precio $" className={inputCls} />
                <input type="number" min={1} value={comCant} onChange={(e) => setComCant(e.target.value)} placeholder="Cant." className={inputCls} />
              </div>
              <button onClick={agregarComun} className={`${btnSecundario} w-full`}><Plus size={14} /> Agregar al ticket</button>
            </div>
          </div>
          <Campo label="Cliente (opcional)"><input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nombre o grupo" className={inputCls} /></Campo>
          <Campo label="Medio de pago">
            <div className="flex flex-wrap gap-2">
              {club.METODOS_PAGO.map((m) => <button key={m} onClick={() => setMetodo(m)} className={`rounded-full px-3 py-2 text-xs font-bold ${metodo === m ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`}>{m}</button>)}
            </div>
          </Campo>
          <div className="flex items-end justify-between">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Total</p>
            <p className="font-display text-3xl font-black text-white">{club.money(total)}</p>
          </div>
          {tieneCosto && <p className="text-right text-xs font-bold text-lime-300">Ganancia estimada: {club.money(ganancia)}</p>}
          <button onClick={cobrar} disabled={!lineas.length && !comunes.length} className={`${btnPrimario} w-full`}><CheckCircle2 size={15} /> Cobrar {club.money(total)}</button>
          <p className="text-[11px] text-slate-500">Al cobrar entra a Caja (categoría Stock) y descuenta el stock de los productos del sistema. Los comunes no descuentan nada.</p>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cierre diario                                                        */
/* ------------------------------------------------------------------ */
function CierreDiario({ data, setData, onAviso }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void }) {
  const [fecha, setFecha] = useState(club.hoyISO());
  const resumen = club.resumenCajaDia(data, fecha);
  const existente = club.cierreDeFecha(data, fecha);
  const [saldoInicial, setSaldoInicial] = useState(() => String(existente?.saldoInicial ?? 0));
  const [contado, setContado] = useState(() => String(existente?.contado ?? 0));
  const [notas, setNotas] = useState(existente?.notas || "");

  const elegirFecha = (f: string) => {
    setFecha(f);
    const c = club.cierreDeFecha(data, f);
    setSaldoInicial(String(c?.saldoInicial ?? 0));
    setContado(String(c?.contado ?? 0));
    setNotas(c?.notas || "");
  };
  const inicial = Number(saldoInicial) || 0;
  const esperado = inicial + resumen.ingresos - resumen.egresos;
  const contadoNum = Number(contado) || 0;
  const diferencia = contadoNum - esperado;

  const cerrar = () => {
    if (existente && !confirm(`Ya hay un cierre para el ${club.fechaCorta(fecha)}. ¿Reemplazarlo?`)) return;
    club.guardarCierreCaja(setData, { fecha, saldoInicial: inicial, ingresos: resumen.ingresos, egresos: resumen.egresos, esperado, contado: contadoNum, diferencia, notas: notas.trim() });
    onAviso({ tipo: "ok", texto: `Cierre del ${club.fechaCorta(fecha)} guardado. Diferencia: ${club.money(diferencia)}.` });
  };
  const cierres = [...(data.cierres_caja || [])].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><CalendarCheck size={18} className="text-lime-400" /> Cierre de caja diario</h3>
            <p className="mt-1 text-sm text-slate-400">Contá la plata que hay en caja al terminar el día y comparala con lo que el sistema espera.</p>
          </div>
          <input type="date" aria-label="Fecha del cierre" value={fecha} onChange={(e) => e.target.value && elegirFecha(e.target.value)} className={`${inputCls} w-auto`} />
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Campo label="Saldo inicial en caja ($)"><input type="number" value={saldoInicial} onChange={(e) => setSaldoInicial(e.target.value)} className={inputCls} /></Campo>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Ingresos del día</p>
            <p className="font-display text-2xl font-black text-lime-400">{club.money(resumen.ingresos)}</p>
          </div>
          <div className="rounded-2xl bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Gastos del día</p>
            <p className="font-display text-2xl font-black text-rose-400">{club.money(resumen.egresos)}</p>
          </div>
          <div className="rounded-2xl border border-sky-400/30 bg-sky-400/10 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-sky-300">Esperado en caja</p>
            <p className="font-display text-2xl font-black text-white">{club.money(esperado)}</p>
          </div>
          <Campo label="Contado en caja ($)"><input type="number" value={contado} onChange={(e) => setContado(e.target.value)} className={inputCls} /></Campo>
          <div className={`rounded-2xl p-4 ${diferencia === 0 ? "bg-lime-400/10" : diferencia > 0 ? "bg-amber-400/10" : "bg-rose-500/10"}`}>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Diferencia</p>
            <p className={`font-display text-2xl font-black ${diferencia === 0 ? "text-lime-400" : diferencia > 0 ? "text-amber-300" : "text-rose-400"}`}>{diferencia > 0 ? "+" : ""}{club.money(diferencia)}</p>
          </div>
          <Campo label="Notas del cierre" className="md:col-span-2"><input value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Ej: faltó vuelto, se pagó un service…" className={inputCls} /></Campo>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={cerrar} className={btnPrimario}><CheckCircle2 size={15} /> {existente ? "Actualizar cierre del día" : "Guardar cierre del día"}</button>
          {existente && <Pill tono="lime">Cerrado: {club.money(existente.contado)} contados · {club.money(existente.diferencia)} de diferencia</Pill>}
        </div>
        {resumen.porMetodo.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {resumen.porMetodo.map((p) => <span key={p.metodo} className="rounded-full bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-300">{p.metodo}: <span className={p.monto >= 0 ? "text-lime-400" : "text-rose-400"}>{club.money(p.monto)}</span></span>)}
          </div>
        )}
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h3 className="font-display font-bold text-white">Movimientos del {club.fechaCorta(fecha)}</h3>
          {resumen.movimientos.length === 0 && <p className="mt-3 text-sm text-slate-400">No hay movimientos cargados para ese día.</p>}
          <ul className="mt-3 space-y-2">
            {resumen.movimientos.map((m) => (
              <li key={m.id} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                <span className={`h-2 w-2 shrink-0 rounded-full ${m.tipo === "ingreso" ? "bg-lime-400" : "bg-rose-400"}`} />
                <span className="min-w-0 flex-1 truncate text-slate-200">{m.concepto}</span>
                <span className="text-xs text-slate-500">{m.categoria}</span>
                <span className={`font-display font-black ${m.tipo === "ingreso" ? "text-lime-400" : "text-rose-400"}`}>{m.tipo === "ingreso" ? "+" : "−"}{club.money(m.monto)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h3 className="font-display font-bold text-white">Últimos cierres</h3>
          {cierres.length === 0 && <p className="mt-3 text-sm text-slate-400">Todavía no guardaste ningún cierre diario.</p>}
          <ul className="mt-3 space-y-2">
            {cierres.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 font-bold capitalize text-white">{club.fechaLarga(c.fecha)}</span>
                <span className="text-xs text-slate-400">Ing. {club.money(c.ingresos)} · Gast. {club.money(c.egresos)}</span>
                <Pill tono={c.diferencia === 0 ? "lime" : Math.abs(c.diferencia) < 5000 ? "amber" : "rose"}>Dif. {club.money(c.diferencia)}</Pill>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stock                                                                */
/* ------------------------------------------------------------------ */
function Stock({ data, setData, onAviso }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void }) {
  const items = data.stock || [];
  const bajos = club.itemsStockBajo(data);
  const [form, setForm] = useState<Partial<StockItem> | null>(null);
  const [venta, setVenta] = useState<{ itemId: string; cantidad: string; metodo: string; cliente: string } | null>(null);
  const [reponer, setReponer] = useState<{ itemId: string; cantidad: string; motivo: string; gasto: boolean; monto: string } | null>(null);
  const [q, setQ] = useState("");
  const fotoRef = useRef<HTMLInputElement>(null);

  const filtrados = useMemo(() => {
    const bus = q.trim().toLowerCase();
    return items.filter((i) => !bus || `${i.nombre} ${i.categoria || ""}`.toLowerCase().includes(bus));
  }, [items, q]);

  const set = (k: keyof StockItem, v: string | number | null) => setForm((f) => ({ ...(f || {}), [k]: v }));
  const subirFoto = (file: File | undefined) => {
    if (!file) return;
    if (file.size > 1_800_000) { onAviso({ tipo: "error", texto: "La foto pesa más de 1,8 MB. Usá una más liviana." }); return; }
    const reader = new FileReader();
    reader.onload = () => set("foto", String(reader.result));
    reader.readAsDataURL(file);
  };
  const guardarItem = () => {
    if (!form?.nombre?.trim()) return onAviso({ tipo: "error", texto: "El producto necesita un nombre." });
    const item: StockItem = {
      id: form.id || uid("stock"), nombre: form.nombre.trim(), categoria: form.categoria?.trim() || "General",
      cantidad: Math.max(0, Number(form.cantidad) || 0), minimo: Math.max(0, Number(form.minimo) || 0),
      precio: Math.max(0, Number(form.precio) || 0), costo: Math.max(0, Number(form.costo) || 0) || 0,
      foto: form.foto || null, productoId: form.productoId || null, activo: true,
    };
    setData((d) => ({ ...d, stock: d.stock?.some((s) => s.id === item.id) ? d.stock.map((s) => (s.id === item.id ? item : s)) : [...(d.stock || []), item] }));
    setForm(null);
    onAviso({ tipo: "ok", texto: `Producto «${item.nombre}» guardado en el stock.` });
  };
  const vender = () => {
    if (!venta) return;
    const res = club.venderStock(setData, data, { itemId: venta.itemId, cantidad: Number(venta.cantidad) || 0, metodo: venta.metodo, cliente: venta.cliente.trim() || undefined });
    onAviso({ tipo: res.ok ? "ok" : "error", texto: res.mensaje });
    if (res.ok) setVenta(null);
  };
  const reponerStock = () => {
    if (!reponer) return;
    const cantidad = Number(reponer.cantidad) || 0;
    if (cantidad <= 0) return onAviso({ tipo: "error", texto: "Indicá una cantidad mayor a cero." });
    const item = items.find((i) => i.id === reponer.itemId);
    club.registrarMovimientoStock(setData, { itemId: reponer.itemId, tipo: "entrada", cantidad, motivo: reponer.motivo.trim() || "Reposición" });
    if (reponer.gasto && Number(reponer.monto) > 0) {
      club.registrarCaja(setData, { fecha: club.hoyISO(), tipo: "egreso", concepto: `Compra de stock: ${item?.nombre || "producto"} x${cantidad}`, categoria: "Compras de stock", monto: Number(reponer.monto), metodo: "Efectivo", origen: "stock" });
    }
    onAviso({ tipo: "ok", texto: `Ingresaron ${cantidad} unidades de ${item?.nombre || "producto"}${reponer.gasto ? " y se registró la compra en Caja" : ""}.` });
    setReponer(null);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Productos en stock" value={items.length} sub="Ítems activos" />
        <StatCard label="Unidades totales" value={items.reduce((n, i) => n + i.cantidad, 0)} sub="Suma de cantidades" accent="#38bdf8" />
        <StatCard label="Faltantes" value={bajos.length} sub="En el mínimo o por debajo" accent={bajos.length ? "#fb7185" : "#a3e635"} />
        <StatCard label="Valor del stock" value={club.money(items.reduce((n, i) => n + i.cantidad * i.precio, 0))} sub="Cantidad × precio" accent="#fbbf24" />
      </div>

      {bajos.length > 0 && (
        <Aviso tipo="error">
          <strong>Hay que reponer:</strong> {bajos.map((b) => `${b.nombre} (quedan ${b.cantidad}, mínimo ${b.minimo})`).join(" · ")}.
        </Aviso>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-400">Las ventas y los canjes entregados descuentan stock automáticamente y registran el ingreso en Caja.</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto en stock" className="w-52 rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400" />
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">⌕</span>
            {q && <button aria-label="Limpiar búsqueda" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"><X size={13} /></button>}
          </div>
          <button onClick={() => setForm({ nombre: "", categoria: "General", cantidad: 0, minimo: 1, precio: 0, costo: 0, foto: null, productoId: "" })} className={btnPrimario}><Plus size={15} /> Nuevo producto</button>
        </div>
      </div>

      {items.length === 0 ? (
        <Empty icon={<Package size={28} />} title="Stock vacío" desc="Cargá los productos que vendés o alquilás (pelotas, grips, palas, bebidas) con su cantidad, mínimo, costo, precio y foto." action={<button onClick={() => setForm({ nombre: "", categoria: "General", cantidad: 0, minimo: 1, precio: 0, costo: 0, foto: null, productoId: "" })} className={btnPrimario}><Plus size={14} /> Nuevo producto</button>} />
      ) : filtrados.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">Ningún producto coincide con «{q.trim()}».</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtrados.map((i) => {
            const bajo = i.cantidad <= i.minimo;
            const margen = (i.precio || 0) - (i.costo || 0);
            return (
              <Card key={i.id} className={`p-4 ${bajo ? "border-rose-400/40" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    {i.foto
                      ? <img src={i.foto} alt={i.nombre} className="h-12 w-12 shrink-0 rounded-xl border border-slate-700 object-cover" />
                      : <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-lg">📦</span>}
                    <div className="min-w-0">
                      <p className="truncate font-display font-black text-white">{i.nombre}</p>
                      <p className="text-xs text-slate-400">{i.categoria} · {club.money(i.precio)} c/u</p>
                      {(i.costo || 0) > 0 && <p className="text-[11px] text-slate-500">Costo {club.money(i.costo || 0)} · <span className={margen >= 0 ? "font-bold text-lime-300" : "font-bold text-rose-300"}>{margen >= 0 ? "+" : "−"}{club.money(Math.abs(margen))}</span></p>}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button aria-label={`Editar ${i.nombre}`} onClick={() => setForm({ ...i })} className="rounded-lg bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><Pencil size={13} /></button>
                    <button aria-label={`Eliminar ${i.nombre}`} onClick={() => { if (confirm(`¿Eliminar «${i.nombre}» del stock?`)) { setData((d) => ({ ...d, stock: (d.stock || []).filter((x) => x.id !== i.id) })); onAviso({ tipo: "info", texto: "Producto eliminado del stock." }); } }} className="rounded-lg bg-slate-800 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="mt-4 flex items-end gap-3">
                  <p className={`font-display text-4xl font-black leading-none ${bajo ? "text-rose-400" : "text-lime-400"}`}>{i.cantidad}</p>
                  <p className="pb-1 text-xs text-slate-400">unidades · mínimo {i.minimo}</p>
                  {bajo && <Pill tono="rose"><AlertTriangle size={11} /> Reponer</Pill>}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button onClick={() => setVenta({ itemId: i.id, cantidad: "1", metodo: "Efectivo", cliente: "" })} disabled={i.cantidad <= 0} className={btnPrimario}><TrendingUp size={14} /> Vender</button>
                  <button onClick={() => setReponer({ itemId: i.id, cantidad: "", motivo: "Reposición", gasto: false, monto: "" })} className={btnSecundario}><Plus size={14} /> Reponer</button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {(data.stock_movimientos || []).length > 0 && (
        <Card className="p-5">
          <h3 className="font-display font-bold text-white">Últimos movimientos de stock</h3>
          <ul className="mt-3 space-y-2">
            {(data.stock_movimientos || []).slice(0, 10).map((m) => {
              const item = items.find((i) => i.id === m.itemId);
              return (
                <li key={m.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                  <Pill tono={m.tipo === "entrada" ? "lime" : m.tipo === "ajuste" ? "amber" : m.tipo === "canje" ? "violet" : "rose"}>{m.tipo}</Pill>
                  <span className="min-w-0 flex-1 truncate text-slate-200">{item?.nombre || "Producto"}: {m.tipo === "salida" || m.tipo === "venta" || m.tipo === "canje" ? "−" : m.tipo === "ajuste" ? "" : "+"}{Math.abs(m.cantidad)}</span>
                  <span className="truncate text-xs text-slate-500">{m.motivo}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Editar producto" : "Nuevo producto"} wide>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Nombre" className="sm:col-span-2"><input value={form.nombre || ""} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej: Tubo de pelotas" className={inputCls} /></Campo>
            <Campo label="Categoría"><input value={form.categoria || ""} onChange={(e) => set("categoria", e.target.value)} placeholder="Pelotas, indumentaria, bebidas…" className={inputCls} /></Campo>
            <Campo label="Precio de costo ($)"><input type="number" min={0} value={form.costo ?? 0} onChange={(e) => set("costo", Number(e.target.value))} placeholder="0" className={inputCls} /></Campo>
            <Campo label="Precio de venta ($)"><input type="number" min={0} value={form.precio ?? 0} onChange={(e) => set("precio", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Foto del producto (opcional)" className="sm:col-span-2">
              <div className="flex flex-wrap items-center gap-3">
                {form.foto
                  ? <img src={form.foto} alt="Foto del producto" className="h-16 w-16 rounded-xl border border-slate-700 object-cover" />
                  : <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-slate-800 text-2xl">📦</span>}
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => fotoRef.current?.click()} className={btnSecundario}>Subir foto</button>
                  {form.foto && <button onClick={() => set("foto", null)} className={btnSecundario}>Quitar foto</button>}
                </div>
                <input ref={fotoRef} type="file" accept="image/*" className="hidden" onChange={(e) => { subirFoto(e.target.files?.[0]); e.currentTarget.value = ""; }} />
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">La foto también se muestra en Pedidos y en Ventas. Máximo 1,8 MB.</p>
            </Campo>
            <Campo label="Cantidad en stock"><input type="number" min={0} value={form.cantidad ?? 0} onChange={(e) => set("cantidad", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Mínimo de aviso"><input type="number" min={0} value={form.minimo ?? 0} onChange={(e) => set("minimo", Number(e.target.value))} className={inputCls} /></Campo>
            <Campo label="Producto de Grupos asociado (opcional)" className="sm:col-span-2">
              <select value={form.productoId || ""} onChange={(e) => set("productoId", e.target.value || null)} className={inputCls}>
                <option value="">Sin asociar</option>
                {(data.productos || []).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </Campo>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button onClick={() => setForm(null)} className={btnSecundario}>Cancelar</button>
              <button onClick={guardarItem} className={btnPrimario}><CheckCircle2 size={14} /> Guardar producto</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!venta} onClose={() => setVenta(null)} title="Registrar venta">
        {venta && (() => {
          const item = items.find((i) => i.id === venta.itemId);
          const cant = Number(venta.cantidad) || 0;
          return (
            <div className="space-y-3">
              <div className="rounded-2xl bg-slate-950 p-4">
                <p className="font-display font-black text-white">{item?.nombre}</p>
                <p className="text-xs text-slate-400">Stock disponible: {item?.cantidad} · Precio: {club.money(item?.precio || 0)}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Cantidad"><input type="number" min={1} value={venta.cantidad} onChange={(e) => setVenta((v) => (v ? { ...v, cantidad: e.target.value } : v))} className={inputCls} /></Campo>
                <Campo label="Medio de pago"><select value={venta.metodo} onChange={(e) => setVenta((v) => (v ? { ...v, metodo: e.target.value } : v))} className={inputCls}>{club.METODOS_PAGO.map((m) => <option key={m}>{m}</option>)}</select></Campo>
                <Campo label="Cliente (opcional)" className="col-span-2"><input value={venta.cliente} onChange={(e) => setVenta((v) => (v ? { ...v, cliente: e.target.value } : v))} placeholder="Nombre o grupo" className={inputCls} /></Campo>
              </div>
              <p className="text-sm font-bold text-lime-300">Total: {club.money((item?.precio || 0) * cant)}</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setVenta(null)} className={btnSecundario}>Cancelar</button>
                <button onClick={vender} disabled={cant <= 0 || cant > (item?.cantidad || 0)} className={btnPrimario}><TrendingUp size={14} /> Registrar venta</button>
              </div>
            </div>
          );
        })()}
      </Modal>

      <Modal open={!!reponer} onClose={() => setReponer(null)} title="Reponer stock">
        {reponer && (() => {
          const item = items.find((i) => i.id === reponer.itemId);
          return (
            <div className="space-y-3">
              <div className="rounded-2xl bg-slate-950 p-4">
                <p className="font-display font-black text-white">{item?.nombre}</p>
                <p className="text-xs text-slate-400">Stock actual: {item?.cantidad} unidades</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Cantidad que ingresa"><input type="number" min={1} value={reponer.cantidad} onChange={(e) => setReponer((r) => (r ? { ...r, cantidad: e.target.value } : r))} className={inputCls} /></Campo>
                <Campo label="Motivo"><input value={reponer.motivo} onChange={(e) => setReponer((r) => (r ? { ...r, motivo: e.target.value } : r))} className={inputCls} /></Campo>
              </div>
              <label className="flex items-center gap-2 text-sm font-bold text-slate-200"><input type="checkbox" checked={reponer.gasto} onChange={(e) => setReponer((r) => (r ? { ...r, gasto: e.target.checked, monto: r.monto || String((item?.precio || 0) * (Number(r.cantidad) || 0)) } : r))} className="h-4 w-4 accent-lime-400" /> Registrar la compra como gasto en Caja</label>
              {reponer.gasto && <Campo label="Monto del gasto ($)"><input type="number" min={0} value={reponer.monto} onChange={(e) => setReponer((r) => (r ? { ...r, monto: e.target.value } : r))} className={inputCls} /></Campo>}
              <div className="flex justify-end gap-2">
                <button onClick={() => setReponer(null)} className={btnSecundario}>Cancelar</button>
                <button onClick={reponerStock} className={btnPrimario}><Package size={14} /> Ingresar stock</button>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cuotas de socios                                                     */
/* ------------------------------------------------------------------ */
function Cuotas({ data, setData, onAviso }: { data: AppData; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void }) {
  const cfg = club.cuotasConfig(data);
  const [mes, setMes] = useState(club.mesISO());
  const [monto, setMonto] = useState(String(cfg.monto));
  const [dia, setDia] = useState(cfg.diaVencimiento);
  const [codigo, setCodigo] = useState("");
  const [escaneadoId, setEscaneadoId] = useState<string | null>(null);
  const deudores = club.deudores(data);
  const cuotasMes = (data.cuotas || []).filter((c) => c.mes === mes);
  const pagadas = cuotasMes.filter((c) => c.estado === "pagada");
  const recaudado = pagadas.reduce((n, c) => n + c.monto, 0);
  const faltan = data.jugadores_catalogo.filter((j) => !cuotasMes.some((c) => c.jugadorId === j.id)).length;
  const escaneado = escaneadoId ? data.jugadores_catalogo.find((j) => j.id === escaneadoId) : null;
  const estadoEscaneado = escaneado ? club.estadoSocio(data, escaneado.id) : null;

  const generar = () => {
    setData((d) => ({ ...d, cuotas_config: { monto: Number(monto) || 0, diaVencimiento: Number(dia) || 10 } }));
    club.generarCuotasMes(setData, mes, Number(monto) || 0, Number(dia) || 10);
    onAviso({ tipo: "ok", texto: `Cuotas de ${mes} generadas para ${faltan} socio${faltan === 1 ? "" : "s"} (${club.money(Number(monto) || 0)} c/u, vencen el día ${dia}).` });
  };
  const buscarCarnet = () => {
    const texto = codigo.trim();
    if (!texto) return;
    const j = resolverCodigoQR(data, texto) || data.jugadores_catalogo.find((x) => x.id === texto) || data.jugadores_catalogo.find((x) => nombreCompleto(x).toLowerCase().includes(texto.toLowerCase()));
    if (!j) return onAviso({ tipo: "error", texto: "No se encontró un socio con ese código de carnet." });
    setEscaneadoId(j.id);
    const est = club.estadoSocio(data, j.id);
    onAviso({ tipo: est.estado === "deudor" ? "error" : "ok", texto: `${nombreCompleto(j)}: ${est.estado === "deudor" ? `debe ${club.money(est.deuda)}${est.vencidas ? ` (${est.vencidas} vencida${est.vencidas === 1 ? "" : "s"})` : ""}` : est.estado === "al-dia" ? "socio al día" : "sin cuotas generadas"}.` });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Deudores" value={deudores.length} sub="Con cuotas pendientes" accent={deudores.length ? "#fb7185" : "#a3e635"} />
        <StatCard label="Deuda total" value={club.money(deudores.reduce((n, d) => n + d.deuda, 0))} sub="Suma de cuotas impagas" accent="#fbbf24" />
        <StatCard label={`Recaudado ${mes}`} value={club.money(recaudado)} sub={`${pagadas.length} de ${cuotasMes.length} cuotas pagadas`} accent="#38bdf8" />
        <StatCard label="Sin cuota generada" value={faltan} sub={`Para ${mes}`} />
      </div>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><Users size={18} className="text-lime-400" /> Generar cuotas del mes</h3>
        <div className="mt-4 grid gap-3 md:grid-cols-4">
          <Campo label="Mes"><input type="month" value={mes} onChange={(e) => setMes(e.target.value || club.mesISO())} className={inputCls} /></Campo>
          <Campo label="Monto de la cuota ($)"><input type="number" min={0} value={monto} onChange={(e) => setMonto(e.target.value)} className={inputCls} /></Campo>
          <Campo label="Día de vencimiento"><input type="number" min={1} max={28} value={dia} onChange={(e) => setDia(Number(e.target.value))} className={inputCls} /></Campo>
          <div className="flex items-end"><button onClick={generar} disabled={faltan === 0} className={btnPrimario}><Plus size={14} /> Generar para {faltan} socio{faltan === 1 ? "" : "s"}</button></div>
        </div>
        <p className="mt-3 text-xs text-slate-500">Se genera una cuota por cada jugador del padrón que aún no la tenga para ese mes. El pago se registra en Caja como ingreso de «Cuotas».</p>
      </Card>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><ScanLine size={18} className="text-lime-400" /> Escanear carnet: estado del socio</h3>
        <p className="mt-1 text-sm text-slate-400">Escaneá el QR del carnet (o pegá el código) y mirá al instante si el socio está al día o debe cuotas.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <input aria-label="Código del carnet" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") buscarCarnet(); }} placeholder="PADCLUB|… o número de socio / nombre" className={`${inputCls} min-w-0 flex-1`} />
          <button onClick={buscarCarnet} className={btnPrimario}><ScanLine size={14} /> Consultar estado</button>
        </div>
        {escaneado && estadoEscaneado && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-slate-700 bg-slate-950 p-4">
            <Avatar nombre={nombreCompleto(escaneado)} foto={escaneado.foto} size={52} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-lg font-black text-white">{nombreCompleto(escaneado)}</p>
              <p className="text-xs text-slate-400">Socio N° {escaneado.numeroSocio || "—"} · {escaneado.categoria || "sin categoría"}</p>
            </div>
            <div className="text-right">
              {estadoEscaneado.estado === "al-dia" && <Pill tono="lime"><CheckCircle2 size={12} /> Al día</Pill>}
              {estadoEscaneado.estado === "deudor" && <Pill tono="rose"><AlertTriangle size={12} /> Debe {club.money(estadoEscaneado.deuda)}</Pill>}
              {estadoEscaneado.estado === "sin-cuotas" && <Pill tono="slate">Sin cuotas generadas</Pill>}
              {estadoEscaneado.estado === "deudor" && <p className="mt-1 text-[11px] text-slate-400">{estadoEscaneado.cuotas.filter((c) => c.estado === "pendiente").map((c) => c.mes).join(", ")}</p>}
            </div>
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
          <h3 className="font-display font-bold text-white">Cuotas de {mes}</h3>
          <span className="text-xs text-slate-500">{cuotasMes.length} cuotas · {pagadas.length} pagadas</span>
        </div>
        {cuotasMes.length === 0 ? (
          <div className="p-8"><Empty icon={<Users size={28} />} title="No hay cuotas de ese mes" desc="Generá las cuotas del mes para todos los socios del padrón." /></div>
        ) : (
          <div className="max-h-[460px] overflow-y-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="sticky top-0 bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><tr><th className="px-4 py-3">Socio</th><th className="px-4 py-3">Vencimiento</th><th className="px-4 py-3">Estado</th><th className="px-4 py-3 text-right">Monto</th><th className="px-4 py-3" /></tr></thead>
              <tbody>
                {cuotasMes.map((c) => {
                  const j = data.jugadores_catalogo.find((x) => x.id === c.jugadorId);
                  const vencida = c.estado === "pendiente" && c.vencimiento < club.hoyISO();
                  return (
                    <tr key={c.id} className="border-t border-slate-800">
                      <td className="px-4 py-3"><span className="font-bold text-white">{j ? nombreCompleto(j) : "Socio"}</span></td>
                      <td className="px-4 py-3 text-xs text-slate-400">{club.fechaCorta(c.vencimiento)}</td>
                      <td className="px-4 py-3">{c.estado === "pagada" ? <Pill tono="lime">Pagada</Pill> : vencida ? <Pill tono="rose">Vencida</Pill> : <Pill tono="amber">Pendiente</Pill>}</td>
                      <td className="px-4 py-3 text-right font-display font-black text-white">{club.money(c.monto)}</td>
                      <td className="px-4 py-3 text-right">
                        {c.estado === "pendiente" && <button onClick={() => { club.pagarCuota(setData, data, c.id, "Efectivo"); onAviso({ tipo: "ok", texto: `Cuota de ${j ? nombreCompleto(j) : "socio"} pagada: ingreso registrado en Caja.` }); }} className="rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-lime-300">Cobrar</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><AlertTriangle size={18} className="text-rose-400" /> Deudores</h3>
        {deudores.length === 0 ? <p className="mt-3 text-sm text-slate-400">No hay socios con cuotas pendientes.</p> : (
          <ul className="mt-3 space-y-2">
            {deudores.map((d) => {
              const j = data.jugadores_catalogo.find((x) => x.id === d.jugadorId);
              const nombre = j ? nombreCompleto(j) : "Socio";
              const texto = `Hola ${nombre.split(" ")[0]}! Te recordamos que tenés ${club.money(d.deuda)} en cuotas del club${d.vencidas ? ` (${d.vencidas} vencida${d.vencidas === 1 ? "" : "s"})` : ""}. ¡Gracias!`;
              return (
                <li key={d.jugadorId} className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                  <Avatar nombre={nombre} foto={j?.foto} size={32} />
                  <span className="min-w-0 flex-1 truncate font-bold text-white">{nombre}</span>
                  {d.vencidas > 0 && <Pill tono="rose">{d.vencidas} vencida{d.vencidas === 1 ? "" : "s"}</Pill>}
                  <span className="font-display font-black text-rose-300">{club.money(d.deuda)}</span>
                  <a href={`https://wa.me/${(j?.telefono || "").replace(/\D/g, "")}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className="rounded-full bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-lime-300 hover:bg-slate-700">Recordar por WhatsApp</a>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Reportes                                                             */
/* ------------------------------------------------------------------ */
function Reportes({ data }: { data: AppData }) {
  const meses = club.ingresosPorMes(data, 6);
  const maxMes = Math.max(1, ...meses.map((m) => Math.max(m.ingresos, m.egresos)));
  const horarios = club.horariosMasPedidos(data, 8);
  const maxHora = Math.max(1, ...horarios.map((h) => h.cantidad));
  const productos = club.productosMasVendidos(data, 8);
  const maxProd = Math.max(1, ...productos.map((p) => p.cantidad));
  const canchas = club.ocupacionPorCancha(data, club.hoyISO(), 7);
  const maxCancha = Math.max(1, ...canchas.map((c) => c.horas));
  const totalIngresos = (data.caja || []).filter((m) => m.tipo === "ingreso").reduce((n, m) => n + m.monto, 0);
  const totalEgresos = (data.caja || []).filter((m) => m.tipo === "egreso").reduce((n, m) => n + m.monto, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Ingresos acumulados" value={club.money(totalIngresos)} sub="Todos los movimientos" />
        <StatCard label="Gastos acumulados" value={club.money(totalEgresos)} sub="Todos los movimientos" accent="#fb7185" />
        <StatCard label="Resultado" value={club.money(totalIngresos - totalEgresos)} sub="Ingresos − gastos" accent="#38bdf8" />
        <StatCard label="Productos vendidos" value={productos.reduce((n, p) => n + p.cantidad, 0)} sub="Stock + consumos de grupos" accent="#fbbf24" />
      </div>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><BarChart3 size={18} className="text-lime-400" /> Ingresos y gastos por mes</h3>
        <div className="mt-6 flex h-56 items-end gap-3">
          {meses.map((m) => (
            <div key={m.mes} className="flex min-w-0 flex-1 flex-col items-center gap-2">
              <div className="flex h-44 w-full items-end justify-center gap-1">
                <div className="w-1/2 max-w-[26px] rounded-t-lg bg-lime-400" style={{ height: `${Math.max(2, (m.ingresos / maxMes) * 100)}%` }} title={`Ingresos ${club.money(m.ingresos)}`} />
                <div className="w-1/2 max-w-[26px] rounded-t-lg bg-rose-400" style={{ height: `${Math.max(2, (m.egresos / maxMes) * 100)}%` }} title={`Gastos ${club.money(m.egresos)}`} />
              </div>
              <span className="text-[11px] font-bold capitalize text-slate-400">{m.etiqueta}</span>
              <span className={`text-[11px] font-black ${m.neto >= 0 ? "text-lime-300" : "text-rose-300"}`}>{club.money(m.neto)}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex gap-4 text-[11px] font-bold text-slate-400"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-lime-400" /> Ingresos</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded bg-rose-400" /> Gastos</span></div>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><Clock size={18} className="text-lime-400" /> Horarios más pedidos</h3>
          <p className="mt-1 text-xs text-slate-500">Cantidad de turnos (sueltos y fijos) por franja horaria.</p>
          {horarios.length === 0 ? <p className="mt-4 text-sm text-slate-400">Todavía no hay turnos cargados en Reservas.</p> : (
            <ul className="mt-4 space-y-2.5">
              {horarios.map((h) => (
                <li key={h.hora} className="flex items-center gap-3">
                  <span className="w-14 font-mono2 text-sm font-bold text-slate-300">{h.hora}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-lime-400 to-emerald-400" style={{ width: `${(h.cantidad / maxHora) * 100}%` }} /></div>
                  <span className="w-8 text-right text-sm font-black text-white">{h.cantidad}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><Package size={18} className="text-lime-400" /> Productos más vendidos</h3>
          <p className="mt-1 text-xs text-slate-500">Ventas de stock y consumos cargados en Grupos de Pádel.</p>
          {productos.length === 0 ? <p className="mt-4 text-sm text-slate-400">Todavía no hay ventas ni consumos registrados.</p> : (
            <ul className="mt-4 space-y-2.5">
              {productos.map((p) => (
                <li key={p.nombre} className="flex items-center gap-3">
                  <span className="w-36 truncate text-sm font-bold text-slate-200" title={p.nombre}>{p.nombre}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-violet-400" style={{ width: `${(p.cantidad / maxProd) * 100}%` }} /></div>
                  <span className="w-8 text-right text-sm font-black text-white">{p.cantidad}</span>
                  <span className="hidden w-20 text-right text-xs text-slate-400 sm:block">{club.money(p.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display font-bold text-white"><MapPin size={18} className="text-lime-400" /> Ocupación por cancha (próximos 7 días)</h3>
        {canchas.length === 0 ? <p className="mt-4 text-sm text-slate-400">No hay turnos, fijos ni clases en la próxima semana.</p> : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {canchas.map((c) => (
              <div key={c.cancha} className="rounded-2xl bg-slate-950 p-4">
                <p className="truncate text-xs font-black uppercase tracking-wider text-slate-400">{c.cancha}</p>
                <p className="mt-1 font-display text-2xl font-black text-white">{c.horas} <span className="text-sm font-bold text-slate-400">hs</span></p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-lime-400" style={{ width: `${(c.horas / maxCancha) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
