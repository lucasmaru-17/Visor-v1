import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dices, Eye, EyeOff, History, ListPlus, Pencil, Play, Plus, Trash2, Trophy, Users, Hash, X,
} from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import type { AnimacionSorteo, Sorteo } from "../lib/tipos";
import { ANIMACIONES_SORTEO, elegirGanador, mezclar, normalizarSorteo, rangoNumeros, sorteosDe } from "../lib/sorteo";
import { nombreCompleto, nombreMostrar } from "../lib/players";
import { Avatar, Card, Empty, Modal, inputCls, labelCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, btnPrimario, btnSecundario, btnPeligro } from "./comunes";
import type { SetData } from "../lib/club";

type Props = { data: AppData; setData: SetData };

export default function SorteoView({ data, setData }: Props) {
  const sorteos = sorteosDe(data).map(normalizarSorteo);
  const [activoId, setActivoId] = useState<string | null>(sorteos[0]?.id || null);
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const activo = sorteos.find((s) => s.id === activoId) || null;

  useEffect(() => {
    if (!activoId && sorteos.length) setActivoId(sorteos[0].id);
    if (activoId && !sorteos.some((s) => s.id === activoId)) setActivoId(sorteos[0]?.id || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sorteos.length]);

  const guardar = (s: Sorteo) => {
    const limpio = normalizarSorteo(s);
    setData((d) => ({
      ...d,
      sorteos: sorteosDe(d).some((x) => x.id === limpio.id)
        ? sorteosDe(d).map((x) => (x.id === limpio.id ? limpio : x))
        : [...sorteosDe(d), limpio],
    }));
    setActivoId(limpio.id);
    setEditando(false);
  };

  const borrar = (id: string, nombre: string) => {
    if (!confirm(`¿Borrar el sorteo «${nombre}» con su historial?`)) return;
    setData((d) => ({ ...d, sorteos: sorteosDe(d).filter((x) => x.id !== id), sorteo_en_vivo: d.sorteo_en_vivo?.sorteoId === id ? null : d.sorteo_en_vivo }));
    if (activoId === id) setActivoId(null);
  };

  // La TV muestra un solo sorteo a la vez: al poner uno se saca el que estuviera.
  const alternarTV = (s: Sorteo) => {
    const poner = !s.mostrarTV;
    setData((d) => ({ ...d, sorteo_en_vivo: null, sorteos: sorteosDe(d).map((x) => ({ ...x, mostrarTV: poner && x.id === s.id })) }));
    setAviso(poner
      ? `«${s.nombre}» ya está en el Visor TV y queda fijo ahí. Tocá ¡SORTEAR! y la animación se ve en la pantalla.`
      : "El Visor TV volvió a sus diapositivas de siempre.");
    window.setTimeout(() => setAviso(null), 5000);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Dices size={25} className="text-lime-400" />}
        titulo="Sorteo"
        descripcion="Sorteá premios, turnos o lo que quieras: cargá nombres a mano, traé jugadores del padrón o generá números (ej: 0 al 100). Elegí una de las 4 animaciones y mostralo en el Visor TV."
      >
        <button onClick={() => { setActivoId(null); setEditando(true); }} className={btnPrimario}><Plus size={15} /> Nuevo sorteo</button>
      </PageHeader>
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}

      {editando && (
        <EditorSorteo
          inicial={activo}
          onGuardar={guardar}
          onCancelar={() => setEditando(false)}
        />
      )}

      {sorteos.length === 0 && !editando ? (
        <Card className="p-8">
          <Empty icon={<Dices size={28} />} title="Todavía no hay sorteos" desc="Creá el primero: ponele nombre (ej: Rifa Día del club), cargá participantes y sorteá en vivo con animación." action={<button onClick={() => setEditando(true)} className={btnPrimario}><Plus size={14} /> Crear sorteo</button>} />
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
          <Card className="h-fit p-4">
            <p className="px-1 text-[10px] font-black uppercase tracking-widest text-slate-500">Mis sorteos</p>
            <div className="mt-2 space-y-2">
              {sorteos.map((s) => (
                <button
                  key={s.id}
                  onClick={() => { setActivoId(s.id); setEditando(false); }}
                  className={`w-full rounded-2xl border p-3 text-left transition ${s.id === activoId ? "border-lime-400 bg-lime-400/10" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}
                >
                  <p className="flex items-center gap-2 truncate font-display font-black text-white">
                    <Dices size={15} className="shrink-0 text-lime-400" /> <span className="truncate">{s.nombre}</span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span>{s.participantes.length} participantes</span>
                    {s.ganadores.length > 0 && <span className="inline-flex items-center gap-1 text-amber-300"><Trophy size={11} /> {s.ganadores[s.ganadores.length - 1].nombre}</span>}
                    {s.mostrarTV && <span className="inline-flex items-center gap-1 text-sky-300"><Eye size={11} /> TV</span>}
                  </p>
                </button>
              ))}
            </div>
          </Card>
          {activo && (
            <PanelSorteo
              key={activo.id}
              data={data}
              setData={setData}
              sorteo={activo}
              onEditar={() => setEditando(true)}
              onBorrar={() => borrar(activo.id, activo.nombre)}
              onAlternarTV={() => alternarTV(activo)}
            />
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Crear / renombrar sorteo                                             */
/* ------------------------------------------------------------------ */
function EditorSorteo({ inicial, onGuardar, onCancelar }: {
  inicial: Sorteo | null; onGuardar: (s: Sorteo) => void; onCancelar: () => void;
}) {
  const [nombre, setNombre] = useState(inicial?.nombre || "");
  return (
    <Card className="p-5">
      <h3 className="font-display font-bold text-white">{inicial ? "Renombrar sorteo" : "Nuevo sorteo"}</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Rifa Día del club" className={`${inputCls} min-w-0 flex-1`} />
        <button
          onClick={() => {
            if (!nombre.trim()) return;
            onGuardar(normalizarSorteo(inicial ? { ...inicial, nombre: nombre.trim() } : { id: uid("sorteo"), nombre: nombre.trim(), participantes: [], ganadores: [], mostrarTV: false, animacion: "ruleta", creado: new Date().toISOString() }));
          }}
          className={btnPrimario}
        >
          {inicial ? "Guardar nombre" : "Crear sorteo"}
        </button>
        <button onClick={onCancelar} className={btnSecundario}>Cancelar</button>
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Panel del sorteo: participantes, animación y sortear                 */
/* ------------------------------------------------------------------ */
function PanelSorteo({ data, setData, sorteo, onEditar, onBorrar, onAlternarTV }: {
  data: AppData; setData: SetData; sorteo: Sorteo;
  onEditar: () => void; onBorrar: () => void; onAlternarTV: () => void;
}) {
  const [animacion, setAnimacion] = useState<AnimacionSorteo>(sorteo.animacion);
  const [show, setShow] = useState<{ ganador: string } | null>(null);

  const actualizar = (patch: Partial<Sorteo>) => {
    setData((d) => ({ ...d, sorteos: sorteosDe(d).map((x) => (x.id === sorteo.id ? normalizarSorteo({ ...x, ...patch }) : x)) }));
  };

  const elegirAnim = (a: AnimacionSorteo) => {
    setAnimacion(a);
    actualizar({ animacion: a });
  };

  // Publica el sorteo en vivo para que el Visor TV replique la animación.
  const emitirEnVivo = (ganador: string) => {
    if (!sorteo.mostrarTV) return;
    setData((d) => ({
      ...d,
      sorteo_en_vivo: {
        sorteoId: sorteo.id, nombre: sorteo.nombre, animacion,
        participantes: sorteo.participantes, ganador, iniciado: Date.now(),
      },
    }));
  };
  const limpiarEnVivo = () => setData((d) => (d.sorteo_en_vivo ? { ...d, sorteo_en_vivo: null } : d));

  const sortear = () => {
    if (sorteo.participantes.length < 2) return;
    const ultimo = sorteo.ganadores[sorteo.ganadores.length - 1]?.nombre;
    const ganador = elegirGanador(sorteo.participantes, ultimo);
    setShow({ ganador });
    emitirEnVivo(ganador);
  };

  const cerrarShow = (guardarGanador: boolean) => {
    if (show && guardarGanador) {
      actualizar({ ganadores: [...sorteo.ganadores, { nombre: show.ganador, fecha: new Date().toISOString() }] });
    }
    setShow(null);
    limpiarEnVivo();
  };

  const limpiarHistorial = () => {
    if (!confirm("¿Borrar el historial de ganadores?")) return;
    actualizar({ ganadores: [] });
  };

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-display text-xl font-black text-white">{sorteo.nombre}</h3>
            <p className="text-xs text-slate-400">{sorteo.participantes.length} participantes · {sorteo.ganadores.length} sorteos hechos</p>
          </div>
          <button onClick={onEditar} className={btnSecundario}><Pencil size={13} /> Renombrar</button>
          <button onClick={onAlternarTV} className={sorteo.mostrarTV ? "inline-flex items-center gap-1.5 rounded-full bg-sky-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-sky-300" : btnSecundario}>
            {sorteo.mostrarTV ? <EyeOff size={13} /> : <Eye size={13} />} {sorteo.mostrarTV ? "Quitar de la TV" : "Mostrar en TV"}
          </button>
          <button onClick={onBorrar} className={btnPeligro}><Trash2 size={13} /> Borrar</button>
        </div>

        <p className="mb-2 mt-5 text-[11px] font-black uppercase tracking-widest text-slate-500">Animación del sorteo</p>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ANIMACIONES_SORTEO.map((a) => (
            <button
              key={a.id}
              onClick={() => elegirAnim(a.id)}
              className={`rounded-2xl border p-3 text-left transition ${animacion === a.id ? "border-lime-400 bg-lime-400/10" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}
            >
              <p className={`text-sm font-black ${animacion === a.id ? "text-lime-300" : "text-white"}`}>
                {a.id === "ruleta" ? "🎡" : a.id === "tragamonedas" ? "🎰" : a.id === "bombo" ? "🔮" : "🎉"} {a.label}
              </p>
              <p className="mt-1 text-[11px] leading-snug text-slate-500">{a.desc}</p>
            </button>
          ))}
        </div>

        <button
          onClick={sortear}
          disabled={sorteo.participantes.length < 2}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-lime-400 py-4 font-display text-xl font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40"
        >
          <Dices size={22} /> ¡SORTEAR!
        </button>
        <p className={`mt-2 text-center text-xs ${sorteo.mostrarTV ? "font-bold text-sky-300" : "text-slate-500"}`}>
          {sorteo.mostrarTV ? "📺 Este sorteo está en el Visor TV: la animación se va a ver en la pantalla." : "Se sortea solo en esta pantalla. Para verlo en la tele, tocá «Mostrar en TV» antes de sortear."}
        </p>
        {sorteo.participantes.length < 2 && <p className="mt-2 text-center text-xs text-amber-300">Cargá al menos 2 participantes abajo para poder sortear.</p>}
      </Card>

      <Participantes data={data} sorteo={sorteo} onCambiar={(p) => actualizar({ participantes: p })} />

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><History size={16} className="text-lime-400" /> Historial de ganadores</h3>
          {sorteo.ganadores.length > 0 && <button onClick={limpiarHistorial} className="text-xs font-bold text-rose-300 hover:underline">Borrar historial</button>}
        </div>
        {sorteo.ganadores.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">Todavía no se sorteó nada.</p>
        ) : (
          <ul className="mt-3 space-y-1.5">
            {[...sorteo.ganadores].reverse().map((g, i) => (
              <li key={`${g.fecha}-${i}`} className="flex items-center gap-3 rounded-xl bg-slate-950/70 px-3 py-2 text-sm">
                <Trophy size={14} className={i === 0 ? "text-amber-300" : "text-slate-500"} />
                <span className="min-w-0 flex-1 truncate font-bold text-white">{g.nombre}</span>
                <span className="shrink-0 text-[11px] text-slate-500">{new Date(g.fecha).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal open={!!show} onClose={() => cerrarShow(false)} title={sorteo.nombre} wide>
        {show && (
          <ShowSorteo
            participantes={sorteo.participantes}
            ganador={show.ganador}
            animacion={animacion}
            onRepetir={() => {
              const ultimo = sorteo.ganadores[sorteo.ganadores.length - 1]?.nombre;
              const g = elegirGanador(sorteo.participantes, show.ganador || ultimo);
              setShow({ ganador: g });
              emitirEnVivo(g);
            }}
            onGuardar={() => cerrarShow(true)}
            onCerrar={() => cerrarShow(false)}
          />
        )}
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Participantes: manual, padrón o rango de números                     */
/* ------------------------------------------------------------------ */
function Participantes({ data, sorteo, onCambiar }: { data: AppData; sorteo: Sorteo; onCambiar: (p: string[]) => void }) {
  const [modo, setModo] = useState<"manual" | "padron" | "numeros">("manual");
  const [texto, setTexto] = useState("");
  const [bus, setBus] = useState("");
  const [desde, setDesde] = useState("0");
  const [hasta, setHasta] = useState("100");

  const padrón = useMemo(() => {
    const b = bus.trim().toLowerCase();
    return data.jugadores_catalogo.filter((j) => !b || `${nombreCompleto(j)} ${j.apodo || ""}`.toLowerCase().includes(b));
  }, [data.jugadores_catalogo, bus]);

  const agregarManual = () => {
    const nuevos = texto.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
    if (!nuevos.length) return;
    onCambiar([...sorteo.participantes, ...nuevos]);
    setTexto("");
  };

  const agregarJugador = (id: string) => {
    const j = data.jugadores_catalogo.find((x) => x.id === id);
    if (!j) return;
    onCambiar([...sorteo.participantes, nombreMostrar(j)]);
  };

  const agregarPadronCompleto = () => {
    onCambiar([...sorteo.participantes, ...data.jugadores_catalogo.map(nombreMostrar)]);
  };

  const generarRango = (reemplazar: boolean) => {
    const nums = rangoNumeros(Number(desde), Number(hasta));
    if (!nums.length) return;
    onCambiar(reemplazar ? nums : [...sorteo.participantes, ...nums]);
  };

  const quitar = (nombre: string) => onCambiar(sorteo.participantes.filter((p) => p !== nombre));
  const mezclarLista = () => onCambiar(mezclar(sorteo.participantes));
  const vaciar = () => { if (confirm("¿Vaciar la lista de participantes?")) onCambiar([]); };

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display font-bold text-white">Participantes ({sorteo.participantes.length})</h3>
        <div className="flex gap-1.5 rounded-xl bg-slate-950 p-1">
          {([["manual", "A mano", ListPlus], ["padron", "Padrón", Users], ["numeros", "Números", Hash]] as const).map(([id, label, Icon]) => (
            <button key={id} onClick={() => setModo(id)} className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-black ${modo === id ? "bg-lime-400 text-slate-950" : "text-slate-400 hover:text-white"}`}>
              <Icon size={13} /> {label}
            </button>
          ))}
        </div>
      </div>

      {modo === "manual" && (
        <div className="mt-3">
          <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder={"Un participante por línea (o separados por coma):\nJuan Pérez\nMaría Gómez\n…"} className={`${inputCls} min-h-24`} />
          <button onClick={agregarManual} disabled={!texto.trim()} className={`${btnPrimario} mt-2`}><ListPlus size={14} /> Agregar a la lista</button>
        </div>
      )}

      {modo === "padron" && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-2">
            <input value={bus} onChange={(e) => setBus(e.target.value)} placeholder="Buscar en el padrón…" className={`${inputCls} min-w-0 flex-1`} />
            <button onClick={agregarPadronCompleto} className={btnSecundario}><Users size={13} /> Agregar padrón completo</button>
          </div>
          <div className="mt-2 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto rounded-xl bg-slate-950/60 p-2">
            {padrón.slice(0, 80).map((j) => (
              <button key={j.id} onClick={() => agregarJugador(j.id)} className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 py-1.5 pl-1 pr-3 text-xs font-bold text-white hover:bg-slate-700">
                <Avatar nombre={nombreMostrar(j)} foto={j.foto} size={20} /> {nombreMostrar(j)} <Plus size={12} className="text-lime-400" />
              </button>
            ))}
            {padrón.length === 0 && <p className="p-2 text-xs text-slate-500">Nadie coincide.</p>}
          </div>
        </div>
      )}

      {modo === "numeros" && (
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Campo label="Desde"><input type="number" value={desde} onChange={(e) => setDesde(e.target.value)} className={`${inputCls} w-28`} /></Campo>
          <Campo label="Hasta"><input type="number" value={hasta} onChange={(e) => setHasta(e.target.value)} className={`${inputCls} w-28`} /></Campo>
          <button onClick={() => generarRango(false)} className={btnSecundario}><Hash size={13} /> Agregar {rangoNumeros(Number(desde), Number(hasta)).length} números</button>
          <button onClick={() => generarRango(true)} className={btnSecundario}>Reemplazar por ese rango</button>
          <p className="w-full text-[11px] text-slate-500">Ideal para rifas: por ejemplo desde 0 hasta 100 genera 101 bolillas.</p>
        </div>
      )}

      {sorteo.participantes.length > 0 && (
        <>
          <div className="mt-4 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-slate-800 bg-slate-950/60 p-3">
            {sorteo.participantes.map((p) => (
              <span key={p} className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 py-1.5 pl-3 pr-1.5 text-xs font-bold text-white">
                {p}
                <button aria-label={`Quitar ${p}`} onClick={() => quitar(p)} className="rounded-full bg-slate-900 p-1 text-slate-400 hover:text-rose-300"><X size={11} /></button>
              </span>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={mezclarLista} className={btnSecundario}>Mezclar orden</button>
            <button onClick={vaciar} className={btnPeligro}><Trash2 size={13} /> Vaciar lista</button>
          </div>
        </>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Show del sorteo: las 4 animaciones                                   */
/* ------------------------------------------------------------------ */
const CARACTERES = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789#@*&!?";

export function ShowSorteo({ participantes, ganador, animacion, onRepetir, onGuardar, onCerrar, soloVista = false }: {
  participantes: string[]; ganador: string; animacion: AnimacionSorteo;
  onRepetir?: () => void; onGuardar?: () => void; onCerrar?: () => void; soloVista?: boolean;
}) {
  const [listo, setListo] = useState(false);
  const [texto, setTexto] = useState("");
  const [restantes, setRestantes] = useState<string[]>([]);
  const [cuenta, setCuenta] = useState(3);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
    setListo(false);
    const despues = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)); };

    if (animacion === "ruleta") {
      // Gira rápido y frena de a poco hasta el ganador (~4,5 s)
      let i = 0;
      const pasos = 34;
      const girar = () => {
        if (i < pasos) {
          setTexto(participantes[Math.floor(Math.random() * participantes.length)]);
          i++;
          despues(60 + (i / pasos) * 260, girar);
        } else {
          setTexto(ganador);
          setListo(true);
        }
      };
      girar();
    } else if (animacion === "tragamonedas") {
      // Letras mezcladas que se van fijando de izquierda a derecha
      let fijas = 0;
      const total = ganador.length;
      const tick = () => {
        if (fijas <= total) {
          const mezclado = ganador.slice(0, fijas) + ganador.slice(fijas).split("").map((c) => (c === " " ? " " : CARACTERES[Math.floor(Math.random() * CARACTERES.length)])).join("");
          setTexto(mezclado);
          fijas++;
          despues(140, tick);
        } else {
          setTexto(ganador);
          setListo(true);
        }
      };
      tick();
    } else if (animacion === "bombo") {
      // Bolillas que se eliminan de a una hasta quedar el ganador
      const otras = mezclar(participantes.filter((p) => p !== ganador)).slice(0, 11);
      const bolillas = mezclar([ganador, ...otras]);
      setRestantes(bolillas);
      let quedan = [...bolillas];
      const sacar = () => {
        const victimas = quedan.filter((b) => b !== ganador);
        if (!victimas.length) {
          setTexto(ganador);
          setListo(true);
          return;
        }
        const sale = victimas[Math.floor(Math.random() * victimas.length)];
        quedan = quedan.filter((b) => b !== sale);
        setRestantes([...quedan]);
        despues(quedan.length > 4 ? 550 : 850, sacar);
      };
      despues(800, sacar);
    } else {
      // Confeti: cuenta regresiva 3-2-1 y aparece el ganador
      setCuenta(3);
      despues(900, () => setCuenta(2));
      despues(1800, () => setCuenta(1));
      despues(2700, () => { setTexto(ganador); setListo(true); });
    }
    return () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ganador, animacion]);

  const confeti = useMemo(() => {
    if (!listo || animacion !== "confeti") return [];
    const colores = ["#a3e635", "#fbbf24", "#38bdf8", "#fb7185", "#e879f9", "#ffffff"];
    return Array.from({ length: 60 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      color: colores[i % colores.length],
      size: 6 + Math.random() * 8,
    }));
  }, [listo, animacion]);

  return (
    <div className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-center sm:p-10">
      {confeti.length > 0 && (
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {confeti.map((c) => (
            <span key={c.id} className="sorteo-confeti" style={{ left: `${c.left}%`, width: c.size, height: c.size * 0.6, background: c.color, animationDelay: `${c.delay}s` }} />
          ))}
        </div>
      )}

      {animacion === "bombo" && !listo && (
        <div className="mb-6 flex min-h-28 flex-wrap items-center justify-center gap-3">
          {restantes.map((b) => (
            <span key={b} className={`sorteo-bola flex items-center justify-center rounded-full bg-gradient-to-b from-amber-200 to-amber-500 text-center font-display font-black leading-tight text-slate-950 shadow-lg ${soloVista ? "h-32 w-32 p-3 text-xl" : "h-16 w-16 p-1 text-[10px]"}`}>
              <span className="line-clamp-2 max-w-full break-words">{b}</span>
            </span>
          ))}
        </div>
      )}

      {animacion === "confeti" && !listo && (
        <p key={cuenta} className={`sorteo-zoom font-display font-black text-lime-400 ${soloVista ? "text-[12rem] leading-none" : "text-8xl"}`}>{cuenta}</p>
      )}

      {(animacion === "ruleta" || animacion === "tragamonedas" || (animacion === "confeti" && listo) || (animacion === "bombo" && listo)) && (
        <div className={listo ? "sorteo-zoom" : ""}>
          <p className={`font-black uppercase tracking-widest text-slate-500 ${soloVista ? "text-base" : "text-[11px]"}`}>{listo ? "🎉 Ganador 🎉" : animacion === "ruleta" ? "🎡 Girando la ruleta…" : "🎰 Mezclando…"}</p>
          <p className={`mx-auto mt-2 max-w-full break-words font-display font-black ${soloVista ? (listo ? "text-6xl text-lime-300 sm:text-7xl" : "text-5xl text-white sm:text-6xl") : (listo ? "text-4xl text-lime-300 sm:text-5xl" : "text-3xl text-white sm:text-4xl")}`}>
            {texto || "…"}
          </p>
        </div>
      )}

      {listo && !soloVista && (
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          <button onClick={onGuardar} className={btnPrimario}><Trophy size={15} /> Guardar ganador</button>
          <button onClick={onRepetir} className={btnSecundario}><Play size={14} /> Sortear de nuevo</button>
          <button onClick={onCerrar} className={btnSecundario}>Cerrar sin guardar</button>
        </div>
      )}
    </div>
  );
}
