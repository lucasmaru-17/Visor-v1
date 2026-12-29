import { useMemo, useState } from "react";
import { Shuffle, Search, UserCheck, MessageCircle, X, Users, Swords, PhoneOff } from "lucide-react";
import type { AppData } from "../lib/logic";
import { CATEGORIAS_JUGADOR } from "../lib/logic";
import { nombreCompleto, normalizarCategoria, normalizarJugador, normalizarPosicion } from "../lib/players";
import { Avatar, inputCls } from "./ui";
import { Pill, btnSecundario } from "./comunes";

type Props = {
  data: AppData;
  nivel: string;
  fecha: string;
  hora: string;
  cancha: string;
  a1: string; a2: string; b1: string; b2: string;
  setA1: (v: string) => void; setA2: (v: string) => void; setB1: (v: string) => void; setB2: (v: string) => void;
};

type Slot = "A1" | "A2" | "B1" | "B2";
export const SLOTS: Slot[] = ["A1", "A2", "B1", "B2"];

interface Plantilla { id: string; label: string; texto: string }
const PLANTILLAS: Plantilla[] = [
  { id: "invitacion", label: "Invitación a jugar", texto: "Hola {nombre}! ¿Te sumás a jugar un partido {nivel} el {fecha} a las {hora} en {cancha}? {equipo} ¿Te anotás?" },
  { id: "companero", label: "Invitación como compañero", texto: "Hola {nombre}! ¿Jugamos juntos el {fecha} a las {hora} en {cancha}? Es un partido {nivel}. {rivales} ¿Te va?" },
  { id: "rival", label: "Invitación como rival", texto: "Hola {nombre}! Te invitamos a jugar contra nosotros el {fecha} a las {hora} en {cancha} ({nivel}). ¿Te animás?" },
  { id: "confirmar", label: "Confirmar asistencia", texto: "Hola {nombre}! Te confirmo el partido {nivel} del {fecha} a las {hora} en {cancha}. ¡Nos vemos!" },
  { id: "recordatorio", label: "Recordatorio", texto: "Hola {nombre}! Te recuerdo el partido {nivel} del {fecha} a las {hora} en {cancha}. Si no podés, avisame así buscamos reemplazo." },
];

