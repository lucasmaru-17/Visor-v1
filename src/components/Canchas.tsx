import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Layers, MapPin, Pencil, Plus, Power, Trash2 } from "lucide-react";
import type { AppData } from "../lib/logic";
import type { SetData } from "../lib/club";
import { fechaCorta, hoyISO } from "../lib/club";
import type { Cancha } from "../lib/tipos";
import { DURACIONES_TURNO, agregarCancha, canchasDelClub, completarCanchasHasta, editarCancha, eliminarCancha, usoDeCancha } from "../lib/canchas";
import { detectarChoques, ocupacionDelDia, type OrigenOcupacion } from "../lib/ocupacion";
import { Aviso, Campo, Pill, btnPeligro, btnPrimario, btnSecundario } from "./comunes";
import { Card, Modal, inputCls } from "./ui";

const ORIGEN: Record<OrigenOcupacion, { label: string; tono: "lime" | "violet" | "sky" | "amber" | "slate" }> = {
  reserva: { label: "Turno", tono: "lime" }, fijo: { label: "Fijo", tono: "violet" }, clase: { label: "Clase", tono: "sky" },
  partido: { label: "Torneo", tono: "amber" }, evento: { label: "Actividad", tono: "amber" }, bloqueo: { label: "Bloqueo", tono: "slate" },
};

type Props = { data: AppData; setData: SetData; go?: (v: string) => void };

