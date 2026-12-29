import { useMemo, useRef, useState } from "react";
import { Trophy, Medal, ImagePlus, Trash2, Download, Save, Share2, Camera, Plus, Crown } from "lucide-react";
import type { AppData, Torneo } from "../lib/logic";
import { uid } from "../lib/logic";
import type { CierreTorneo, PremioCierre } from "../lib/tipos";
import { Card, Empty, inputCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, btnPrimario, btnSecundario } from "./comunes";
import * as comp from "../lib/competicion";
import * as club from "../lib/club";

type Props = { data: AppData; setData: club.SetData; torneo?: Torneo };

export default function CierreTorneoView({ data, setData, torneo }: Props) {
  const [torneoId, setTorneoId] = useState(torneo?.id || data.torneos[0]?.id || "");
  const t = data.torneos.find((x) => x.id === torneoId);
  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Trophy className="text-lime-400" size={25} />}
        titulo="Cierre de torneo"
        descripcion="El cierre del torneo: podio (campeón, subcampeón y tercero), premios, fotos de la entrega y una imagen lista para compartir en redes o el grupo del club."
      >
        <select aria-label="Torneo a cerrar" value={torneoId} onChange={(e) => setTorneoId(e.target.value)} className={`${inputCls} w-auto`}>
          {data.torneos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>
      </PageHeader>
      {!t ? <Empty icon={<Trophy size={28} />} title="No hay torneos" desc="Creá un torneo y cargá resultados para armar su cierre." /> : <Contenido key={t.id} data={data} setData={setData} torneo={t} />}
    </div>
  );
}

const PREMIOS_DEFAULT: PremioCierre[] = [
  { puesto: "Campeón", descripcion: "Trofeo + premio del club", monto: "" },
  { puesto: "Subcampeón", descripcion: "Medallas", monto: "" },
  { puesto: "Tercer puesto", descripcion: "Medallas", monto: "" },
];

