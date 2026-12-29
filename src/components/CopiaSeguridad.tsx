import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle, CheckCircle2, ClipboardCopy, DatabaseBackup, Download, HardDrive,
  RotateCcw, Upload, Wifi, WifiOff,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import { normalizarDatos } from "../lib/players";
import { Card, inputCls } from "./ui";
import type { ModoBackend } from "../lib/api";
import { VISOR_STORAGE_KEY } from "../lib/visor";

const GRUPOS: { titulo: string; campos: string[] }[] = [
  { titulo: "Club e identidad", campos: ["club", "clubes", "jugadores_catalogo", "estadisticas"] },
  { titulo: "Torneos y competencia", campos: ["torneos", "inscripciones", "americanos", "circuito", "escalera", "cierres_torneo", "ajustes_ranking"] },
  { titulo: "Reservas y clases", campos: ["canchas", "reservas", "turnos_fijos", "clases", "clase_alumnos", "clase_pagos", "profesores"] },
  { titulo: "Caja, stock y cuotas", campos: ["caja", "cierres_caja", "stock", "stock_movimientos", "cuotas", "cuotas_config", "pedidos", "pedidos_config"] },
  { titulo: "Comunidad", campos: ["desafios", "grupos", "productos", "movimientos_grupos", "carnet_plantillas"] },
  { titulo: "Visor TV", campos: ["visor_config", "canjes_config"] },
];

const ETIQUETAS: Record<string, string> = {
  club: "Configuración del club",
  clubes: "Clubes",
  jugadores_catalogo: "Jugadores (padrón)",
  estadisticas: "Estadísticas acumuladas",
  torneos: "Torneos",
  inscripciones: "Inscripciones",
  americanos: "Americanos",
  circuito: "Circuito anual",
  escalera: "Escalera",
  cierres_torneo: "Cierres de torneo",
  ajustes_ranking: "Ajustes de ranking",
  canchas: "Canchas del club",
  pedidos: "Pedidos de cancha",
  pedidos_config: "Configuración de pedidos",
  reservas: "Reservas",
  turnos_fijos: "Turnos fijos",
  clases: "Clases",
  clase_alumnos: "Alumnos de clases",
  clase_pagos: "Pagos de clases",
  profesores: "Profesores",
  caja: "Movimientos de caja",
  cierres_caja: "Cierres diarios",
  stock: "Stock",
  stock_movimientos: "Movimientos de stock",
  cuotas: "Cuotas de socios",
  cuotas_config: "Configuración de cuotas",
  desafios: "Desafíos",
  grupos: "Grupos de pádel",
  productos: "Productos",
  movimientos_grupos: "Movimientos de grupos",
  carnet_plantillas: "Plantillas de carnet",
  visor_config: "Configuración del Visor TV",
  canjes_config: "Configuración de canjes",
};