export default function CanchasView({ data, setData, go }: Props) {
  const canchas = canchasDelClub(data);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [nombre, setNombre] = useState("");
  const [duracion, setDuracion] = useState(60);
  const [total, setTotal] = useState(Math.max(4, canchas.length + 1));
  const [edit, setEdit] = useState<(Cancha & { nuevoNombre: string }) | null>(null);

  const hoy = hoyISO();
  const ocupHoy = useMemo(() => ocupacionDelDia(data, hoy), [data, hoy]);
  const choques = useMemo(() => detectarChoques(data, hoy, 30), [data, hoy]);

  const resultado = (r: { ok: boolean; mensaje: string }) => setAviso({ tipo: r.ok ? "ok" : "error", texto: r.mensaje });

  const agregar = () => {
    const r = agregarCancha(setData, data, nombre || `Cancha ${canchas.length + 1}`, duracion);
    resultado(r);
    if (r.ok) setNombre("");
  };

  return (
    <div className="space-y-4">
      <Aviso tipo="info">
        Esta es la <strong>única lista de canchas</strong> del club: Reservas, Clases, turnos fijos, la Agenda y los partidos de los torneos, los Desafíos y los Pedidos leen de acá. Si agregás o renombrás una cancha, cambia en todos lados a la vez.
      </Aviso>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      {/* Choques */}
      <Card className={`p-5 ${choques.length ? "border-rose-500/50" : ""}`}>
        <h3 className="flex items-center gap-2 font-display text-lg font-black text-white">
          {choques.length ? <AlertTriangle size={18} className="text-rose-400" /> : <CheckCircle2 size={18} className="text-lime-400" />} Superposiciones en los próximos 30 días
        </h3>
        {choques.length === 0 ? (
          <p className="mt-2 text-sm text-slate-400">Ningún turno, clase, partido ni actividad se pisa con otro. Desde ahora el sistema también lo impide al cargar.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-rose-200">Hay {choques.length} horario{choques.length === 1 ? "" : "s"} con dos cosas en la misma cancha. Cambiá una de las dos para resolverlo.</p>
            <ul className="mt-3 space-y-2">
              {choques.slice(0, 12).map((c, i) => (
                <li key={`${c.fecha}${c.cancha}${i}`} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-sm">
                  <p className="font-bold text-white">{c.cancha} · {fechaCorta(c.fecha)}</p>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">
                    {[c.a, c.b].map((o) => <span key={o.id} className="inline-flex items-center gap-1.5"><Pill tono={ORIGEN[o.origen].tono}>{ORIGEN[o.origen].label}</Pill>{o.inicio}–{o.fin} · {o.titulo}</span>)}
                  </div>
                </li>
              ))}
            </ul>
            {choques.length > 12 && <p className="mt-2 text-xs text-slate-500">…y {choques.length - 12} más.</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => go?.("reservas")} className={btnSecundario}>Ir al calendario de reservas</button>
              <button onClick={() => go?.("agenda")} className={btnSecundario}>Ir a la Agenda de torneos</button>
            </div>
          </>
        )}
      </Card>

      {/* Alta */}
      <Card className="p-5">
        <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><Plus size={18} className="text-lime-400" /> Agregar canchas</h3>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="flex flex-wrap items-end gap-3">
            <Campo label="Nombre" className="min-w-[10rem] flex-1"><input className={inputCls} value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === "Enter" && agregar()} placeholder={`Cancha ${canchas.length + 1}`} /></Campo>
            <Campo label="Turno"><select className={inputCls} value={duracion} onChange={(e) => setDuracion(Number(e.target.value))}>{DURACIONES_TURNO.map((n) => <option key={n} value={n}>{n} min</option>)}</select></Campo>
            <button onClick={agregar} className={btnPrimario}><Plus size={14} /> Agregar</button>
          </div>
          <div className="flex flex-wrap items-end gap-3 lg:border-l lg:border-slate-800 lg:pl-4">
            <Campo label="O completar hasta tener" className="w-32"><input type="number" min={1} max={40} className={inputCls} value={total} onChange={(e) => setTotal(Number(e.target.value))} /></Campo>
            <button onClick={() => resultado(completarCanchasHasta(setData, data, total, duracion))} className={btnSecundario}><Layers size={14} /> Crear las que falten</button>
          </div>
        </div>
      </Card>

      {/* Lista */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {canchas.map((c) => {
          const uso = usoDeCancha(data, c.nombre);
          const hoyEnCancha = ocupHoy.filter((o) => o.cancha === c.nombre);
          return (
            <Card key={c.id} className={`p-5 ${c.activa ? "" : "opacity-60"}`}>
              <div className="flex items-start gap-3">
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${c.activa ? "bg-lime-400 text-slate-950" : "bg-slate-700 text-slate-300"}`}><MapPin size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-black text-white">{c.nombre}</p>
                  <p className="text-xs text-slate-400">Turno de {c.duracion} min{c.nota ? ` · ${c.nota}` : ""}</p>
                </div>
                <Pill tono={c.activa ? "lime" : "slate"}>{c.activa ? "Activa" : "Inactiva"}</Pill>
              </div>

              <div className="mt-4 flex flex-wrap gap-1.5 text-[11px] text-slate-300">
                <Pill tono="lime">{uso.reservas} turnos</Pill><Pill tono="violet">{uso.fijos} fijos</Pill><Pill tono="sky">{uso.clases} clases</Pill>
                <Pill tono="amber">{uso.partidos} partidos</Pill>{uso.pedidosAbiertos > 0 && <Pill tono="rose">{uso.pedidosAbiertos} pedidos abiertos</Pill>}
              </div>

              <div className="mt-4 rounded-xl bg-slate-950 p-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Hoy</p>
                {hoyEnCancha.length === 0 ? <p className="mt-1 text-xs text-slate-500">Libre todo el día.</p> : (
                  <ul className="mt-1.5 space-y-1">
                    {hoyEnCancha.map((o) => <li key={o.id} className="flex items-center gap-2 text-xs text-slate-300"><Pill tono={ORIGEN[o.origen].tono}>{ORIGEN[o.origen].label}</Pill><span className="font-mono2">{o.inicio}–{o.fin}</span><span className="min-w-0 flex-1 truncate text-slate-400">{o.titulo}</span></li>)}
                  </ul>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button onClick={() => setEdit({ ...c, nuevoNombre: c.nombre })} className={btnSecundario}><Pencil size={13} /> Editar</button>
                <button onClick={() => resultado(editarCancha(setData, data, c.id, { activa: !c.activa }))} className={btnSecundario}><Power size={13} /> {c.activa ? "Desactivar" : "Activar"}</button>
                <button onClick={() => { if (confirm(`¿Eliminar «${c.nombre}»?`)) resultado(eliminarCancha(setData, data, c.id)); }} className={btnPeligro}><Trash2 size={13} /> Eliminar</button>
              </div>
            </Card>
          );
        })}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `Editar ${edit.nombre}` : ""}>
        {edit && (
          <div className="space-y-4">
            <Campo label="Nombre"><input className={inputCls} value={edit.nuevoNombre} onChange={(e) => setEdit({ ...edit, nuevoNombre: e.target.value })} /></Campo>
            <Campo label="Duración del turno"><select className={inputCls} value={edit.duracion} onChange={(e) => setEdit({ ...edit, duracion: Number(e.target.value) })}>{DURACIONES_TURNO.map((n) => <option key={n} value={n}>{n} minutos</option>)}</select></Campo>
            <Campo label="Nota (opcional)"><input className={inputCls} value={edit.nota || ""} onChange={(e) => setEdit({ ...edit, nota: e.target.value })} placeholder="Cubierta, blindex, central…" /></Campo>
            {edit.nuevoNombre.trim() !== edit.nombre && <Aviso tipo="info">Al cambiar el nombre se actualiza en todos los turnos, clases, partidos y pedidos que la usan.</Aviso>}
            <button onClick={() => { resultado(editarCancha(setData, data, edit.id, { nombre: edit.nuevoNombre, duracion: edit.duracion, nota: edit.nota })); setEdit(null); }} className={`${btnPrimario} w-full`}>Guardar cambios</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
