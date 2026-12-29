import { useMemo, useState } from "react";
import { MapPin, Plus, Store, X } from "lucide-react";
import type { AppData } from "../lib/logic";
import type { SetData } from "../lib/club";
import type { ItemPedido, StockItem } from "../lib/tipos";
import { agregarCancha, nombresCanchas } from "../lib/canchas";
import { agregarLugar, pedidosConfig, quitarLugar } from "../lib/pedidos";
import { inputCls } from "./ui";

/* ------------------------------------------------------------------ */
/* Carrito                                                              */
/* ------------------------------------------------------------------ */
export function useCarrito() {
  const [items, setItems] = useState<ItemPedido[]>([]);
  const sumar = (item: ItemPedido) => setItems((prev) => {
    const ya = prev.find((i) => i.itemId === item.itemId);
    return ya ? prev.map((i) => (i.itemId === item.itemId ? { ...i, cantidad: i.cantidad + 1 } : i)) : [...prev, { ...item, cantidad: 1 }];
  });
  const restar = (itemId: string) => setItems((prev) => prev.flatMap((i) => (i.itemId !== itemId ? [i] : i.cantidad > 1 ? [{ ...i, cantidad: i.cantidad - 1 }] : [])));
  return { items, sumar, restar, vaciar: () => setItems([]) };
}

/* ------------------------------------------------------------------ */
/* Destino: una cancha, o cualquier otro lugar / cliente                */
/* ------------------------------------------------------------------ */
export interface Destino { esCancha: boolean; nombre: string }

const chip = (activo: boolean) => `rounded-xl px-4 py-2.5 font-display text-sm font-black transition ${activo ? "bg-lime-400 text-slate-950" : "bg-slate-800 text-slate-200 hover:bg-slate-700"}`;

