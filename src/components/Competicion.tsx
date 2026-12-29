import { useMemo, useState } from "react";
import { Trophy, Medal, Plus, Trash2, Swords, CheckCircle2, Save, ArrowUp, Users, Crown } from "lucide-react";
import type { AppData } from "../lib/logic";
import { uid } from "../lib/logic";
import { nombreCompleto } from "../lib/players";
import type { EscaleraConfig, RetoEscalera } from "../lib/tipos";
import { Avatar, Card, Empty, inputCls } from "./ui";
import { Aviso, Campo, PageHeader, Pill, btnPrimario, btnSecundario } from "./comunes";
import * as comp from "../lib/competicion";
import * as club from "../lib/club";

type Props = { data: AppData; setData: club.SetData };

/* ------------------------------------------------------------------ */
/* CIRCUITO ANUAL (Ranking → Circuito)                                  */
/* ------------------------------------------------------------------ */
export function CircuitoView({ data, setData }: Props) {
  const cfg = comp.circuitoConfig(data);
  const [nombre, setNombre] = useState(cfg.nombre);
  const [temporada, setTemporada] = useState(String(cfg.temporada));
  const [torneoIds, setTorneoIds] = useState<string[]>(cfg.torneoIds);
  const [puntos, setPuntos] = useState(cfg.puntosPorPuesto.join(", "));
  const [clasificados, setClasificados] = useState(String(cfg.clasificadosMaster));
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);

  const activa = useMemo(() => ({
    nombre: nombre.trim() || "Circuito Anual",
    temporada: Number(temporada) || new Date().getFullYear(),
    torneoIds,
    puntosPorPuesto: puntos.split(",").map((n) => Number(n.trim())).filter((n) => Number.isFinite(n) && n >= 0),
    clasificadosMaster: Math.max(1, Number(clasificados) || 8),
  }), [nombre, temporada, torneoIds, puntos, clasificados]);
  const filas = useMemo(() => comp.tablaCircuito(data, activa), [data, activa]);
  const clasificadosFilas = filas.filter((f) => f.clasificado);

  const guardar = () => {
    setData((d) => ({ ...d, circuito: activa }));
    setAviso({ tipo: "ok", texto: `Circuito «${activa.nombre} ${activa.temporada}» guardado con ${torneoIds.length} torneo${torneoIds.length === 1 ? "" : "s"}.` });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Trophy className="text-lime-400" size={25} />}
        titulo="Circuito anual"
        descripcion="Suma los puntos de varios torneos de la temporada y clasifica a los mejores al Master final. Los puntos se reparten según el puesto de cada pareja en cada torneo del circuito."
      >
        <button onClick={guardar} className={btnPrimario}><Save size={15} /> Guardar circuito</button>
      </PageHeader>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
            <div>
              <h3 className="font-display text-lg font-black text-white">{activa.nombre} {activa.temporada}</h3>
              <p className="text-xs text-slate-400">Clasifican los primeros {activa.clasificadosMaster} al Master final</p>
            </div>
            <Pill tono="lime"><Crown size={12} /> {clasificadosFilas.length} clasificado{clasificadosFilas.length === 1 ? "" : "s"}</Pill>
          </div>
          {filas.length === 0 ? (
            <div className="p-8"><Empty icon={<Trophy size={28} />} title="Sin puntos todavía" desc="Elegí los torneos del circuito y cargá resultados finalizados para ver la tabla anual." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead><tr className="bg-slate-950 text-left text-[11px] uppercase tracking-wider text-slate-400"><th className="px-4 py-3">#</th><th className="px-4 py-3">Jugador</th><th className="px-4 py-3">Torneos</th><th className="px-4 py-3 text-right">Puntos</th></tr></thead>
                <tbody>
                  {filas.map((f) => (
                    <tr key={f.clave} className={`border-t border-slate-800 ${f.clasificado ? "bg-lime-400/5" : ""}`}>
                      <td className="px-4 py-3"><span className={`flex h-8 w-8 items-center justify-center rounded-lg font-display font-black ${f.posicion === 1 ? "bg-lime-400 text-slate-950" : f.clasificado ? "bg-lime-400/20 text-lime-300" : "bg-slate-800 text-slate-300"}`}>{f.posicion}</span></td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar nombre={f.nombre} foto={f.jugador?.foto} size={36} />
                          <div>
                            <p className="font-bold text-white">{f.nombre}</p>
                            {f.clasificado && <span className="text-[10px] font-black uppercase tracking-wider text-lime-400">Clasificado al Master</span>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {f.torneos.map((t) => <span key={t.torneo} className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300" title={`Puesto ${t.puesto}`}>{t.torneo} · #{t.puesto} <span className="text-lime-400">+{t.puntos}</span></span>)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-display text-xl font-black text-white">{f.puntos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Configuración del circuito</h3>
            <div className="mt-4 space-y-3">
              <Campo label="Nombre"><input value={nombre} onChange={(e) => setNombre(e.target.value)} className={inputCls} /></Campo>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Temporada"><input type="number" value={temporada} onChange={(e) => setTemporada(e.target.value)} className={inputCls} /></Campo>
                <Campo label="Clasifican al Master"><input type="number" min={1} value={clasificados} onChange={(e) => setClasificados(e.target.value)} className={inputCls} /></Campo>
              </div>
              <Campo label="Puntos por puesto (1°, 2°, 3°…)"><input value={puntos} onChange={(e) => setPuntos(e.target.value)} placeholder="100, 70, 50, 35, 25…" className={inputCls} /></Campo>
              <p className="-mt-1 text-[11px] text-slate-500">El primer valor es para el campeón, el segundo para el subcampeón y así sucesivamente. Las parejas que queden fuera de la lista no suman.</p>
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Torneos que suman puntos</p>
                <div className="space-y-2">
                  {data.torneos.length === 0 && <p className="text-xs text-slate-500">No hay torneos cargados.</p>}
                  {data.torneos.map((t) => (
                    <label key={t.id} className="flex items-center gap-2 rounded-xl bg-slate-950 px-3 py-2 text-sm font-bold text-slate-200">
                      <input type="checkbox" checked={torneoIds.includes(t.id)} onChange={(e) => setTorneoIds((ids) => e.target.checked ? [...new Set([...ids, t.id])] : ids.filter((x) => x !== t.id))} className="h-4 w-4 accent-lime-400" />
                      <span className="min-w-0 flex-1 truncate">{t.nombre}</span>
                      <span className="text-[10px] font-bold uppercase text-slate-500">{t.formato.replace(/_/g, " ")}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => setTorneoIds(data.torneos.map((t) => t.id))} className={btnSecundario}>Todos los torneos</button>
                <button onClick={() => setTorneoIds([])} className={btnSecundario}>Ninguno</button>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="flex items-center gap-2 font-display font-bold text-white"><Medal size={17} className="text-amber-400" /> Master final</h3>
            {clasificadosFilas.length === 0 ? <p className="mt-2 text-sm text-slate-400">Cuando haya puntos suficientes se listan acá los clasificados al Master.</p> : (
              <ol className="mt-3 space-y-2">
                {clasificadosFilas.map((f) => <li key={f.clave} className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-sm"><span className="w-6 font-display font-black text-lime-400">{f.posicion}°</span><span className="min-w-0 flex-1 truncate font-bold text-white">{f.nombre}</span><span className="text-xs font-bold text-slate-400">{f.puntos} pts</span></li>)}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ESCALERA (Desafío → Escalera)                                        */
/* ------------------------------------------------------------------ */
export function EscaleraView({ data, setData, modo = "individual" }: Props & { modo?: "individual" | "parejas" }) {
  const esParejas = modo === "parejas";
  const cfg = esParejas ? comp.escaleraParejasDe(data) : comp.escaleraDe(data);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error" | "info"; texto: string } | null>(null);
  const [nuevo, setNuevo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [salto, setSalto] = useState(String(cfg.maxSalto));
  const [retos, setRetos] = useState<Record<string, string>>({});
  const catalogo = data.jugadores_catalogo;
  const parejasClub = useMemo(() => comp.parejasDelClub(data), [data]);
  const nombre = (clave: string) => (esParejas ? comp.etiquetaParejaEscalera(data, clave) : comp.etiquetaJugador(data, clave));
  const bus = busqueda.trim().toLowerCase();
  const disponibles = esParejas
    ? parejasClub.filter((p) => !cfg.orden.includes(p.id) && (!bus || `${p.nombre} ${p.torneo}`.toLowerCase().includes(bus)))
    : catalogo.filter((j) => !cfg.orden.some((o) => comp.claveEsJugador(data, o, j.id)) && (!bus || nombreCompleto(j).toLowerCase().includes(bus)));

  const guardar = (nueva: EscaleraConfig, mensaje?: string, tipo: "ok" | "error" | "info" = "ok") => {
    setData((d) => (esParejas ? { ...d, escalera_parejas: nueva } : { ...d, escalera: nueva }));
    if (mensaje) setAviso({ tipo, texto: mensaje });
  };
  const agregar = (clave: string, nombreVisible: string) => {
    if (!clave) return;
    guardar({ ...cfg, orden: [...cfg.orden, clave] }, `${nombreVisible} entró al final de la escalera.`);
    setNuevo("");
  };
  const quitar = (clave: string) => {
    if (!confirm(`¿Sacar a ${nombre(clave)} de la escalera?`)) return;
    guardar({ ...cfg, orden: cfg.orden.filter((o) => o !== clave) }, `${nombre(clave)} salió de la escalera.`);
  };
  const crearReto = (retador: string) => {
    const retado = retos[retador];
    if (!retado) return;
    if (!comp.puedeRetar(cfg, retador, retado)) return setAviso({ tipo: "error", texto: `Solo se puede retar hasta ${Math.max(1, cfg.maxSalto)} puesto${cfg.maxSalto === 1 ? "" : "s"} por arriba.` });
    if (cfg.retos.some((r) => r.estado === "pendiente" && (r.retador === retador || r.retado === retador))) return setAviso({ tipo: "error", texto: `${nombre(retador)} ya tiene un desafío pendiente en la escalera.` });
    const reto: RetoEscalera = { id: uid("reto"), retador, retado, fecha: club.hoyISO(), estado: "pendiente" };
    guardar({ ...cfg, retos: [reto, ...cfg.retos] }, `Desafío creado: ${nombre(retador)} reta a ${nombre(retado)}.`, "info");
  };
  const resolver = (reto: RetoEscalera, ganador: string) => {
    const { cfg: nueva, mensaje } = comp.resolverReto(cfg, reto, ganador);
    guardar(nueva, mensaje);
  };
  const cancelarReto = (reto: RetoEscalera) => guardar({ ...cfg, retos: cfg.retos.map((r) => (r.id === reto.id ? { ...r, estado: "cancelado" as const } : r)) }, "Desafío cancelado.");
  const pendientes = cfg.retos.filter((r) => r.estado === "pendiente");
  const historial = cfg.retos.filter((r) => r.estado !== "pendiente").slice(0, 12);

  return (
    <div className="space-y-5">
      <PageHeader
        icono={<Swords className="text-lime-400" size={25} />}
        titulo={esParejas ? "Escalera de parejas" : "Escalera individual"}
        descripcion={esParejas
          ? "La misma escalera pero con parejas: cada pareja puede retar a otra de más arriba (hasta el salto permitido). Si la retadora gana, toma su lugar."
          : "Cada jugador puede retar a alguien de más arriba (hasta el salto permitido). Si el retador gana, toma el lugar del retado y el resto baja un puesto. Ideal para el día a día del club."}
      >
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold uppercase tracking-wider text-slate-400" htmlFor="esc-salto">Salto máximo</label>
          <input id="esc-salto" type="number" min={1} max={10} value={salto} onChange={(e) => setSalto(e.target.value)} className={`${inputCls} w-20`} />
          <button onClick={() => guardar({ ...cfg, maxSalto: Math.max(1, Number(salto) || 1) }, `Salto máximo: ${Math.max(1, Number(salto) || 1)} puesto(s).`)} className={btnSecundario}>Aplicar</button>
        </div>
      </PageHeader>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 p-4">
            <h3 className="flex items-center gap-2 font-display text-lg font-black text-white"><ArrowUp size={18} className="text-lime-400" /> Tabla de la escalera</h3>
            <span className="text-xs text-slate-500">{cfg.orden.length} {esParejas ? "parejas" : "jugadores"} · {pendientes.length} desafío{pendientes.length === 1 ? "" : "s"} pendiente{pendientes.length === 1 ? "" : "s"}</span>
          </div>
          {cfg.orden.length === 0 ? (
            <div className="p-8"><Empty icon={<Swords size={28} />} title="La escalera está vacía" desc={esParejas ? "Agregá parejas en el orden que quieras (la primera es la reina de la cancha) o cargá todas las parejas del club de una vez." : "Agregá jugadores en el orden que quieras (el primero es el rey de la cancha) o cargá todo el padrón de una vez."} action={<button onClick={() => esParejas ? guardar({ ...cfg, orden: parejasClub.map((p) => p.id) }, "Se cargaron todas las parejas del club al final de la escalera.") : guardar({ ...cfg, orden: catalogo.map((j) => j.id) }, "Se cargaron todos los jugadores del padrón al final de la escalera.")} className={btnPrimario}><Users size={14} /> {esParejas ? "Cargar todas las parejas" : "Cargar todo el padrón"}</button>} /></div>
          ) : (
            <ul className="divide-y divide-slate-800">
              {cfg.orden.map((clave, i) => {
                const j = esParejas ? undefined : catalogo.find((x) => comp.claveEsJugador(data, clave, x.id));
                const pareja = esParejas ? parejasClub.find((p) => p.id === clave) : undefined;
                const arriba = cfg.orden.slice(Math.max(0, i - Math.max(1, cfg.maxSalto)), i);
                const retoPendiente = pendientes.find((r) => r.retador === clave || r.retado === clave);
                return (
                  <li key={clave} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-base font-black ${i === 0 ? "bg-amber-400 text-slate-950" : i < 3 ? "bg-lime-400/20 text-lime-300" : "bg-slate-800 text-slate-300"}`} title={i === 0 ? "Rey de la cancha" : `Puesto ${i + 1}`}>{i === 0 ? <Crown size={16} /> : i + 1}</span>
                    {esParejas ? <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-400/20 text-sky-300"><Users size={17} /></span> : <Avatar nombre={nombre(clave)} foto={j?.foto} size={36} />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-bold text-white">{nombre(clave)}</p>
                      <p className="truncate text-xs text-slate-400">{esParejas ? (pareja ? `Del torneo ${pareja.torneo}` : "Pareja") : `${j?.categoria || "sin categoría"} · ${j?.posicion || "sin posición"}`}</p>
                    </div>
                    {retoPendiente && <Pill tono="amber">Desafío {retoPendiente.retador === clave ? "enviado" : "recibido"}</Pill>}
                    <div className="flex items-center gap-2">
                      {i > 0 && (
                        <>
                          <select aria-label={`Retar desde ${nombre(clave)}`} value={retos[clave] || ""} onChange={(e) => setRetos((r) => ({ ...r, [clave]: e.target.value }))} className={`${inputCls} w-auto max-w-[180px] py-2 text-xs`} disabled={!!retoPendiente}>
                            <option value="">Retar a…</option>
                            {arriba.map((r) => <option key={r} value={r}>{nombre(r)}</option>)}
                          </select>
                          <button onClick={() => crearReto(clave)} disabled={!retos[clave] || !!retoPendiente} className={btnSecundario}><Swords size={13} /> Retar</button>
                        </>
                      )}
                      <button aria-label={`Quitar a ${nombre(clave)} de la escalera`} onClick={() => quitar(clave)} className="rounded-lg bg-slate-800 p-2 text-rose-300 hover:bg-rose-500/20"><Trash2 size={13} /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-display font-bold text-white">{esParejas ? "Sumar pareja a la escalera" : "Sumar jugador a la escalera"}</h3>
            <div className="mt-3">
              <input
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder={esParejas ? "Buscar pareja…" : "Buscar jugador…"}
                aria-label={esParejas ? "Buscar pareja" : "Buscar jugador"}
                className={`${inputCls} w-full`}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <select aria-label={esParejas ? "Pareja para la escalera" : "Jugador para la escalera"} value={nuevo} onChange={(e) => setNuevo(e.target.value)} className={`${inputCls} min-w-0 flex-1`}>
                <option value="">{esParejas ? "Elegir pareja…" : "Elegir jugador…"}</option>
                {esParejas
                  ? (disponibles as { id: string; nombre: string; torneo: string }[]).map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.torneo}</option>)
                  : (disponibles as typeof catalogo).map((j) => <option key={j.id} value={j.id}>{nombreCompleto(j)} · {j.categoria || "sin cat."}</option>)}
              </select>
              <button onClick={() => { agregar(nuevo, nuevo ? nombre(nuevo) : ""); setBusqueda(""); }} disabled={!nuevo} className={btnPrimario}><Plus size={14} /> Agregar</button>
            </div>
            <p className="mt-2 text-[11px] text-slate-500">Los nuevos entran en el último puesto. Podés cambiarlos de lugar quitándolos y volviéndolos a agregar.</p>
          </Card>

          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Desafíos pendientes</h3>
            {pendientes.length === 0 && <p className="mt-2 text-sm text-slate-400">No hay desafíos de escalera pendientes.</p>}
            <ul className="mt-3 space-y-2">
              {pendientes.map((r) => (
                <li key={r.id} className="rounded-2xl bg-slate-950 p-3">
                  <p className="text-sm font-bold text-white">{nombre(r.retador)} <span className="text-slate-500">reta a</span> {nombre(r.retado)}</p>
                  <p className="text-[11px] text-slate-500">Creado el {club.fechaCorta(r.fecha)}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button onClick={() => resolver(r, r.retador)} className="rounded-full bg-lime-400 px-3 py-1.5 text-[11px] font-black text-slate-950 hover:bg-lime-300"><CheckCircle2 size={12} className="mr-1 inline" /> Ganó {nombre(r.retador).split(" ")[0]}</button>
                    <button onClick={() => resolver(r, r.retado)} className={btnSecundario}>Ganó {nombre(r.retado).split(" ")[0]}</button>
                    <button onClick={() => cancelarReto(r)} className="rounded-full bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/20">Cancelar</button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <h3 className="font-display font-bold text-white">Historial de la escalera</h3>
            {historial.length === 0 && <p className="mt-2 text-sm text-slate-400">Todavía no se jugó ningún desafío de escalera.</p>}
            <ul className="mt-3 space-y-2">
              {historial.map((r) => (
                <li key={r.id} className="flex items-center gap-2 rounded-xl bg-slate-950/70 px-3 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate text-slate-300">{nombre(r.retador)} vs {nombre(r.retado)}</span>
                  <span className={`font-bold ${r.estado === "cancelado" ? "text-slate-500" : "text-lime-300"}`}>{r.estado === "cancelado" ? "Cancelado" : `Ganó ${nombre(r.ganador || "")}`}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
