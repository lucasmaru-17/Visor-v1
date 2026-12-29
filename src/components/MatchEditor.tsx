import { useState } from "react";
import { CheckCircle2, Clock, Plus, Radio, Save, Trash2 } from "lucide-react";
import type { Partido, Torneo } from "../lib/logic";
import { getAgenda, nombreParejaTorneo, validarResultado } from "../lib/competition";
import { conflictoClub } from "../lib/ocupacion";
import { useDatosClub } from "../lib/contexto";
import { extraerNumeroCancha, normalizarUrlTanteador } from "../lib/tanteador";
import { Badge, Modal, inputCls, labelCls } from "./ui";

export default function MatchEditor({ partido, torneo, onClose, onSave, modo = "resultado" }: {
  partido: Partido; torneo: Torneo; onClose: () => void; onSave: (p: Partido) => void; modo?: "resultado" | "agenda";
}) {
  const [draft, setDraft] = useState<Partido>(() => ({ ...partido, sets: partido.sets.length ? partido.sets.map((s) => ({ ...s })) : [{ set: 1, games_a: 0, games_b: 0 }], nota: partido.nota || torneo.agenda?.notas[partido.id] || "" }));
  const [error, setError] = useState("");
  const datos = useDatosClub();
  const agenda = getAgenda(torneo);
  const nombreA = nombreParejaTorneo(torneo, draft.pareja_a, draft.pareja_a_label);
  const nombreB = nombreParejaTorneo(torneo, draft.pareja_b, draft.pareja_b_label);
  const setsA = draft.sets.filter((s) => s.games_a > s.games_b).length;
  const setsB = draft.sets.filter((s) => s.games_b > s.games_a).length;
  const save = () => {
    const errorResultado = validarResultado(draft);
    const errorAgenda = draft.horario && (draft.horario !== partido.horario || draft.cancha !== partido.cancha) ? conflictoClub(datos, torneo, draft, draft.horario, draft.cancha) : null;
    if (errorResultado || errorAgenda) { setError(errorResultado || errorAgenda || ""); return; }
    onSave(draft); onClose();
  };
  return (
    <Modal open onClose={onClose} title={modo === "agenda" ? "Programar partido" : "Cargar resultado"} wide>
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pareja A</p><p className="mt-1 font-bold text-white">{nombreA}</p></div>
          <div className="rounded-xl border border-slate-700 bg-slate-950 p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Pareja B</p><p className="mt-1 font-bold text-white">{nombreB}</p></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div><label className={labelCls} htmlFor="match-date">Fecha y hora</label><input id="match-date" type="datetime-local" className={inputCls} value={draft.horario} onChange={(e) => setDraft({ ...draft, horario: e.target.value })} /></div>
          <div><label className={labelCls} htmlFor="match-court">Cancha</label><select id="match-court" className={inputCls} value={draft.cancha} onChange={(e) => setDraft({ ...draft, cancha: e.target.value })}><option value="">Sin asignar</option>{draft.cancha && !agenda.canchas.some((c) => c.nombre === draft.cancha) && <option>{draft.cancha}</option>}{agenda.canchas.map((c) => <option key={c.nombre}>{c.nombre}</option>)}</select></div>
          <div><label className={labelCls} htmlFor="match-state">Estado</label><select id="match-state" className={inputCls} value={draft.estado} onChange={(e) => setDraft({ ...draft, estado: e.target.value as Partido["estado"] })}><option value="pendiente">Pendiente</option><option value="en_juego">En juego</option><option value="finalizado">Finalizado</option></select></div>
          <div><label className={labelCls} htmlFor="match-best">Mejor de</label><select id="match-best" className={inputCls} value={draft.mejor_de} onChange={(e) => setDraft({ ...draft, mejor_de: Number(e.target.value) })}><option value={1}>1 set</option><option value={3}>3 sets</option></select></div>
        </div>
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
          <label className="flex items-center justify-between gap-3 text-sm text-slate-200">
            <span className="font-semibold">Invertir lados en tanteador <span className="block text-xs font-normal text-slate-400">Intercambia t1 y t2 en el marcador de la cancha</span></span>
            <input type="checkbox" checked={!!draft.invertir_tanteador} onChange={(e) => setDraft({ ...draft, invertir_tanteador: e.target.checked })} className="h-5 w-5 accent-lime-400" />
          </label>
          {draft.estado === "en_juego" && (() => {
            const n = extraerNumeroCancha(draft.cancha);
            const url = normalizarUrlTanteador(torneo.configuracion.tanteador_url || "http://localhost:8000");
            return (
              <p className="flex items-center gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                <Radio size={14} className="shrink-0 text-amber-300" />
                {n ? `Al guardar, se reinicia el marcador a 0 y se envían los nombres (solo nombre o apodo) al tanteador (${url}/api/state · Cancha ${n}).` : `La cancha "${draft.cancha || "sin asignar"}" no tiene número (1 a 10). Elegí una cancha numerada para enviar al tanteador.`}
              </p>
            );
          })()}
        </div>
        <div>
          <div className="mb-3 flex items-center justify-between"><p className={labelCls}>Sets y games</p><button type="button" disabled={draft.sets.length >= draft.mejor_de} onClick={() => setDraft({ ...draft, sets: [...draft.sets, { set: draft.sets.length + 1, games_a: 0, games_b: 0 }] })} className="inline-flex items-center gap-1 text-xs font-bold text-lime-400 disabled:opacity-40"><Plus size={14} /> Agregar set</button></div>
          <div className="space-y-2">
            {draft.sets.map((s, i) => (
              <div key={i} className="flex items-center gap-3 rounded-xl bg-slate-950 p-3">
                <span className="w-12 text-xs font-black text-slate-400">SET {i + 1}</span>
                <input aria-label={`Games pareja A set ${i + 1}`} type="number" min={0} max={99} className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono2 text-white" value={s.games_a} onChange={(e) => setDraft({ ...draft, sets: draft.sets.map((x, n) => n === i ? { ...x, games_a: Number(e.target.value) } : x) })} />
                <span className="text-slate-500">—</span>
                <input aria-label={`Games pareja B set ${i + 1}`} type="number" min={0} max={99} className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center font-mono2 text-white" value={s.games_b} onChange={(e) => setDraft({ ...draft, sets: draft.sets.map((x, n) => n === i ? { ...x, games_b: Number(e.target.value) } : x) })} />
                <button type="button" aria-label={`Eliminar set ${i + 1}`} onClick={() => setDraft({ ...draft, sets: draft.sets.filter((_, n) => n !== i) })} className="ml-auto rounded-lg p-2 text-rose-400 hover:bg-slate-800"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
          {draft.sets.length > 0 && <div className="mt-3 flex flex-wrap items-center gap-2"><Badge color="#1e293b">Sets {setsA} – {setsB}</Badge>{setsA !== setsB && <Badge color="#a3e635" text="#0b1220"><CheckCircle2 size={12} /> Ganador: {setsA > setsB ? nombreA : nombreB}</Badge>}</div>}
        </div>
        <div><label className={labelCls} htmlFor="match-note">Nota del partido</label><textarea id="match-note" rows={2} className={inputCls} value={draft.nota || ""} onChange={(e) => setDraft({ ...draft, nota: e.target.value })} placeholder="Ej.: confirmar pelotas y árbitro" /></div>
        {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-4 py-3 text-sm font-semibold text-rose-300">{error}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4"><p className="inline-flex items-center gap-2 text-xs text-slate-400"><Clock size={14} /> Los cambios se reflejan en Agenda y Visor.</p><button onClick={save} className="inline-flex items-center gap-2 rounded-full bg-lime-400 px-6 py-3 text-sm font-black text-slate-950 hover:bg-lime-300"><Save size={16} /> {modo === "agenda" ? "Guardar horario" : "Guardar resultado"}</button></div>
      </div>
    </Modal>
  );
}
