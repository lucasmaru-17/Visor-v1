import { useMemo, useState } from "react";
import { QrCode, CheckCircle2, ScanLine, Clock, MapPin, UserCheck, UserX, AlertTriangle } from "lucide-react";
import type { AppData, Torneo } from "../lib/logic";
import { fmtFecha } from "../lib/logic";
import { Avatar, Card, Empty, Modal, inputCls } from "./ui";
import { QrImage } from "./Qr";
import { Aviso, PageHeader, Pill, btnPrimario, btnSecundario } from "./comunes";
import * as comp from "../lib/competicion";
import * as club from "../lib/club";

type Props = { data: AppData; setData: club.SetData; torneo?: Torneo };

export default function CheckinView({ data, setData, torneo }: Props) {
  const [torneoId, setTorneoId] = useState(torneo?.id || data.torneos.find((t) => t.activo)?.id || data.torneos[0]?.id || "");
  const t = data.torneos.find((x) => x.id === torneoId);
  return (
    <div className="space-y-5">
      <PageHeader
        icono={<UserCheck className="text-lime-400" size={25} />}
        titulo="Check-in con QR"
        descripcion="Marcá quién llegó a cada partido con un QR (o a mano) y, si un equipo no se presenta, dá el partido por ausencia: el ganador suma como 6-0 y el cuadro se actualiza solo."
      >
        <select aria-label="Torneo" value={torneoId} onChange={(e) => setTorneoId(e.target.value)} className={`${inputCls} w-auto`}>
          {data.torneos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
        </select>
      </PageHeader>
      {!t ? <Empty icon={<UserCheck size={28} />} title="No hay torneos" desc="Creá un torneo con partidos para usar el check-in." /> : <Contenido key={t.id} data={data} setData={setData} torneo={t} />}
    </div>
  );
}

function Contenido({ data, setData, torneo }: { data: AppData; setData: club.SetData; torneo: Torneo }) {
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  const [codigo, setCodigo] = useState("");
  const [qrPartido, setQrPartido] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");

  const partidos = useMemo(() => [...torneo.partidos]
    .filter((p) => (verTodos ? true : p.estado !== "finalizado") && p.pareja_a && p.pareja_b)
    .filter((p) => {
      if (!busqueda.trim()) return true;
      const nombres = [...comp.nombresDePareja(torneo, p.pareja_a, p.pareja_a_label), ...comp.nombresDePareja(torneo, p.pareja_b, p.pareja_b_label)].join(" ");
      return `${nombres} ${p.cancha} ${p.ronda || ""}`.toLowerCase().includes(busqueda.trim().toLowerCase());
    })
    .sort((a, b) => (a.horario || "9999").localeCompare(b.horario || "9999")), [torneo, verTodos, busqueda]);

  const pendientes = torneo.partidos.filter((p) => p.estado !== "finalizado" && p.pareja_a && p.pareja_b);
  const totalConvocados = pendientes.reduce((n, p) => n + comp.nombresDePareja(torneo, p.pareja_a, p.pareja_a_label).length + comp.nombresDePareja(torneo, p.pareja_b, p.pareja_b_label).length, 0);
  const totalPresentes = pendientes.reduce((n, p) => n + [...comp.nombresDePareja(torneo, p.pareja_a, p.pareja_a_label), ...comp.nombresDePareja(torneo, p.pareja_b, p.pareja_b_label)].filter((nombre) => comp.checkinDe(p, nombre)).length, 0);

  const escanear = () => {
    const texto = codigo.trim();
    if (!texto) return;
    const parsed = comp.parseCheckinCodigo(texto);
    if (!parsed) { setAviso({ tipo: "error", texto: "Ese código no es un QR de check-in válido (debe empezar con CHECKIN|)." }); return; }
    const tor = data.torneos.find((x) => x.id === parsed.torneoId);
    const partido = tor?.partidos.find((p) => p.id === parsed.partidoId);
    if (!tor || !partido) { setAviso({ tipo: "error", texto: "El QR corresponde a un partido que ya no existe." }); return; }
    comp.marcarLlegada(setData, parsed.torneoId, parsed.partidoId, parsed.nombre);
    setCodigo("");
    setAviso({ tipo: "ok", texto: `Check-in registrado: ${parsed.nombre} llegó a ${tor.nombre}.` });
  };

  const ausencia = (partidoId: string, lado: "a" | "b", nombreLado: string) => {
    if (!confirm(`¿Dar el partido por ganado al equipo contrario por ausencia de ${nombreLado}? Se registrará 6-0.`)) return;
    const msg = comp.darPorAusencia(setData, data, torneo.id, partidoId, lado);
    setAviso({ tipo: "ok", texto: msg || "Partido dado por ausencia." });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card className="p-5">
          <h3 className="flex items-center gap-2 font-display font-bold text-white"><ScanLine size={18} className="text-lime-400" /> Lector de check-in</h3>
          <p className="mt-1 text-sm text-slate-400">Escaneá con el lector o pegá el código del QR de un jugador para marcarlo como presente.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input aria-label="Código QR de check-in" value={codigo} onChange={(e) => setCodigo(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") escanear(); }} placeholder="CHECKIN|torneo|partido|jugador" className={`${inputCls} min-w-0 flex-1 font-mono2 text-xs`} />
            <button onClick={escanear} disabled={!codigo.trim()} className={btnPrimario}><QrCode size={14} /> Marcar llegada</button>
          </div>
        </Card>
        <Card className="p-5">
          <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Presentismo en partidos abiertos</p>
          <p className="mt-1 font-display text-3xl font-black text-white">{totalPresentes}<span className="text-lg text-slate-500">/{totalConvocados}</span></p>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-800"><div className="h-full rounded-full bg-gradient-to-r from-lime-400 to-emerald-400" style={{ width: `${totalConvocados ? Math.round((totalPresentes / totalConvocados) * 100) : 0}%` }} /></div>
          <p className="mt-2 text-xs text-slate-500">{pendientes.length} partido{pendientes.length === 1 ? "" : "s"} abierto{pendientes.length === 1 ? "" : "s"} en {torneo.nombre}</p>
        </Card>
      </div>

      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      <div className="flex flex-wrap items-center gap-3">
        <input aria-label="Buscar partido" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por jugador, cancha o ronda…" className={`${inputCls} w-full max-w-sm`} />
        <label className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300"><input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} className="h-4 w-4 accent-lime-400" /> Ver también los finalizados</label>
        <span className="text-xs text-slate-500">{partidos.length} partido{partidos.length === 1 ? "" : "s"}</span>
      </div>

      {partidos.length === 0 ? (
        <Empty icon={<UserCheck size={28} />} title="No hay partidos para hacer check-in" desc="Cargá partidos en el torneo (o mirá los finalizados) para marcar la llegada de los jugadores." />
      ) : (
        <div className="space-y-3">
          {partidos.map((p) => {
            const ladoA = comp.nombresDePareja(torneo, p.pareja_a, p.pareja_a_label);
            const ladoB = comp.nombresDePareja(torneo, p.pareja_b, p.pareja_b_label);
            const todos = [...ladoA, ...ladoB];
            const presentes = todos.filter((n) => comp.checkinDe(p, n)).length;
            const nombreA = p.pareja_a_label && !torneo.parejas.some((x) => x.id === p.pareja_a) ? p.pareja_a_label : (torneo.parejas.find((x) => x.id === p.pareja_a)?.nombre || ladoA.join(" / "));
            const nombreB = p.pareja_b_label && !torneo.parejas.some((x) => x.id === p.pareja_b) ? p.pareja_b_label : (torneo.parejas.find((x) => x.id === p.pareja_b)?.nombre || ladoB.join(" / "));
            const finalizado = p.estado === "finalizado";
            return (
              <Card key={p.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1 font-bold text-slate-300"><Clock size={12} /> {fmtFecha(p.horario)}</span>
                  {p.cancha && <span className="inline-flex items-center gap-1"><MapPin size={12} /> {p.cancha}</span>}
                  {p.ronda && <Pill tono="slate">{p.ronda}</Pill>}
                  {p.estado === "en_juego" && <Pill tono="amber">En juego</Pill>}
                  {finalizado && <Pill tono="lime">Finalizado</Pill>}
                  {p.ausencia && <Pill tono="rose"><AlertTriangle size={11} /> Por ausencia</Pill>}
                  <span className="ml-auto inline-flex items-center gap-1.5 font-bold text-slate-300"><UserCheck size={13} className={presentes === todos.length ? "text-lime-400" : "text-slate-500"} /> {presentes}/{todos.length} en cancha</span>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <Lado equipo="A" nombre={nombreA} jugadores={ladoA} partido={p} torneoId={torneo.id} setData={setData} onAviso={setAviso} deshabilitado={finalizado} />
                  <Lado equipo="B" nombre={nombreB} jugadores={ladoB} partido={p} torneoId={torneo.id} setData={setData} onAviso={setAviso} deshabilitado={finalizado} />
                </div>
                {!finalizado && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-800 pt-3">
                    <button onClick={() => setQrPartido(p.id)} className={btnSecundario}><QrCode size={14} /> QRs del partido</button>
                    <button onClick={() => ausencia(p.id, "a", nombreA)} className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"><UserX size={14} /> Ausencia de {nombreA} → gana {nombreB}</button>
                    <button onClick={() => ausencia(p.id, "b", nombreB)} className="inline-flex items-center gap-2 rounded-full bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"><UserX size={14} /> Ausencia de {nombreB} → gana {nombreA}</button>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={!!qrPartido} onClose={() => setQrPartido(null)} title="QR de check-in del partido" wide>
        {qrPartido && (() => {
          const p = torneo.partidos.find((x) => x.id === qrPartido);
          if (!p) return null;
          const lados = [
            { equipo: "A", nombres: comp.nombresDePareja(torneo, p.pareja_a, p.pareja_a_label) },
            { equipo: "B", nombres: comp.nombresDePareja(torneo, p.pareja_b, p.pareja_b_label) },
          ];
          return (
            <div className="space-y-4">
              <p className="text-sm text-slate-400">Cada jugador tiene su QR. Mostralo en recepción o imprimilo: al escanearlo (o pegar el código en el lector) queda marcada su llegada. Códigos válidos para este partido:</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {lados.map((l) => (
                  <div key={l.equipo} className="space-y-3">
                    <p className="text-xs font-black uppercase tracking-widest text-slate-400">Equipo {l.equipo}</p>
                    {l.nombres.map((n) => {
                      const code = comp.checkinCodigo(torneo.id, p.id, n);
                      const llegada = comp.checkinDe(p, n);
                      return (
                        <div key={n} className="flex items-center gap-3 rounded-2xl bg-slate-950 p-3">
                          <QrImage value={code} size={92} className="rounded-xl bg-white p-1.5" />
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-white">{n}</p>
                            <p className="break-all font-mono2 text-[10px] text-slate-500">{code}</p>
                            {llegada ? <Pill tono="lime"><CheckCircle2 size={11} /> Llegó {new Date(llegada).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}</Pill> : <Pill tono="slate">Pendiente</Pill>}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

function Lado({ equipo, nombre, jugadores, partido, torneoId, setData, onAviso, deshabilitado }: { equipo: "A" | "B"; nombre: string; jugadores: string[]; partido: AppData["torneos"][number]["partidos"][number]; torneoId: string; setData: club.SetData; onAviso: (a: { tipo: "ok" | "error" | "info"; texto: string } | null) => void; deshabilitado: boolean }) {
  return (
    <div className={`rounded-2xl p-3 ${equipo === "A" ? "bg-slate-950/80" : "bg-slate-950/80"}`}>
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Equipo {equipo} · {nombre}</p>
      <ul className="mt-2 space-y-2">
        {jugadores.map((n) => {
          const llegada = comp.checkinDe(partido, n);
          return (
            <li key={n} className="flex items-center gap-2">
              <Avatar nombre={n} size={32} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-white">{n}</p>
                <p className="text-[11px] text-slate-500">{llegada ? `Llegó ${new Date(llegada).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}` : "Sin check-in"}</p>
              </div>
              {llegada ? (
                <button onClick={() => { comp.quitarLlegada(setData, torneoId, partido.id, n); onAviso({ tipo: "info", texto: `Se deshizo el check-in de ${n}.` }); }} disabled={deshabilitado} className="rounded-full bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:bg-slate-700 disabled:opacity-40"><UserX size={12} className="mr-1 inline" /> Deshacer</button>
              ) : (
                <button onClick={() => { comp.marcarLlegada(setData, torneoId, partido.id, n); onAviso({ tipo: "ok", texto: `${n} marcado como presente.` }); }} disabled={deshabilitado} className="rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-lime-300 disabled:opacity-40"><UserCheck size={12} className="mr-1 inline" /> Llegó</button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
