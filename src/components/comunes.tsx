import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import { labelCls } from "./ui";

export interface TabItem { id: string; label: string; icon?: ReactNode; badge?: string | number }

/** Solapas / submenús internos de una sección. */
export function Tabs({ items, value, onChange }: { items: TabItem[]; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-slate-900/70 p-2">
      {items.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition ${value === t.id ? "bg-lime-400 text-slate-950" : "text-slate-300 hover:bg-slate-800"}`}
        >
          {t.icon} {t.label}
          {t.badge !== undefined && <span className={`rounded-full px-2 py-0.5 text-[10px] font-black ${value === t.id ? "bg-slate-950/20 text-slate-950" : "bg-slate-800 text-slate-300"}`}>{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ icono, titulo, descripcion, children }: { icono?: ReactNode; titulo: string; descripcion?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white">{icono}{titulo}</h2>
        {descripcion && <p className="mt-1 max-w-3xl text-sm text-slate-400">{descripcion}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Campo({ label, children, className = "", htmlFor }: { label: string; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={className}>
      <label className={labelCls} htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  );
}

export function Aviso({ tipo = "info", children }: { tipo?: "ok" | "error" | "info"; children: ReactNode }) {
  const estilos = tipo === "error"
    ? "border-rose-400/30 bg-rose-400/10 text-rose-300"
    : tipo === "ok" ? "border-lime-400/30 bg-lime-400/10 text-lime-300" : "border-sky-400/30 bg-sky-400/10 text-sky-200";
  const Icono = tipo === "error" ? AlertCircle : tipo === "ok" ? CheckCircle2 : Info;
  return <p role={tipo === "error" ? "alert" : "status"} className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${estilos}`}><Icono size={16} className="mt-0.5 shrink-0" /><span>{children}</span></p>;
}

export function Pill({ children, tono = "slate" }: { children: ReactNode; tono?: "slate" | "lime" | "amber" | "rose" | "sky" | "violet" }) {
  const mapa: Record<string, string> = {
    slate: "bg-slate-800 text-slate-300",
    lime: "bg-lime-400/20 text-lime-300",
    amber: "bg-amber-400/20 text-amber-300",
    rose: "bg-rose-500/20 text-rose-300",
    sky: "bg-sky-400/20 text-sky-300",
    violet: "bg-violet-400/20 text-violet-300",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${mapa[tono]}`}>{children}</span>;
}

/** Campo de texto con etiqueta para formularios rápidos. */
export function Datalist({ id, opciones }: { id: string; opciones: string[] }) {
  return <datalist id={id}>{opciones.map((o) => <option key={o} value={o} />)}</datalist>;
}

export const btnPrimario = "inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-40";
export const btnSecundario = "inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700 disabled:opacity-40";
export const btnPeligro = "inline-flex items-center justify-center gap-2 rounded-full bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25 disabled:opacity-40";