function fechaLinda(f: string) {
  if (!f) return "el día acordado";
  try { return new Date(`${f}T12:00:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); } catch { return f; }
}

/**
 * "Armar partido" de la carga rápida de Desafíos: filtra los jugadores del padrón
 * por nivel/categoría (Libre = todos), deja armar el vs y manda invitaciones por WhatsApp.
 */
export default function ArmarPartido({ data, nivel, fecha, hora, cancha, a1, a2, b1, b2, setA1, setA2, setB1, setB2 }: Props) {
  const [q, setQ] = useState("");
  const [slot, setSlot] = useState<Slot | null>(null);
  const [plantillaId, setPlantillaId] = useState("invitacion");

  const catalogo = useMemo(() => data.jugadores_catalogo.map(normalizarJugador), [data.jugadores_catalogo]);
  const esLibre = !nivel || nivel === "Libre";
  const porNivel = useMemo(() => {
    if (esLibre) return [...catalogo].sort((x, y) => CATEGORIAS_JUGADOR.indexOf(normalizarCategoria(y.categoria)) - CATEGORIAS_JUGADOR.indexOf(normalizarCategoria(x.categoria)) || nombreCompleto(x).localeCompare(nombreCompleto(y)));
    return catalogo.filter((j) => normalizarCategoria(j.categoria) === nivel).sort((x, y) => nombreCompleto(x).localeCompare(nombreCompleto(y)));
  }, [catalogo, esLibre, nivel]);
  const filtrados = porNivel.filter((j) => !q.trim() || `${nombreCompleto(j)} ${j.categoria || ""} ${j.posicion || ""}`.toLowerCase().includes(q.trim().toLowerCase()));

  // Los casilleros guardan el ID del jugador (es lo que usa la carga del desafío).
  const valores: Record<Slot, string> = { A1: a1, A2: a2, B1: b1, B2: b2 };
  const setters: Record<Slot, (v: string) => void> = { A1: setA1, A2: setA2, B1: setB1, B2: setB2 };
  const jugadorDe = (id: string) => catalogo.find((j) => j.id === id);
  const nombreDe = (id: string) => { const j = jugadorDe(id); return j ? nombreCompleto(j) : id; };
  const slotDe = (id: string): Slot | null => SLOTS.find((s) => valores[s] === id) || null;
  const primerLibre = (): Slot | null => SLOTS.find((s) => !valores[s]) || null;
  const asignado = (id: string) => slotDe(id);
  const equipoA = [a1, a2].filter(Boolean).map(nombreDe);
  const equipoB = [b1, b2].filter(Boolean).map(nombreDe);

  const asignar = (id: string) => {
    const yaEsta = slotDe(id);
    if (yaEsta) { setters[yaEsta](""); setSlot(yaEsta); return; }
    const destino = slot || primerLibre();
    if (!destino) return;
    // Si el jugador estaba en otro casillero, se libera.
    SLOTS.forEach((s) => { if (valores[s] === id) setters[s](""); });
    setters[destino](id);
    const libre = SLOTS.find((s) => s !== destino && !valores[s]);
    setSlot(libre || null);
  };
  const limpiar = () => { setA1(""); setA2(""); setB1(""); setB2(""); setSlot("A1"); };

  const telefonoDe = (nombre: string) => (catalogo.find((j) => nombreCompleto(j) === nombre || j.nombre === nombre)?.telefono || "").replace(/\D/g, "");

  const plantilla = PLANTILLAS.find((p) => p.id === plantillaId) || PLANTILLAS[0];
  const mensajePara = (nombre: string, lado: "A" | "B") => {
    const otroLado = lado === "A" ? equipoB : equipoA;
    const miEquipo = lado === "A" ? equipoA : equipoB;
    const companero = miEquipo.find((n) => n !== nombre);
    const equipo = companero
      ? (otroLado.length ? `Juego con ${companero.split(" ")[0]} contra ${otroLado.map((n) => n.split(" ")[0]).join(" y ")}.` : `Juego con ${companero.split(" ")[0]}.`)
      : (otroLado.length ? `Serían contra ${otroLado.map((n) => n.split(" ")[0]).join(" y ")}.` : "");
    const rivales = otroLado.length ? `Jugaríamos contra ${otroLado.map((n) => n.split(" ")[0]).join(" y ")}.` : "";
    const rep = (txt: string, clave: string, valor: string) => txt.split(clave).join(valor);
    let texto = plantilla.texto;
    texto = rep(texto, "{nombre}", nombre.split(" ")[0]);
    texto = rep(texto, "{nivel}", nivel && nivel !== "Libre" ? nivel : "libre");
    texto = rep(texto, "{fecha}", fechaLinda(fecha));
    texto = rep(texto, "{hora}", hora || "la hora acordada");
    texto = rep(texto, "{cancha}", cancha || "el club");
    texto = rep(texto, "{equipo}", equipo);
    texto = rep(texto, "{rivales}", rivales);
    return texto.replace(/\s{2,}/g, " ").trim();
  };

  const asignados = SLOTS.map((s) => ({ slot: s, id: valores[s], nombre: valores[s] ? nombreDe(valores[s]) : "", lado: (s.startsWith("A") ? "A" : "B") as "A" | "B" })).filter((x) => x.id);

  return (
    <div className="mt-4 space-y-4">
      <div className="rounded-xl border border-lime-400/30 bg-lime-400/10 px-4 py-3 text-xs text-lime-100">
        <p className="flex items-center gap-2 font-bold"><Shuffle size={14} /> Armá el partido por nivel</p>
        <p className="mt-1 text-lime-100/80">
          {esLibre ? "Con el nivel «Libre» se muestran todos los jugadores del padrón." : `Se muestran solo los jugadores de categoría ${nivel}.`} Tocá un jugador para ubicarlo en el casillero activo (A1 / A2 / B1 / B2); si ya está en el partido, tocarlo lo saca. Después podés invitarlos por WhatsApp con una plantilla.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SLOTS.map((s) => {
          const activo = (slot || primerLibre()) === s;
          const nombre = valores[s] ? nombreDe(valores[s]) : "";
          return (
            <button key={s} type="button" onClick={() => setSlot(s)} className={`rounded-xl border px-3 py-2.5 text-left transition ${activo ? "border-lime-400 bg-lime-400/15" : "border-slate-700 bg-slate-950"} ${nombre ? "text-white" : "text-slate-500"}`}>
              <span className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                {s.startsWith("A") ? "Equipo A" : "Equipo B"} · {s}
                {nombre && <X size={12} className="text-slate-400" />}
              </span>
              <span className="mt-0.5 flex items-center gap-2 truncate text-xs font-bold">
                {nombre ? <><Avatar nombre={nombre} size={20} /> <span className="truncate">{nombre}</span></> : (activo ? "Elegí un jugador abajo…" : "Vacío")}
              </span>
            </button>
          );
        })}
      </div>

      {(equipoA.length > 0 || equipoB.length > 0) && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-950 px-4 py-3 text-sm">
          <Swords size={16} className="text-lime-400" />
          <span className="font-bold text-white">{equipoA.join(" / ") || "Equipo A"}</span>
          <span className="font-display font-black text-lime-400">VS</span>
          <span className="font-bold text-white">{equipoB.join(" / ") || "Equipo B"}</span>
          <button type="button" onClick={limpiar} className="ml-auto text-[11px] font-bold text-slate-400 underline hover:text-slate-200">Limpiar partido</button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-3 text-slate-500" />
          <input aria-label="Buscar jugador por nombre o categoría" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar entre ${porNivel.length} jugadores de nivel ${esLibre ? "libre" : nivel}…`} className={`${inputCls} pl-9`} />
        </div>
        <Pill tono="slate"><Users size={11} /> {porNivel.length} disponibles</Pill>
      </div>

      {filtrados.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-6 text-center text-sm text-slate-400">
          {porNivel.length === 0 ? `No hay jugadores de categoría ${nivel} en el padrón. Cargalos en Jugadores o probá con el nivel «Libre».` : "Ningún jugador coincide con la búsqueda."}
        </p>
      ) : (
        <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((j) => {
            const nombre = nombreCompleto(j);
            const enSlot = asignado(j.id);
            const otroSlot = enSlot !== null;
            return (
              <button
                key={j.id}
                type="button"
                onClick={() => asignar(j.id)}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${otroSlot ? "border-lime-400 bg-lime-400/15" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}
              >
                <Avatar nombre={nombre} foto={j.foto} size={34} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-white">{nombre}</span>
                  <span className="block truncate text-[11px] text-slate-400">{j.categoria || "sin cat."} · {normalizarPosicion(j.posicion)} · {j.telefono ? "con teléfono" : "sin teléfono"}</span>
                </span>
                {otroSlot ? <span className="rounded-full bg-lime-400 px-2 py-0.5 text-[10px] font-black text-slate-950">{enSlot}</span> : <UserCheck size={15} className="text-slate-600" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="rounded-xl bg-slate-950/80 p-3">
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400"><MessageCircle size={14} className="text-lime-400" /> Invitar por WhatsApp</p>
          <select aria-label="Plantilla de invitación" value={plantillaId} onChange={(e) => setPlantillaId(e.target.value)} className={`${inputCls} w-auto max-w-[260px] py-2 text-xs`}>
            {PLANTILLAS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        {asignados.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Asigná al menos un jugador para preparar la invitación.</p>
        ) : (
          <>
            <p className="mt-2 rounded-lg bg-slate-900 px-3 py-2 text-[11px] italic text-slate-300">«{mensajePara(asignados[0].nombre, asignados[0].lado)}»</p>
            <ul className="mt-3 space-y-2">
              {asignados.map(({ slot: sl, nombre, lado }) => {
                const tel = telefonoDe(nombre);
                const texto = mensajePara(nombre, lado);
                return (
                  <li key={sl} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-900/80 px-3 py-2 text-xs">
                    <span className="rounded-full bg-slate-800 px-2 py-0.5 font-black text-lime-300">{sl}</span>
                    <span className="min-w-0 flex-1 truncate font-bold text-white">{nombre}</span>
                    {tel ? (
                      <>
                        <span className="text-slate-400">{catalogo.find((x) => nombreCompleto(x) === nombre)?.telefono}</span>
                        <a href={`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`} target="_blank" rel="noreferrer" className={btnSecundario}><MessageCircle size={13} /> Enviar invitación</a>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-slate-500"><PhoneOff size={12} /> Sin teléfono cargado</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[11px] text-slate-500">Cada invitación se abre en WhatsApp con el mensaje ya escrito. Si a un jugador le falta el teléfono, agregalo en Jugadores → Editar ficha.</p>
          </>
        )}
      </div>
    </div>
  );
}