function Contenido({ data, setData, torneo }: { data: AppData; setData: club.SetData; torneo: Torneo }) {
  const podio = useMemo(() => comp.podioTorneo(torneo), [torneo]);
  const existente = comp.cierreDeTorneo(data, torneo.id);
  const [campeon, setCampeon] = useState(existente?.campeon ?? podio.campeon?.nombre ?? "");
  const [subcampeon, setSubcampeon] = useState(existente?.subcampeon ?? podio.subcampeon?.nombre ?? "");
  const [tercero, setTercero] = useState(existente?.tercero ?? podio.tercero?.nombre ?? "");
  const [premios, setPremios] = useState<PremioCierre[]>(existente?.premios?.length ? existente.premios : PREMIOS_DEFAULT);
  const [fotos, setFotos] = useState<string[]>(existente?.fotos || []);
  const [notas, setNotas] = useState(existente?.notas || "");
  const [publicado, setPublicado] = useState(existente?.publicado || false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const hayPodio = !!podio.campeon;

  const cierre: CierreTorneo = {
    id: existente?.id || uid("cierre"), torneoId: torneo.id, campeon: campeon.trim(), subcampeon: subcampeon.trim(), tercero: tercero.trim(),
    premios: premios.filter((p) => p.puesto.trim() || p.descripcion.trim()), fotos, notas: notas.trim(), publicado, fecha: club.hoyISO(),
  };
  const guardar = () => {
    comp.guardarCierreTorneo(setData, cierre);
    setAviso({ tipo: "ok", texto: `Cierre de «${torneo.nombre}» guardado${publicado ? " y publicado en el Visor TV" : ""}.` });
  };
  const bajarImagen = async () => {
    await comp.descargarCierrePNG(cierre, torneo, data.club.titulo || "VISOR");
    setAviso({ tipo: "ok", texto: "Imagen del cierre descargada (PNG 1080×1350) lista para compartir." });
  };
  const sumarFotos = (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files).slice(0, 4)) {
      if (f.size > 2_500_000) { setAviso({ tipo: "error", texto: `La foto ${f.name} pesa más de 2,5 MB. Achicala antes de subirla.` }); continue; }
      const reader = new FileReader();
      reader.onload = () => setFotos((prev) => [...prev, String(reader.result)].slice(0, 6));
      reader.readAsDataURL(f);
    }
  };
  const setPremio = (i: number, k: keyof PremioCierre, v: string) => setPremios((ps) => ps.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));
  const compartir = async () => {
    const texto = `🏆 ${torneo.nombre}${campeon ? ` — Campeón: ${campeon}` : ""}${subcampeon ? ` · Subcampeón: ${subcampeon}` : ""}${tercero ? ` · 3°: ${tercero}` : ""}. ${data.club.nombre}`;
    try { await navigator.clipboard.writeText(texto); setAviso({ tipo: "ok", texto: "Texto del cierre copiado: pegalo junto a la imagen en WhatsApp o redes." }); }
    catch { setAviso({ tipo: "info", texto }); }
  };

  return (
    <div className="space-y-5">
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      {!hayPodio && (
        <Aviso tipo="info">
          Todavía no hay un campeón definido en <strong>{torneo.nombre}</strong>. Podés cargar el podio a mano o volver cuando el cuadro / la tabla tenga resultados.
        </Aviso>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Crown size={18} className="text-amber-400" /> Podio del torneo</h3>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {[
                { titulo: "Campeón", valor: campeon, set: setCampeon, auto: podio.campeon?.nombre, clase: "border-amber-400/50 bg-amber-400/10", icono: <Trophy size={20} className="text-amber-400" /> },
                { titulo: "Subcampeón", valor: subcampeon, set: setSubcampeon, auto: podio.subcampeon?.nombre, clase: "border-slate-500/50 bg-slate-800/40", icono: <Medal size={20} className="text-slate-300" /> },
                { titulo: "Tercer puesto", valor: tercero, set: setTercero, auto: podio.tercero?.nombre, clase: "border-orange-400/40 bg-orange-400/10", icono: <Medal size={20} className="text-orange-400" /> },
              ].map((p) => (
                <div key={p.titulo} className={`rounded-2xl border p-4 ${p.clase}`}>
                  <div className="flex items-center justify-between"><p className="text-[10px] font-black uppercase tracking-widest text-slate-300">{p.titulo}</p>{p.icono}</div>
                  <input aria-label={`${p.titulo} del torneo`} value={p.valor} onChange={(e) => p.set(e.target.value)} placeholder="Nombre de la pareja" className={`${inputCls} mt-3 bg-slate-950/80 font-display font-black`} />
                  {p.auto && p.valor !== p.auto && <button onClick={() => p.set(p.auto || "")} className="mt-2 text-[11px] font-bold text-lime-300 underline">Usar resultado automático: {p.auto}</button>}
                  {p.auto && p.valor === p.auto && <p className="mt-2 text-[11px] text-slate-400">Tomado automáticamente de los resultados del torneo.</p>}
                </div>
              ))}
            </div>
            <div className="mt-4">
              <Campo label="Notas / dedicatoria del cierre"><textarea value={notas} onChange={(e) => setNotas(e.target.value)} rows={2} placeholder="Ej: gracias a todos los jugadores, a la cantina y a la familia que bancó el torneo" className={inputCls} /></Campo>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Trophy size={18} className="text-lime-400" /> Premios</h3>
              <button onClick={() => setPremios((ps) => [...ps, { puesto: "", descripcion: "", monto: "" }])} className={btnSecundario}><Plus size={14} /> Agregar premio</button>
            </div>
            <div className="mt-4 space-y-2">
              {premios.map((p, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-[140px_minmax(0,1fr)_120px_40px]">
                  <input aria-label={`Puesto del premio ${i + 1}`} value={p.puesto} onChange={(e) => setPremio(i, "puesto", e.target.value)} placeholder="Puesto" className={inputCls} />
                  <input aria-label={`Descripción del premio ${i + 1}`} value={p.descripcion} onChange={(e) => setPremio(i, "descripcion", e.target.value)} placeholder="Qué se entrega" className={inputCls} />
                  <input aria-label={`Monto del premio ${i + 1}`} value={p.monto || ""} onChange={(e) => setPremio(i, "monto", e.target.value)} placeholder="$ opcional" className={inputCls} />
                  <button aria-label={`Quitar premio ${i + 1}`} onClick={() => setPremios((ps) => ps.filter((_, idx) => idx !== i))} className="rounded-xl bg-slate-800 p-2.5 text-rose-300 hover:bg-rose-500/20"><Trash2 size={14} /></button>
                </div>
              ))}
              {premios.length === 0 && <p className="text-sm text-slate-400">Sin premios cargados. Agregá los que correspondan.</p>}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display font-bold text-white"><Camera size={18} className="text-sky-400" /> Fotos de la entrega</h3>
              <button onClick={() => fileRef.current?.click()} className={btnSecundario}><ImagePlus size={14} /> Subir fotos</button>
              <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(e) => { sumarFotos(e.target.files); e.currentTarget.value = ""; }} />
            </div>
            {fotos.length === 0 ? <p className="mt-3 text-sm text-slate-400">Todavía no hay fotos. Subí hasta 6 imágenes de la premiación (se guardan en los datos del club).</p> : (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {fotos.map((f, i) => (
                  <div key={i} className="group relative overflow-hidden rounded-2xl border border-slate-800">
                    <img src={f} alt={`Foto ${i + 1} del cierre`} className="h-32 w-full object-cover" />
                    <button aria-label={`Eliminar foto ${i + 1}`} onClick={() => setFotos((fs) => fs.filter((_, idx) => idx !== i))} className="absolute right-2 top-2 rounded-full bg-black/70 p-1.5 text-rose-300 hover:bg-rose-500/40"><Trash2 size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Publicar y compartir</h3>
            <div className="mt-4 space-y-3">
              <label className="flex items-start gap-2 rounded-xl bg-slate-950 px-3 py-2.5 text-sm font-bold text-slate-200">
                <input type="checkbox" checked={publicado} onChange={(e) => setPublicado(e.target.checked)} className="mt-0.5 h-4 w-4 accent-lime-400" />
                <span>Marcar el cierre como publicado <span className="block text-[11px] font-normal text-slate-500">Queda registrado como cierre oficial del torneo en los datos del club.</span></span>
              </label>
              <button onClick={guardar} className={`${btnPrimario} w-full`}><Save size={14} /> Guardar cierre</button>
              <button onClick={() => void bajarImagen()} className={`${btnSecundario} w-full`}><Download size={14} /> Descargar imagen para compartir (PNG)</button>
              <button onClick={() => void compartir()} className={`${btnSecundario} w-full`}><Share2 size={14} /> Copiar texto del cierre</button>
            </div>
            {existente && <p className="mt-3 text-[11px] text-slate-500">Último cierre guardado: {club.fechaCorta(existente.fecha)}. {existente.publicado ? "Publicado en el Visor." : "Sin publicar."}</p>}
          </Card>

          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Vista previa</h3>
            <div className="mt-3 rounded-2xl bg-gradient-to-br from-[#070b14] via-slate-900 to-indigo-950 p-5 text-center">
              <p className="text-[10px] font-black uppercase tracking-[.25em] text-slate-400">{data.club.titulo || "VISOR"} · {data.club.nombre}</p>
              <p className="mt-2 font-display text-xl font-black uppercase leading-tight text-white">{torneo.nombre}</p>
              <div className="mt-4 space-y-2">
                {campeon && <div className="rounded-xl border border-amber-400/50 bg-amber-400/10 px-3 py-2"><p className="text-[10px] font-black uppercase tracking-widest text-amber-300">Campeón</p><p className="font-display font-black text-white">{campeon}</p></div>}
                {subcampeon && <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Subcampeón</p><p className="font-bold text-slate-100">{subcampeon}</p></div>}
                {tercero && <div className="rounded-xl bg-white/5 px-3 py-2"><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Tercer puesto</p><p className="font-bold text-slate-100">{tercero}</p></div>}
              </div>
              {premios.filter((p) => p.descripcion).length > 0 && (
                <div className="mt-4 text-left">
                  <p className="text-[10px] font-black uppercase tracking-widest text-lime-400">Premios</p>
                  <ul className="mt-1 space-y-1 text-xs text-slate-300">
                    {premios.filter((p) => p.descripcion).map((p, i) => <li key={i}><strong className="text-white">{p.puesto}:</strong> {p.descripcion}{p.monto ? ` (${p.monto})` : ""}</li>)}
                  </ul>
                </div>
              )}
              {notas && <p className="mt-4 text-xs italic text-slate-400">«{notas}»</p>}
              <p className="mt-4 text-[10px] text-slate-500">{new Date().toLocaleDateString("es-AR")}</p>
            </div>
            {publicado && <p className="mt-3"><Pill tono="lime">Publicado en el Visor TV</Pill></p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
