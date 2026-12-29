import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";

export interface ItemPaleta {
  id: string;
  label: string;
  grupo?: string;
  /** Palabras extra para encontrar el módulo aunque no se sepa su nombre exacto. */
  claves?: string;
}

export default function PaletaComandos({
  open,
  onClose,
  onGo,
  items,
}: {
  open: boolean;
  onClose: () => void;
  onGo: (id: string) => void;
  items: ItemPaleta[];
}) {
  const [busqueda, setBusqueda] = useState("");
  const [indice, setIndice] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const resultados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return items;
    const palabras = q.split(/\s+/);
    return items
      .map((item) => {
        const texto = `${item.grupo ?? ""} ${item.label} ${item.claves ?? ""}`.toLowerCase();
        const puntaje = palabras.reduce((acc, p) => (texto.includes(p) ? acc + 1 : acc), 0);
        return { item, puntaje };
      })
      .filter((r) => r.puntaje > 0)
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 24)
      .map((r) => r.item);
  }, [busqueda, items]);

  useEffect(() => {
    if (open) {
      setBusqueda("");
      setIndice(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  useEffect(() => { setIndice(0); }, [busqueda]);

  if (!open) return null;

  const elegir = (id: string) => {
    onClose();
    onGo(id);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 p-4 pt-[10vh] backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Buscar módulo"
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-800 px-4 py-3">
          <Search size={18} className="shrink-0 text-slate-500" />
          <input
            ref={inputRef}
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setIndice((i) => Math.min(i + 1, resultados.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setIndice((i) => Math.max(i - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); if (resultados[indice]) elegir(resultados[indice].id); }
              else if (e.key === "Escape") { e.preventDefault(); onClose(); }
            }}
            placeholder="Ir a… (caja, cuotas, escalera, profesores, cartelera)"
            className="w-full bg-transparent text-sm text-white placeholder:text-slate-500 outline-none"
          />
          <kbd className="hidden shrink-0 rounded-md bg-slate-800 px-2 py-1 font-mono2 text-[10px] font-bold text-slate-400 sm:block">ESC</kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {resultados.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-500">Ningún módulo coincide con «{busqueda}».</p>
          ) : (
            resultados.map((r, i) => (
              <button
                key={r.id}
                onMouseEnter={() => setIndice(i)}
                onClick={() => elegir(r.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${i === indice ? "bg-lime-400 text-slate-950" : "text-slate-200 hover:bg-slate-800"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{r.label}</span>
                  {r.grupo && r.grupo !== r.label && (
                    <span className={`block truncate text-[11px] font-semibold ${i === indice ? "text-slate-800" : "text-slate-500"}`}>{r.grupo}</span>
                  )}
                </span>
                {i === indice && <CornerDownLeft size={14} className="shrink-0" />}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