export function SelectorDestino({
  data, setData, valor, onChange, esStaff = false, grande = false,
}: {
  data: AppData; setData?: SetData; valor: Destino; onChange: (d: Destino) => void; esStaff?: boolean; grande?: boolean;
}) {
  const canchas = nombresCanchas(data);
  const lugares = pedidosConfig(data).lugares;
  const [agregando, setAgregando] = useState(false);
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState("");
  const t = grande ? "px-5 py-3 text-base" : "";

  const crearCancha = () => {
    if (!setData) return;
    const r = agregarCancha(setData, data, nueva);
    if (!r.ok) { setError(r.mensaje); return; }
    onChange({ esCancha: true, nombre: nueva.trim() });
    setNueva(""); setAgregando(false); setError("");
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-950 p-1">
        <button onClick={() => onChange({ esCancha: true, nombre: canchas[0] || "" })} className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black ${valor.esCancha ? "bg-lime-400 text-slate-950" : "text-slate-400 hover:text-white"}`}><MapPin size={14} /> En una cancha</button>
        <button onClick={() => onChange({ esCancha: false, nombre: lugares[0] || "Mostrador" })} className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black ${!valor.esCancha ? "bg-lime-400 text-slate-950" : "text-slate-400 hover:text-white"}`}><Store size={14} /> Sin cancha</button>
      </div>

      {valor.esCancha ? (
        <div>
          <div className="flex flex-wrap gap-2">
            {canchas.map((c) => <button key={c} onClick={() => onChange({ esCancha: true, nombre: c })} className={`${chip(valor.nombre === c)} ${t}`}>{c.replace(/^Cancha\s*/i, "") || c}</button>)}
            {esStaff && !agregando && <button onClick={() => setAgregando(true)} className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-slate-600 px-4 py-2.5 text-xs font-black text-lime-400 hover:border-lime-400"><Plus size={14} /> Cancha</button>}
          </div>
          {esStaff && agregando && (
            <div className="mt-3 rounded-xl border border-slate-700 bg-slate-950 p-3">
              <p className="mb-2 text-[11px] text-slate-400">Se suma al listado único del club: aparece también en Reservas, Clases y la Agenda.</p>
              <div className="flex gap-2">
                <input autoFocus className={inputCls} value={nueva} onChange={(e) => { setNueva(e.target.value); setError(""); }} onKeyDown={(e) => e.key === "Enter" && crearCancha()} placeholder={`Cancha ${canchas.length + 1}`} />
                <button onClick={crearCancha} className="shrink-0 rounded-xl bg-lime-400 px-4 text-xs font-black text-slate-950">Agregar</button>
                <button onClick={() => { setAgregando(false); setError(""); }} aria-label="Cancelar" className="shrink-0 rounded-xl bg-slate-800 px-3 text-slate-300"><X size={14} /></button>
              </div>
              {error && <p className="mt-2 text-xs text-rose-300">{error}</p>}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-2">
            {lugares.map((l) => (
              <span key={l} className="inline-flex items-center">
                <button onClick={() => onChange({ esCancha: false, nombre: l })} className={`${chip(valor.nombre === l)} ${t} ${esStaff ? "rounded-r-none" : ""}`}>{l}</button>
                {esStaff && setData && <button aria-label={`Quitar ${l}`} onClick={() => { quitarLugar(setData, l); if (valor.nombre === l) onChange({ esCancha: false, nombre: "" }); }} className="rounded-r-xl bg-slate-900 px-2 py-3 text-slate-500 hover:text-rose-300"><X size={12} /></button>}
              </span>
            ))}
          </div>
          <input className={inputCls} value={valor.nombre} onChange={(e) => onChange({ esCancha: false, nombre: e.target.value })} placeholder="Cliente o lugar (Mesa 4, Quincho, Juan…)" />
          {esStaff && setData && valor.nombre.trim() && !lugares.some((l) => l.toLowerCase() === valor.nombre.trim().toLowerCase()) && (
            <button onClick={() => agregarLugar(setData, valor.nombre)} className="text-xs font-bold text-lime-400 hover:underline">+ Guardar «{valor.nombre.trim()}» como lugar frecuente</button>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Productos del stock, agrupados por categoría                          */
/* ------------------------------------------------------------------ */
export function ListaProductos({
  stock, items, onSumar, onRestar, columnas = 2, grande = false, conBuscador = true,
}: {
  stock: StockItem[]; items: ItemPedido[]; onSumar: (i: ItemPedido) => void; onRestar: (id: string) => void; columnas?: 1 | 2; grande?: boolean; conBuscador?: boolean;
}) {
  const [q, setQ] = useState("");
  const grupos = useMemo(() => {
    const bus = q.trim().toLowerCase();
    const m = new Map<string, StockItem[]>();
    for (const s of stock.filter((x) => x.activo !== false)) {
      if (bus && !`${s.nombre} ${s.categoria || ""}`.toLowerCase().includes(bus)) continue;
      m.set(s.categoria || "Otros", [...(m.get(s.categoria || "Otros") || []), s]);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [stock, q]);
  const enCarrito = new Map(items.map((i) => [i.itemId, i.cantidad]));
  const btn = grande ? "h-10 w-10" : "h-8 w-8";
  const totalFiltrados = grupos.reduce((n, [, l]) => n + l.length, 0);

  if (!stock.filter((x) => x.activo !== false).length) return <p className="rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">Todavía no hay productos cargados. Se agregan en Caja → Stock.</p>;

  return (
    <div className="space-y-5">
      {conBuscador && (
        <div className="relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar producto… (ej: pelotas, agua, grip)"
            aria-label="Buscar producto"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400"
          />
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">⌕</span>
          {q && <button aria-label="Limpiar búsqueda" onClick={() => setQ("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-slate-800 p-1 text-slate-300 hover:bg-slate-700"><X size={13} /></button>}
        </div>
      )}
      {totalFiltrados === 0 && <p className="rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">Ningún producto coincide con «{q.trim()}».</p>}
      {grupos.map(([categoria, lista]) => (
        <section key={categoria}>
          <p className="mb-2 font-mono2 text-[11px] font-bold uppercase tracking-widest text-lime-400">{categoria}</p>
          <div className={`grid gap-2 ${columnas === 2 ? "sm:grid-cols-2" : ""}`}>
            {lista.map((s) => {
              const cant = enCarrito.get(s.id) ?? 0;
              const agotado = s.cantidad <= 0;
              const item: ItemPedido = { itemId: s.id, nombre: s.nombre, precio: s.precio, cantidad: 0 };
              return (
                <div key={s.id} className={`flex items-center gap-3 rounded-2xl border p-3 ${cant ? "border-lime-400/50 bg-lime-400/10" : "border-slate-800 bg-slate-950"}`}>
                  {s.foto ? (
                    <img src={s.foto} alt={s.nombre} className={`${grande ? "h-12 w-12" : "h-10 w-10"} shrink-0 rounded-xl border border-slate-700 object-cover`} />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className={`truncate font-bold text-white ${grande ? "text-base" : "text-sm"}`}>{s.nombre}</p>
                    <p className="text-xs text-slate-500">{agotado ? "Sin stock" : `$${s.precio.toLocaleString("es-AR")}`}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button aria-label={`Quitar ${s.nombre}`} disabled={!cant} onClick={() => onRestar(s.id)} className={`${btn} rounded-xl bg-slate-800 font-black text-slate-200 hover:bg-slate-700 disabled:opacity-30`}>−</button>
                    <span className="w-6 text-center font-display text-base font-black text-white">{cant}</span>
                    <button aria-label={`Agregar ${s.nombre}`} disabled={agotado || cant >= s.cantidad} onClick={() => onSumar(item)} className={`${btn} rounded-xl bg-lime-400 font-black text-slate-950 hover:bg-lime-300 disabled:opacity-30`}>+</button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
