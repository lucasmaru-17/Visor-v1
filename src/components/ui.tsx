import { colorPara, iniciales } from "../lib/logic";
import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export function Avatar({ nombre, size = 40, foto }: { nombre: string; size?: number; foto?: string | null; showPhoto?: boolean }) {
  const c = colorPara(nombre);
  if (foto) {
    return <img src={foto} alt={`Foto de ${nombre}`} className="shrink-0 rounded-full border border-white/20 object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <div aria-label={nombre} className="flex shrink-0 items-center justify-center rounded-full font-display" style={{ width: size, height: size, background: c, color: "#0b1220", fontSize: size * 0.36, fontWeight: 800 }}>
      {iniciales(nombre)}
    </div>
  );
}

export function Badge({ children, color = "#1e293b", text = "#e2e8f0" }: { children: ReactNode; color?: string; text?: string }) {
  return <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide" style={{ background: color, color: text }}>{children}</span>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-slate-800 bg-slate-900/70 ${className}`}>{children}</div>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-slate-700 bg-slate-900 sm:rounded-3xl ${wide ? "max-w-3xl" : "max-w-lg"}`} onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-800 bg-slate-900 px-6 py-4">
          <h3 className="font-display text-lg font-800 text-white" style={{ fontWeight: 800 }}>{title}</h3>
          <button aria-label="Cerrar" onClick={onClose} className="rounded-full bg-slate-800 p-2 text-slate-300 hover:bg-slate-700"><X size={18} /></button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>
  );
}

export const inputCls = "w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-lime-400 focus:ring-2 focus:ring-lime-400/20";
export const labelCls = "mb-1.5 block text-xs font-bold uppercase tracking-wider text-slate-400";

export function Empty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 px-6 py-14 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-lime-400">{icon}</div>
      <p className="font-display text-lg font-bold text-white">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-slate-400">{desc}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function StatCard({ label, value, sub, accent = "#a3e635" }: { label: string; value: string | number; sub?: string; accent?: string }) {
  return (
    <Card className="p-5">
      <div className="h-1 w-10 rounded-full" style={{ background: accent }} />
      <p className="mt-3 font-display text-3xl font-black text-white">{value}</p>
      <p className="mt-1 text-xs font-bold uppercase tracking-wider text-slate-400">{label}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </Card>
  );
}