function nombreArchivo() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `visor-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
}

export default function CopiaSeguridad({
  data,
  setData,
  backend,
}: {
  data: AppData;
  setData: (fn: (d: AppData) => AppData) => void;
  backend: ModoBackend;
}) {
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [copiado, setCopiado] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const registros = useMemo(
    () => GRUPOS.map((g) => ({
      titulo: g.titulo,
      items: g.campos.map((c) => {
        const valor = (data as unknown as Record<string, unknown>)[c];
        const cantidad = Array.isArray(valor) ? valor.length : valor ? 1 : 0;
        return { campo: c, etiqueta: ETIQUETAS[c] || c, cantidad };
      }),
    })),
    [data]
  );

  const total = registros.reduce((acc, g) => acc + g.items.reduce((a, i) => a + i.cantidad, 0), 0);
  const peso = useMemo(() => {
    try {
      const texto = JSON.stringify(data);
      const kb = new TextEncoder().encode(texto).length / 1024;
      return kb > 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb.toFixed(1)} KB`;
    } catch {
      return "—";
    }
  }, [data]);

  const bajar = () => {
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreArchivo();
      a.click();
      URL.revokeObjectURL(url);
      setMensaje({ tipo: "ok", texto: "Copia descargada. Guardala en tu carpeta de respaldos." });
    } catch {
      setMensaje({ tipo: "error", texto: "No se pudo generar el archivo de respaldo." });
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(data));
      setCopiado(true);
      setMensaje({ tipo: "ok", texto: "Estado completo copiado al portapapeles." });
      window.setTimeout(() => setCopiado(false), 2500);
    } catch {
      setMensaje({ tipo: "error", texto: "El navegador bloqueó el portapapeles. Usá la descarga." });
    }
  };

  const restaurar = async (archivo: File) => {
    try {
      const texto = await archivo.text();
      const parseado = JSON.parse(texto);
      if (!parseado || typeof parseado !== "object" || !Array.isArray(parseado.torneos)) {
        throw new Error("formato");
      }
      const restaurado = normalizarDatos(parseado);
      setData(() => restaurado);
      setMensaje({ tipo: "ok", texto: `Copia restaurada (${restaurado.torneos.length} torneos, ${restaurado.jugadores_catalogo.length} jugadores).` });
    } catch {
      setMensaje({ tipo: "error", texto: "El archivo no es una copia válida del Visor." });
    }
  };

  const reiniciar = () => {
    if (!confirm("Se borran TODOS los datos guardados en este navegador (torneos, reservas, caja, cuotas, stock…) y vuelve a cargarse la base demo. ¿Seguro?")) return;
    try {
      localStorage.removeItem(VISOR_STORAGE_KEY);
    } catch {}
    location.reload();
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-display text-2xl font-black text-white">
              <DatabaseBackup size={25} className="text-lime-400" /> Copia de seguridad
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">
              Todo el estado del club (torneos, reservas, clases, caja, stock, cuotas, desafíos y Visor TV) en un solo archivo JSON.
              Bajalo antes de actualizar el sistema o para llevarlo a otra computadora.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={bajar} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300">
              <Download size={15} /> Descargar respaldo
            </button>
            <button onClick={() => inputRef.current?.click()} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700">
              <Upload size={15} /> Restaurar respaldo
            </button>
            <button onClick={() => void copiar()} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700">
              <ClipboardCopy size={15} /> {copiado ? "¡Copiado!" : "Copiar JSON"}
            </button>
            <input
              ref={inputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void restaurar(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>

        {mensaje && (
          <div className={`mt-4 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${mensaje.tipo === "ok" ? "border-lime-500/40 bg-lime-400/10 text-lime-200" : "border-red-500/40 bg-red-500/10 text-red-200"}`}>
            <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {mensaje.texto}
          </div>
        )}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Registros guardados</p>
            <p className="mt-1 font-display text-2xl font-black text-white">{total}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Tamaño de la base</p>
            <p className="mt-1 font-display text-2xl font-black text-white">{peso}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Destino de los datos</p>
            <p className="mt-1 flex items-center gap-2 font-display text-sm font-black text-white">
              {backend === "python" ? <Wifi size={16} className="text-lime-400" /> : <WifiOff size={16} className="text-amber-400" />}
              {backend === "python" ? "Backend Python (:3000) + este navegador" : "Solo este navegador (localStorage)"}
            </p>
          </div>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2">
        {registros.map((g) => (
          <Card key={g.titulo} className="p-5">
            <p className="flex items-center gap-2 font-mono2 text-xs font-bold uppercase tracking-widest text-lime-400">
              <HardDrive size={14} /> {g.titulo}
            </p>
            <ul className="mt-3 space-y-1.5">
              {g.items.map((i) => (
                <li key={i.campo} className="flex items-center justify-between gap-3 text-sm">
                  <span className={i.cantidad ? "text-slate-200" : "text-slate-500"}>{i.etiqueta}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-black ${i.cantidad ? "bg-lime-400/15 text-lime-300" : "bg-slate-800 text-slate-500"}`}>
                    {i.cantidad}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card className="border-red-900/60 p-5">
        <h3 className="flex items-center gap-2 font-display text-lg font-black text-white">
          <AlertTriangle size={18} className="text-red-400" /> Zona de riesgo
        </h3>
        <p className="mt-1 max-w-2xl text-sm text-slate-400">
          Borrar la base local no se puede deshacer. Si no tenés respaldo, descargalo primero.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={reiniciar} className="inline-flex items-center gap-2 rounded-full bg-red-500/90 px-4 py-2.5 text-xs font-black text-white hover:bg-red-500">
            <RotateCcw size={15} /> Borrar todo y volver a la base demo
          </button>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Para restaurar un respaldo en el backend Python, subí el mismo JSON a <span className="font-mono2 text-slate-300">python/data/data.json</span>.
        </p>
      </Card>

      <Card className="p-5">
        <h3 className="font-display font-bold text-white">Restaurar desde el portapapeles</h3>
        <p className="mt-1 text-sm text-slate-400">
          Si copiaste un JSON con «Copiar JSON», pegalo acá para restituirlo.
        </p>
        <textarea
          id="pegar-respaldo"
          className={`${inputCls} mt-3 min-h-32 font-mono2 text-xs`}
          placeholder='{"torneos": [...], "club": {...}}'
        />
        <button
          onClick={() => {
            const texto = (document.getElementById("pegar-respaldo") as HTMLTextAreaElement | null)?.value ?? "";
            if (!texto.trim()) return setMensaje({ tipo: "error", texto: "Pegá primero el contenido del respaldo." });
            try {
              const parseado = JSON.parse(texto);
              if (!parseado || !Array.isArray(parseado.torneos)) throw new Error("formato");
              setData(() => normalizarDatos(parseado));
              setMensaje({ tipo: "ok", texto: "Respaldo pegado y restaurado." });
            } catch {
              setMensaje({ tipo: "error", texto: "El texto pegado no es un JSON válido del Visor." });
            }
          }}
          className="mt-3 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
        >
          Restaurar lo pegado
        </button>
      </Card>
    </div>
  );
}


