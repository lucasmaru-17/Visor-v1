"use client";

import dynamic from "next/dynamic";

const VisorApp = dynamic(() => import("@/App"), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-[#070b14] text-slate-300">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-800 bg-[#0b1220] px-5 py-3 text-sm font-semibold">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-lime-400" />
        Cargando VISOR Pádel…
      </div>
    </div>
  ),
});

export default function ClientRoot() {
  return <VisorApp />;
}
