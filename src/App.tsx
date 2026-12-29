"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard, Trophy, Users, Layers, Swords, ListOrdered, GitBranch, BarChart3, CalendarDays, CalendarClock,
  Sparkles, Settings, Eye, Menu, X, Radio, ChevronDown, RotateCcw, Info, Medal, Zap, Wallet, ExternalLink,
  Coins, IdCard, History, DatabaseBackup, Search, Bell, Coffee, ChefHat, Star, Dices,
} from "lucide-react";
import type { AppData } from "./lib/logic";
import { normalizarDatos } from "./lib/players";
import { seedData } from "./data/seed";
import { abrirVisorNuevaPestana, VISOR_CHANNEL_NAME, VISOR_STORAGE_KEY } from "./lib/visor";
import { guardarEstadoBackend, obtenerEstadoBackend, type ModoBackend } from "./lib/api";
import { Dashboard, TorneosView, ParejasView, PartidosView, TablaView, BracketView, StatsView, HorariosView, AmistososView, useTorneo } from "./components/views";
import { JugadoresView, RankingView } from "./components/Players";
import ConfigView from "./components/ConfigView";
import CanjesView from "./components/Canjes";
import CarnetView from "./components/Carnet";
import HistoricoView from "./components/Historico";
import DesafiosView from "./components/Desafios";
import GruposView from "./components/Grupos";
import AgendaView from "./components/AgendaView";
import PlanificacionView from "./components/PlanificacionView";
import FormatoView from "./components/FormatoView";
import ResultadosView from "./components/ResultadosView";
import Visor from "./components/Visor";
import ReservasView from "./components/Reservas";
import CajaView from "./components/Caja";
import { CircuitoView, EscaleraView } from "./components/Competicion";
import CheckinView from "./components/Checkin";
import CierreTorneoView from "./components/CierreTorneo";
import { Modal } from "./components/ui";
import CopiaSeguridad from "./components/CopiaSeguridad";
import PaletaComandos, { type ItemPaleta } from "./components/PaletaComandos";
import PedidosView from "./components/Pedidos";
import PedidoPublico from "./components/PedidoPublico";
import PortalJugador from "./components/PortalJugador";
import SorteoView from "./components/Sorteo";
import { cambiarEstadoPedido, lugarCorto, lugarLargo, pedidosAbiertos, pedidosSinLeer, sonarPedido } from "./lib/pedidos";
import { getCanjesConfig } from "./lib/canje";
import { sincronizarCanchas } from "./lib/canchas";
import { DatosContext } from "./lib/contexto";

const KEY = VISOR_STORAGE_KEY;

interface NavItem {
  id: string;
  label: string;
  icon: ReactNode;
  children?: { id: string; label: string }[];
}

const NAV: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={18} /> },
  {
    id: "torneos", label: "Torneos", icon: <Trophy size={18} />,
    children: [
      { id: "cierre", label: "Cierre de torneo" },
    ],
  },
  { id: "jugadores", label: "Jugadores", icon: <Users size={18} /> },
  { id: "ranking", label: "Ranking", icon: <Medal size={18} />, children: [{ id: "circuito", label: "Circuito anual" }] },
  { id: "parejas", label: "Parejas", icon: <Layers size={18} /> },
  { id: "partidos", label: "Partidos", icon: <Swords size={18} />, children: [{ id: "checkin", label: "Check-in con QR" }] },
  { id: "agenda", label: "Agenda", icon: <CalendarDays size={18} /> },
  { id: "planificacion", label: "Planificación", icon: <CalendarClock size={18} /> },
  { id: "formato", label: "Formato", icon: <GitBranch size={18} /> },
  { id: "resultados", label: "Resultados", icon: <BarChart3 size={18} /> },
  { id: "tabla", label: "Tabla", icon: <ListOrdered size={18} /> },
  { id: "bracket", label: "Bracket", icon: <GitBranch size={18} /> },
  { id: "estadisticas", label: "Estadísticas", icon: <BarChart3 size={18} /> },
  { id: "horarios", label: "Horarios", icon: <CalendarDays size={18} /> },
  { id: "amistosos", label: "Amistosos", icon: <Sparkles size={18} /> },
  { id: "desafio", label: "Desafío", icon: <Zap size={18} />, children: [{ id: "escalera", label: "Escalera individual" }, { id: "escalera_parejas", label: "Escalera parejas" }] },
  {
    id: "reservas", label: "Reservas", icon: <CalendarDays size={18} />,
    children: [
      { id: "reservas_canchas", label: "Canchas" },
      { id: "reservas_clases", label: "Clases" },
      { id: "reservas_profes", label: "Profesores" },
      { id: "reservas_falta", label: "Falta uno" },
    ],
  },
  {
    id: "caja", label: "Caja", icon: <Wallet size={18} />,
    children: [
      { id: "caja_ventas", label: "Ventas" },
      { id: "caja_cierre", label: "Cierre diario" },
      { id: "caja_stock", label: "Stock" },
      { id: "caja_cuotas", label: "Cuotas de socios" },
      { id: "caja_reportes", label: "Reportes" },
    ],
  },
  {
    id: "pedidos", label: "Pedidos", icon: <Coffee size={18} />,
    children: [
      { id: "pedidos_armar", label: "Armar pedido" },
      { id: "pedidos_historial", label: "Historial y caja" },
      { id: "pedidos_menu", label: "Página del cliente · QR" },
    ],
  },
  { id: "grupos", label: "Grupos de Pádel", icon: <Wallet size={18} /> },
  { id: "canjes", label: "Canjes", icon: <Coins size={18} /> },
  { id: "sorteo", label: "Sorteo", icon: <Dices size={18} /> },
  { id: "portal", label: "Portal del jugador", icon: <Star size={18} /> },
  { id: "carnet", label: "Carnet", icon: <IdCard size={18} /> },
  { id: "historico", label: "Histórico", icon: <History size={18} /> },
  { id: "config", label: "Configuración", icon: <Settings size={18} /> },
  { id: "backup", label: "Copia de seguridad", icon: <DatabaseBackup size={18} /> },
];

/** Palabras clave para encontrar cada módulo con la paleta de comandos (Ctrl+K). */
const CLAVES: Record<string, string> = {
  dashboard: "inicio resumen hoy club",
  torneos: "crear inscripcion nuevo torneo formato categoria",
  cierre: "podio premios ganador compartir foto",
  jugadores: "padron socio telefono foto categoria carnet ficha logros",
  ranking: "puntos escala posicion medal",
  circuito: "master anual circuito acumulado",
  parejas: "equipos dupla inscriptos horario",
  partidos: "resultados marcador tanteador en vivo cuadro",
  checkin: "qr llegada ausencia ganado wo",
  agenda: "dias horario canchas programacion fixture",
  planificacion: "planificar cruzar horarios canchas",
  formato: "liga zonas eliminatoria americano interclub",
  resultados: "tabla posiciones estadistica exportar csv imprimir",
  tabla: "posiciones zona puntaje",
  bracket: "cuadro cruces eliminatoria ronda final",
  estadisticas: "numeros sets games rendimiento",
  horarios: "cronograma cancha dia hora",
  amistosos: "amistoso practica no puntuable",
  desafio: "carga rapida armar partido whatsapp invitacion pelea",
  escalera: "escalera reto subir posicion ganador individual solo",
  escalera_parejas: "escalera parejas dupla reto subir posicion ganador",
  reservas: "turno cancha seña cobro calendario",
  reservas_clases: "clase alumno cupo pago profesor mes",
  reservas_profes: "profesor hora precio agenda nivel",
  reservas_falta: "falta uno reemplazo sugerencia baja",
  reservas_canchas: "canchas agregar cancha nueva editar desactivar choques superpuestos pisados ocupacion agenda duracion turno",
  caja: "movimiento ingreso gasto dinero plata",
  caja_ventas: "venta cobrar mostrador ticket producto buscador margen ganancia",
  caja_cierre: "cierre diario totales efectivo",
  caja_stock: "stock producto cantina faltante venta",
  caja_cuotas: "cuota socio vencimiento deudor mora",
  caja_reportes: "reporte mes horario mas pedido producto vendido",
  pedidos: "pedido cantina kiosco cancha notificacion campana mesa mostrador para llevar sin cancha cliente pidió",
  pedidos_armar: "tomar cargar pedido mostrador cantina elegir productos",
  pedidos_historial: "historial pedidos entregados cobrados ranking mas pedido recaudacion cantina",
  pedidos_menu: "pagina cliente qr codigo celular escanear cliente pedir link ip red wifi",
  grupos: "grupo padel movimiento puntos",
  canjes: "canje producto premio puntos stock",
  sorteo: "sorteo rifa ruleta bolillero ganador premio numeros participantes animacion tv",
  portal: "portal jugador pagina mi cuenta puntos actividad pizarron tactica jugadas copa medalla",
  carnet: "carnet socio qr imprimir plantilla",
  historico: "cara a cara enfrentamiento comparar rendimiento",
  config: "ajustes logo marca visor tv animacion pelea cartelera fondo",
  backup: "respaldo copia json descargar restaurar exportar importar borrar",
};

const GRUPO_DE: Record<string, string> = {};
for (const n of NAV) for (const c of n.children || []) GRUPO_DE[c.id] = n.id;

const ETIQUETA_DE: Record<string, string> = {};
for (const n of NAV) {
  ETIQUETA_DE[n.id] = n.label;
  for (const c of n.children || []) ETIQUETA_DE[c.id] = `${n.label} · ${c.label}`;
}

const ITEMS_PALETA: ItemPaleta[] = NAV.flatMap((n) => [
  { id: n.id, label: n.label, claves: CLAVES[n.id] },
  ...(n.children || []).map((c) => ({ id: c.id, label: c.label, grupo: n.label, claves: CLAVES[c.id] })),
]);

/** Recupera la última vista desde la URL (#caja_cuotas) para no volver al dashboard al recargar. */
function vistaInicial(): string {
  try {
    const h = window.location.hash.replace(/^#\/?/, "");
    if (h && h !== "visor" && h in ETIQUETA_DE) return h;
  } catch {}
  return "dashboard";
}

function esPestanaVisor() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("visor") === "1" || window.location.hash === "#visor";
  } catch {
    return false;
  }
}

/** Pestaña del menú digital: `?pedido=1&cancha=Cancha+2` (la que abre el cliente con el QR). */
function esPestanaPedido() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("pedido") === "1";
  } catch {
    return false;
  }
}

function canchaDeLaUrl() {
  try {
    return new URLSearchParams(window.location.search).get("cancha") || undefined;
  } catch {
    return undefined;
  }
}

/** Pestaña pública del Portal del jugador: `?portal=1` o `?portal=1&jugador=ID` (la que abre el jugador con el QR). */
function esPestanaPortal() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get("portal") === "1" || params.get("jugador") === "1";
  } catch {
    return false;
  }
}

function jugadorDeLaUrl() {
  try {
    return new URLSearchParams(window.location.search).get("jugador") || undefined;
  } catch {
    return undefined;
  }
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return normalizarDatos(JSON.parse(raw));
  } catch {}
  return normalizarDatos(seedData());
}

export default function App() {
  const [visorTab] = useState(esPestanaVisor);
  const [pedidoTab] = useState(esPestanaPedido);
  const [canchaPedido] = useState(canchaDeLaUrl);
  const [portalTab] = useState(esPestanaPortal);
  const [jugadorPortal] = useState(jugadorDeLaUrl);
  const [data, setData] = useState<AppData>(load);
  const hayDatosLocales = useMemo(() => { try { return !!localStorage.getItem(KEY); } catch { return false; } }, []);
  const [view, setView] = useState(vistaInicial);
  const [paleta, setPaleta] = useState(false);
  const [panalPedidos, setPanalPedidos] = useState(false);
  const [toastPedido, setToastPedido] = useState<{ id: string; lugar: string; total: number; items: string } | null>(null);
  const [toastCanje, setToastCanje] = useState<{ jugador: string; nombre: string; costo: number } | null>(null);
  const canjesPrevios = useRef<number | null>(null);
  const [guardado, setGuardado] = useState<Date | null>(null);
  const [visorOverlay, setVisorOverlay] = useState(false);
  const [backend, setBackend] = useState<ModoBackend>("checking");
  const [sidebar, setSidebar] = useState(false);
  const [info, setInfo] = useState(false);
  const [now, setNow] = useState(new Date());
  const [abiertos, setAbiertos] = useState<string[]>([]);
  const fromExternalRef = useRef(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  /** Marca el momento del último cambio hecho en esta pestaña (para no pisarlo con el backend). */
  const ultimoCambioLocal = useRef(Date.now());
  /** Último cambio recibido de otra pestaña de esta PC: es más nuevo que lo que tenga guardado el servidor. */
  const ultimoSync = useRef(0);
  const pedidosPrevios = useRef<number | null>(null);
  const ultimaCampana = useRef(0);
  const dataRef = useRef<AppData>(null as unknown as AppData);

  // Sincronización en tiempo real entre pestañas (Gestor <-> Visor TV)
  useEffect(() => {
    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      bc = new BroadcastChannel(VISOR_CHANNEL_NAME);
      channelRef.current = bc;
      bc.onmessage = (event) => {
        if (event.data?.tipo === "sync" && event.data.payload) {
          ultimoSync.current = Date.now();
          fromExternalRef.current = true;
          setData(normalizarDatos(event.data.payload as AppData));
        }
      };
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        try {
          fromExternalRef.current = true;
          setData(normalizarDatos(JSON.parse(e.newValue) as AppData));
        } catch {}
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      bc?.close();
      channelRef.current = null;
    };
  }, []);

  // Backend Python (FastAPI): si responde /api/state, se usa como fuente de verdad.
  useEffect(() => {
    let cancelado = false;
    void (async () => {
      const remoto = await obtenerEstadoBackend();
      if (cancelado) return;
      if (remoto) {
        fromExternalRef.current = true;
        setData(normalizarDatos(remoto));
        setBackend("python");
      } else {
        setBackend("local");
      }
    })();
    return () => { cancelado = true; };
  }, []);

  // El Visor TV consulta el backend cada 2 s (y las páginas del cliente cada 15 s, para ver stock y canchas al día).
  useEffect(() => {
    if (!visorTab && !pedidoTab && !portalTab) return;
    let activo = true;
    let leyendo = false;
    const tick = async () => {
      if (leyendo) return;
      leyendo = true;
      const remoto = await obtenerEstadoBackend();
      leyendo = false;
      if (!activo || !remoto) return;
      // Si el Gestor de esta PC acaba de avisar un cambio, el servidor puede no tenerlo todavía: no volver atrás.
      if (Date.now() - ultimoSync.current < 3000) return;
      fromExternalRef.current = true;
      setData(normalizarDatos(remoto));
    };
    void tick();
    const id = window.setInterval(() => void tick(), visorTab ? 2000 : 15000);
    return () => { activo = false; window.clearInterval(id); };
  }, [visorTab, pedidoTab, portalTab]);

  // El Gestor mira el servidor cada 5 s: así entran los pedidos que se mandan desde un celular.
  // Solo SUMA los pedidos que faltan (no reemplaza el estado) para no pisar lo que se esté haciendo acá.
  useEffect(() => {
    if (backend !== "python" || visorTab || pedidoTab || portalTab) return;
    let activo = true;
    const tick = async () => {
      if (Date.now() - ultimoCambioLocal.current < 4000) return;
      const remoto = await obtenerEstadoBackend();
      if (!activo || !remoto) return;
      const conocidos = new Set((dataRef.current.pedidos || []).map((p) => p.id));
      const nuevos = (remoto.pedidos || []).filter((p) => !conocidos.has(p.id));
      const canjesConocidos = new Set(getCanjesConfig(dataRef.current).canjes.map((c) => c.id));
      const canjesNuevos = getCanjesConfig(remoto).canjes.filter((c) => !canjesConocidos.has(c.id));
      if (!nuevos.length && !canjesNuevos.length) return;
      setData((d) => {
        const ids = new Set((d.pedidos || []).map((p) => p.id));
        const faltan = nuevos.filter((p) => !ids.has(p.id));
        const cfg = getCanjesConfig(d);
        const idsCanje = new Set(cfg.canjes.map((c) => c.id));
        const faltanCanjes = canjesNuevos.filter((c) => !idsCanje.has(c.id));
        if (!faltan.length && !faltanCanjes.length) return d;
        return {
          ...d,
          pedidos: faltan.length ? [...faltan, ...(d.pedidos || [])] : d.pedidos,
          canjes_config: faltanCanjes.length ? { ...cfg, canjes: [...faltanCanjes, ...cfg.canjes] } : d.canjes_config,
        };
      });
    };
    const id = window.setInterval(() => void tick(), 5000);
    return () => { activo = false; window.clearInterval(id); };
  }, [backend, visorTab, pedidoTab, portalTab]);

  // Repite la campana si hay un pedido nuevo sin atender (se configura en Pedidos → Página del cliente).
  const recordatorioMin = data.pedidos_config?.recordatorio || 0;
  useEffect(() => {
    if (visorTab || pedidoTab || portalTab || !recordatorioMin) return;
    const id = window.setInterval(() => {
      const pendientes = pedidosSinLeer(dataRef.current).filter((p) => Date.now() - new Date(p.creado).getTime() >= recordatorioMin * 60000);
      if (pendientes.length && Date.now() - ultimaCampana.current >= recordatorioMin * 60000) { sonarPedido(dataRef.current, 1); ultimaCampana.current = Date.now(); }
    }, 20000);
    return () => window.clearInterval(id);
  }, [recordatorioMin, visorTab, pedidoTab, portalTab]);

  // Una sola lista de canchas para todo el club: se corrige y sincroniza después de cada cambio.
  useEffect(() => {
    if (visorTab || pedidoTab || portalTab) return;
    setData((d) => sincronizarCanchas(d));
  }, [data, visorTab, pedidoTab, portalTab]);

  // Campana: suena y aparece el cartel cuando entra un pedido nuevo de una cancha.
  useEffect(() => {
    const nuevos = pedidosSinLeer(data);
    if (pedidosPrevios.current === null) {
      pedidosPrevios.current = nuevos.length;
      return;
    }
    if (nuevos.length > pedidosPrevios.current && !pedidoTab && !visorTab && !portalTab) {
      const p = nuevos[0];
      sonarPedido(data, 2);
      ultimaCampana.current = Date.now();
      setToastPedido({ id: p.id, lugar: lugarLargo(p), total: p.total, items: p.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(", ") });
    }
    pedidosPrevios.current = nuevos.length;
  }, [data, pedidoTab, visorTab]);

  // Aviso de canje: cuando un jugador pide un canje desde el Portal, aparece como los pedidos.
  useEffect(() => {
    const pendientes = getCanjesConfig(data).canjes.filter((c) => c.estado === "pendiente");
    if (canjesPrevios.current === null) {
      canjesPrevios.current = pendientes.length;
      return;
    }
    if (pendientes.length > canjesPrevios.current && !pedidoTab && !visorTab && !portalTab) {
      const c = pendientes[0];
      const jugador = data.jugadores_catalogo.find((j) => j.id === c.jugadorId);
      const nombre = jugador ? `${jugador.nombre} ${jugador.apellido || ""}`.trim() : "Un jugador";
      sonarPedido(data, 2);
      setToastCanje({ jugador: nombre, nombre: c.nombre, costo: c.costo });
    }
    canjesPrevios.current = pendientes.length;
  }, [data, pedidoTab, visorTab]);

  // Guardar y emitir cambios al resto de pestañas (y al backend Python si está disponible)
  useEffect(() => {
    if (visorTab || pedidoTab || portalTab) return;
    if (fromExternalRef.current) {
      fromExternalRef.current = false;
      return;
    }
    ultimoCambioLocal.current = Date.now();
    // El navegador guarda hasta ~5 MB: con audios o videos grandes falla, pero igual hay que avisar a las otras pestañas.
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
    try { channelRef.current?.postMessage({ tipo: "sync", payload: data }); } catch {}
    setGuardado(new Date());
    if (backend !== "python") return;
    const timer = window.setTimeout(() => {
      void guardarEstadoBackend(data).then((ok) => { if (!ok) setBackend("local"); });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [data, visorTab, pedidoTab, portalTab, backend]);

  // Título de la pestaña dinámico con la marca personalizada
  useEffect(() => {
    const titulo = data.club.titulo || "VISOR";
    const subtitulo = data.club.subtitulo || "Torneos de Pádel";
    document.title = visorTab ? `Visor TV · ${titulo}` : `${titulo} · ${subtitulo}`;
  }, [data.club.titulo, data.club.subtitulo, visorTab]);

  // Zoom de la interfaz (Configuración): escala el gestor y el Visor TV.
  // Las páginas públicas (pedido / portal) no heredan el zoom del administrador.
  useEffect(() => {
    const zoom = pedidoTab || portalTab ? 100 : Math.min(200, Math.max(60, Number(data.club.zoom) || 100));
    document.documentElement.style.fontSize = `${(zoom / 100) * 16}px`;
    return () => { document.documentElement.style.fontSize = ""; };
  }, [data.club.zoom, pedidoTab, portalTab]);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Mantener abierto el menú del que depende la vista actual
  useEffect(() => {
    const g = GRUPO_DE[view];
    if (g) setAbiertos((a) => (a.includes(g) ? a : [...a, g]));
  }, [view]);

  // Recordar la vista en la URL: recargar o compartir el link no te devuelve al dashboard
  useEffect(() => {
    if (visorTab || pedidoTab || portalTab) return;
    try {
      const url = new URL(window.location.href);
      if (url.hash !== `#${view}`) {
        url.hash = view;
        window.history.replaceState(null, "", url.toString());
      }
    } catch {}
  }, [view, visorTab]);

  // Ctrl+K / Cmd+K abre la paleta de comandos para saltar a cualquier módulo
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaleta((p) => !p);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  dataRef.current = data;
  const torneo = useTorneo(data);
  const sinLeer = pedidosSinLeer(data);
  const abiertosPedidos = pedidosAbiertos(data);
  const canjesPendientes = getCanjesConfig(data).canjes.filter((c) => c.estado === "pendiente");
  const avisosNuevos = sinLeer.length + canjesPendientes.length;

  const openVisor = () => {
    const win = abrirVisorNuevaPestana(data);
    if (!win) setVisorOverlay(true);
  };

  const go = (v: string) => {
    if (v === "visor") openVisor();
    else {
      setView(v);
      setSidebar(false);
    }
  };

  // Si esta pestaña fue abierta con ?portal=1 (el QR del Portal del jugador), mostrar solo la página del jugador.
  if (portalTab) {
    return (
      <PortalJugador
        data={data}
        setData={setData}
        publico
        jugadorInicial={jugadorPortal && jugadorPortal !== "1" ? jugadorPortal : null}
      />
    );
  }

  // Si esta pestaña fue abierta con ?pedido=1 (el QR de una cancha), mostrar solo el menú digital.
  // "Salir" vuelve a la misma página para pedir otra cosa (no al dashboard del gestor).
  if (pedidoTab) {
    const salir = () => {
      const url = new URL(window.location.href);
      url.searchParams.set("pedido", "1");
      url.hash = "";
      window.location.href = url.toString();
    };
    return (
      <PedidoPublico
        data={data}
        canchaInicial={canchaPedido}
        backend={backend}
        hayDatosLocales={hayDatosLocales}
        onSalir={salir}
      />
    );
  }

  // Si esta pestaña fue abierta como ?visor=1, mostrar directamente el Visor TV fullscreen
  if (visorTab) {
    return (
      <Visor
        data={data}
        torneo={torneo}
        standalone
        onClose={() => {
          window.close();
          const url = new URL(window.location.href);
          url.searchParams.delete("visor");
          url.hash = "";
          window.location.href = url.toString();
        }}
      />
    );
  }

  const tituloMarca = data.club.titulo || "VISOR";
  const subtituloMarca = data.club.subtitulo || "Torneos de Pádel";

  const fallbackSinTorneo = (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8">
      <h2 className="font-display text-2xl font-black text-white">Creá un torneo o cargá los datos demo</h2>
      <p className="mt-2 max-w-xl text-sm text-slate-400">Todavía no hay torneos cargados en la base de datos. Podés crear uno nuevo o cargar los ejemplos completos (Encuentro Damas, Mixto Verano 2026, Liga Caballeros 2026, desafíos, grupos, turnos, clases y caja).</p>
      <div className="mt-5 flex flex-wrap gap-3">
        <button onClick={() => go("torneos")} className="rounded-full bg-lime-400 px-5 py-2.5 text-sm font-black text-slate-950 hover:bg-lime-300">Crear mi primer torneo</button>
        <button onClick={() => go("jugadores")} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700"><Users size={16} /> Cargar jugadores</button>
        <button onClick={() => setData(normalizarDatos(seedData()))} className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-slate-700"><RotateCcw size={16} /> Cargar datos demo</button>
      </div>
    </div>
  );

  const content = useMemo(() => {
    // Vistas que funcionan sin un torneo activo
    switch (view) {
      case "torneos": return <TorneosView data={data} setData={setData} />;
      case "jugadores": return <JugadoresView data={data} setData={setData} torneo={torneo ?? undefined} go={go} />;
      case "ranking": return <RankingView data={data} setData={setData} go={go} />;
      case "circuito": return <CircuitoView data={data} setData={setData} />;
      case "checkin": return <CheckinView data={data} setData={setData} torneo={torneo ?? undefined} />;
      case "cierre": return <CierreTorneoView data={data} setData={setData} torneo={torneo ?? undefined} />;
      case "desafio": return <DesafiosView data={data} setData={setData} />;
      case "escalera": return <EscaleraView data={data} setData={setData} modo="individual" />;
      case "escalera_parejas": return <EscaleraView data={data} setData={setData} modo="parejas" />;
      case "grupos": return <GruposView data={data} setData={setData} />;
      case "historico": return <HistoricoView data={data} />;
      case "canjes": return <CanjesView data={data} setData={setData} />;
      case "sorteo": return <SorteoView data={data} setData={setData} />;
      case "portal": return <PortalJugador data={data} setData={setData} />;
      case "carnet": return <CarnetView data={data} setData={setData} />;
      case "reservas": case "reservas_canchas": case "reservas_clases": case "reservas_profes": case "reservas_falta":
        return <ReservasView data={data} setData={setData} tab={view} go={go} />;
      case "caja": case "caja_ventas": case "caja_cierre": case "caja_stock": case "caja_cuotas": case "caja_reportes":
        return <CajaView data={data} setData={setData} tab={view} go={go} />;
      case "pedidos": case "pedidos_armar": case "pedidos_historial": case "pedidos_menu":
        return <PedidosView data={data} setData={setData} tab={view} go={go} backend={backend} />;
      case "backup":
        return <CopiaSeguridad data={data} setData={setData} backend={backend} />;
      default: break;
    }
    if (!torneo) return fallbackSinTorneo;
    switch (view) {
      case "dashboard": return <Dashboard data={data} torneo={torneo} setData={setData} go={go} />;
      case "parejas": return <ParejasView data={data} setData={setData} torneo={torneo} />;
      case "partidos": return <PartidosView data={data} setData={setData} torneo={torneo} />;
      case "agenda": return <AgendaView key={torneo.id} torneo={torneo} setData={setData} />;
      case "planificacion": return <PlanificacionView key={torneo.id} data={data} torneo={torneo} setData={setData} go={go} />;
      case "formato": return <FormatoView key={torneo.id} torneo={torneo} setData={setData} go={go} />;
      case "resultados": return <ResultadosView key={torneo.id} torneo={torneo} setData={setData} catalogo={data.jugadores_catalogo} />;
      case "tabla": return <TablaView torneo={torneo} data={data} />;
      case "bracket": return <BracketView setData={setData} torneo={torneo} />;
      case "estadisticas": return <StatsView torneo={torneo} />;
      case "horarios": return <HorariosView torneo={torneo} />;
      case "amistosos": return <AmistososView setData={setData} torneo={torneo} />;
      case "config": return <ConfigView data={data} setData={setData} torneo={torneo} onOpenVisor={openVisor} />;
      default: return <Dashboard data={data} torneo={torneo} setData={setData} go={go} />;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, data, torneo, backend]);

  return (
    <DatosContext.Provider value={data}>
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <PaletaComandos open={paleta} onClose={() => setPaleta(false)} onGo={go} items={ITEMS_PALETA} />
      {visorOverlay && torneo && <Visor data={data} torneo={torneo} onClose={() => setVisorOverlay(false)} />}

      <div className="flex">
        {/* Sidebar */}
        <aside className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-[#0b1220] transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${sidebar ? "translate-x-0" : "-translate-x-full"}`}>
          <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
            {data.club.logo ? (
              <img src={data.club.logo} alt={`Logo de ${tituloMarca}`} className="h-12 w-12 shrink-0 rounded-2xl border border-slate-700 bg-slate-950 object-contain p-1" />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-lime-400 font-display text-xl font-black text-slate-950">
                {(tituloMarca.trim()[0] || "V").toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-black leading-none text-white">{tituloMarca}</p>
              <p className="mt-0.5 truncate text-[11px] font-bold uppercase tracking-widest text-slate-500">{subtituloMarca}</p>
            </div>
            <button aria-label="Cerrar menú" className="ml-auto rounded-lg bg-slate-800 p-2 lg:hidden" onClick={() => setSidebar(false)}><X size={18} /></button>
          </div>

          <div className="border-b border-slate-800 px-5 py-4">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Club</p>
            <p className="mt-1 font-display font-bold text-white">{data.club.nombre}</p>
            <p className="text-xs text-slate-500">{data.club.ciudad}</p>
            <div className="mt-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Torneo activo</p>
              <div className="relative mt-1.5">
                <select className="w-full appearance-none rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-9 text-sm font-bold text-white outline-none focus:border-lime-400" value={torneo?.id || ""} onChange={(e) => setData((d) => ({ ...d, torneos: d.torneos.map((t) => ({ ...t, activo: t.id === e.target.value })) }))}>
                  {data.torneos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
                </select>
                <ChevronDown size={16} className="pointer-events-none absolute right-3 top-3.5 text-slate-400" />
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
            {NAV.map((n) => {
              const activo = view === n.id;
              const dentro = !!n.children?.some((c) => c.id === view);
              const abierto = abiertos.includes(n.id) || dentro;
              return (
                <div key={n.id}>
                  <button
                    onClick={() => {
                      if (n.children?.length) setAbiertos((a) => (a.includes(n.id) ? a.filter((x) => x !== n.id) : [...a, n.id]));
                      go(n.id);
                    }}
                    aria-current={activo ? "page" : undefined}
                    aria-expanded={n.children?.length ? abierto : undefined}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-bold transition ${activo ? "bg-lime-400 text-slate-950" : dentro ? "bg-slate-800/70 text-lime-300" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}
                  >
                    {n.icon} <span className="min-w-0 flex-1 truncate text-left">{n.label}</span>
                    {n.id === "partidos" && torneo && torneo.partidos.filter((p) => p.estado === "en_juego").length > 0 && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">EN VIVO</span>}
                    {n.id === "pedidos" && sinLeer.length > 0 && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">{sinLeer.length} NUEVO{sinLeer.length > 1 ? "S" : ""}</span>}
                    {n.children?.length ? <ChevronDown size={14} className={`shrink-0 transition-transform ${abierto ? "rotate-180" : ""}`} /> : null}
                  </button>
                  {n.children?.length && abierto && (
                    <div className="ml-5 mt-0.5 space-y-0.5 border-l border-slate-800 pl-2">
                      {n.children.map((c) => (
                        <button key={c.id} onClick={() => go(c.id)} aria-current={view === c.id ? "page" : undefined} className={`flex w-full items-center rounded-lg px-3 py-2 text-xs font-bold transition ${view === c.id ? "bg-lime-400/15 text-lime-300" : "text-slate-400 hover:bg-slate-800 hover:text-white"}`}>
                          {c.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="space-y-2 border-t border-slate-800 p-4">
            <button onClick={openVisor} className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-sm font-black text-slate-950 hover:bg-slate-200"><Eye size={18} /> Abrir Visor TV <ExternalLink size={14} /></button>
            <div className="flex items-center justify-between rounded-xl bg-slate-950/70 px-3 py-2.5 text-xs" title={backend === "python" ? "Conectado al backend Python (FastAPI) en el puerto 3000. Cada cambio se guarda con PUT /api/state." : "Sin backend Python: los datos se guardan en este navegador (localStorage)."}>
              <span className="inline-flex items-center gap-2 font-bold text-slate-300">
                <Radio size={14} className={backend === "python" ? "text-lime-400 animate-pulse-dot" : backend === "checking" ? "text-slate-500 animate-pulse-dot" : "text-amber-400"} />
                {backend === "python" ? "Python FastAPI" : backend === "checking" ? "Buscando backend…" : "Modo local"}
              </span>
              <span className="font-mono2 text-slate-500">{backend === "python" ? ":3000" : "localStorage"}</span>
            </div>
            <p className="px-1 text-center text-[10px] font-bold uppercase tracking-widest text-slate-500" title="Cada cambio se guarda automáticamente y se sincroniza con el Visor TV y el backend Python.">
              {guardado ? `Guardado ${guardado.toLocaleTimeString("es-AR")}` : "Sin cambios todavía"}
            </p>
            <button onClick={() => setInfo(true)} className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-800 py-2.5 text-xs font-bold text-slate-200 hover:bg-slate-700"><Info size={14} /> Sobre este proyecto</button>
          </div>
        </aside>
        {sidebar && <div className="fixed inset-0 z-30 bg-black/60 lg:hidden" onClick={() => setSidebar(false)} />}

        {/* Main */}
        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-800 bg-[#070b14]/90 px-4 py-3 backdrop-blur sm:px-6">
            <button aria-label="Abrir menú" className="rounded-lg bg-slate-800 p-2.5 lg:hidden" onClick={() => setSidebar(true)}><Menu size={18} /></button>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-black text-white sm:text-lg">{ETIQUETA_DE[view] || "Dashboard"} <span className="hidden text-slate-500 sm:inline">· {torneo?.nombre || "Sin torneo activo"}</span></p>
              <p className="text-[11px] text-slate-500">Gestor del club · turnos, clases, caja, stock, cuotas, torneos y Visor TV</p>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {/* Campana de pedidos: lo que piden desde las canchas */}
              <div className="relative">
                <button
                  onClick={() => setPanalPedidos((p) => !p)}
                  title="Pedidos de las canchas"
                  aria-expanded={panalPedidos}
                  className={`relative inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${avisosNuevos ? "bg-amber-400 text-slate-950 hover:bg-amber-300" : "bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white"}`}
                >
                  <Bell size={14} className={avisosNuevos ? "animate-pulse-dot" : ""} />
                  <span className="hidden sm:block">Avisos</span>
                  {avisosNuevos > 0 && <span className="rounded-full bg-slate-950/80 px-1.5 py-0.5 text-[10px] font-black text-amber-300">{avisosNuevos}</span>}
                </button>
                {panalPedidos && (
                  <div className="fixed right-2 top-16 z-40 w-[min(24rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
                      <p className="font-display text-sm font-black text-white">Pedidos y canjes</p>
                      <button onClick={() => setPanalPedidos(false)} className="rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><X size={14} /></button>
                    </div>
                    <div className="max-h-[60vh] overflow-y-auto p-2">
                      {canjesPendientes.length > 0 && (
                        <div className="mb-2">
                          <p className="px-2 pb-1 text-[10px] font-black uppercase tracking-widest text-violet-300">Canjes del portal ({canjesPendientes.length})</p>
                          {canjesPendientes.map((c) => {
                            const j = data.jugadores_catalogo.find((x) => x.id === c.jugadorId);
                            return (
                              <div key={c.id} className="mb-1.5 rounded-xl border border-violet-500/50 bg-violet-400/10 p-3">
                                <div className="flex items-center gap-2">
                                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-400 text-slate-950"><Coins size={16} /></span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-bold text-white">{j ? `${j.nombre} ${j.apellido || ""}`.trim() : "Jugador"} · {c.costo} pts</p>
                                    <p className="truncate text-[11px] text-slate-400">{c.nombre}</p>
                                  </div>
                                  <button onClick={() => { go("canjes"); setPanalPedidos(false); }} className="shrink-0 text-xs font-bold text-violet-300 hover:underline">Abrir</button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {abiertosPedidos.length === 0 && canjesPendientes.length === 0 && <p className="px-3 py-6 text-center text-sm text-slate-500">No hay pedidos ni canjes pendientes.</p>}
                      {abiertosPedidos.map((p) => (
                        <div key={p.id} className={`mb-1.5 rounded-xl border p-3 ${p.estado === "nuevo" ? "border-amber-500/50 bg-amber-400/10" : "border-slate-800 bg-slate-950"}`}>
                          <div className="flex items-center gap-2">
                            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-lime-400 font-display text-sm font-black text-slate-950">{lugarCorto(p)}</span>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-bold text-white">{lugarLargo(p)} · ${p.total.toLocaleString("es-AR")}</p>
                              <p className="truncate text-[11px] text-slate-400">{p.items.map((i) => `${i.cantidad}× ${i.nombre}`).join(", ")}</p>
                            </div>
                            <button onClick={() => { go("pedidos"); setPanalPedidos(false); }} className="shrink-0 text-xs font-bold text-lime-400 hover:underline">Abrir</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              <button
                onClick={() => setPaleta(true)}
                title="Buscar módulo (Ctrl+K)"
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-3 py-2 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <Search size={14} /> <span className="hidden sm:block">Buscar módulo</span>
                <kbd className="hidden rounded bg-slate-800 px-1.5 py-0.5 font-mono2 text-[10px] font-bold text-slate-400 lg:block">Ctrl K</kbd>
              </button>
              <span className="hidden rounded-full bg-slate-900 px-3 py-1.5 font-mono2 text-xs text-slate-400 md:block">{now.toLocaleTimeString("es-AR")}</span>
              <button onClick={() => { if (confirm("¿Restablecer los datos de ejemplo más los datos demo de turnos, clases y caja?")) { setData(normalizarDatos(seedData())); } }} title="Datos demo" className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"><RotateCcw size={14} /> <span className="hidden sm:inline">Datos demo</span></button>
              <button onClick={openVisor} title="Abrir Visor TV" className="inline-flex items-center gap-1.5 rounded-full bg-lime-400 px-3 py-2 text-xs font-black text-slate-950 hover:bg-lime-300 sm:px-4"><Eye size={14} /> <span className="hidden sm:inline">Visor</span> <ExternalLink size={12} className="hidden sm:inline" /></button>
            </div>
          </header>

          <div className="mx-auto max-w-7xl p-4 sm:p-6">{content}</div>
        </main>
      </div>

      {/* Cartel de nuevo pedido: suena la campana y aparece sobre lo que estés haciendo */}
      {toastPedido && (
        <div className="fixed bottom-5 right-5 z-[70] w-[min(23rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-amber-400/60 bg-slate-900 shadow-2xl">
          <div className="flex items-start gap-3 border-b border-amber-400/30 bg-amber-400/15 px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950"><Coffee size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-black text-amber-200">¡Nuevo pedido · {toastPedido.lugar}!</p>
              <p className="truncate text-xs text-slate-300">{toastPedido.items}</p>
              <p className="mt-0.5 font-mono2 text-xs text-amber-300">${toastPedido.total.toLocaleString("es-AR")}</p>
            </div>
            <button onClick={() => setToastPedido(null)} className="rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><X size={14} /></button>
          </div>
          <div className="flex flex-wrap gap-2 p-3">
            <button onClick={() => { go("pedidos"); setToastPedido(null); }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300">Ver el pedido</button>
            <button onClick={() => { cambiarEstadoPedido(setData, toastPedido.id, "preparando"); setToastPedido(null); }} className="inline-flex items-center justify-center gap-2 rounded-full bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"><ChefHat size={14} /> Preparando</button>
          </div>
        </div>
      )}

      {/* Cartel de nuevo canje del Portal del jugador: igual que los pedidos */}
      {toastCanje && (
        <div className="fixed bottom-5 left-5 z-[70] w-[min(23rem,calc(100vw-2.5rem))] overflow-hidden rounded-2xl border border-violet-400/60 bg-slate-900 shadow-2xl">
          <div className="flex items-start gap-3 border-b border-violet-400/30 bg-violet-400/15 px-4 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-400 text-slate-950"><Coins size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-black text-violet-200">¡Nuevo canje · {toastCanje.jugador}!</p>
              <p className="truncate text-xs text-slate-300">{toastCanje.nombre}</p>
              <p className="mt-0.5 font-mono2 text-xs text-violet-300">{toastCanje.costo} pts</p>
            </div>
            <button onClick={() => setToastCanje(null)} className="rounded-full bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"><X size={14} /></button>
          </div>
          <div className="flex flex-wrap gap-2 p-3">
            <button onClick={() => { go("canjes"); setToastCanje(null); }} className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-lime-400 px-4 py-2.5 text-xs font-black text-slate-950 hover:bg-lime-300">Ver el canje</button>
          </div>
        </div>
      )}

      <Modal open={info} onClose={() => setInfo(false)} title="Sobre este proyecto" wide>
        <div className="space-y-4 text-sm leading-relaxed text-slate-300">
          <p><strong className="text-white">Sistema de gestión para un club de pádel</strong> con dos caras: el <strong className="text-white">Gestor</strong> (administración) y el <strong className="text-white">Visor TV</strong> (pantalla que rota tablas, resultados, desafíos y ranking).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-slate-950 p-4"><p className="font-mono2 text-xs font-bold text-lime-400">Canchas y clases</p><p className="mt-1 text-xs text-slate-400">Reservas: calendario del club con turnos sueltos y fijos semanales. Clases: profesores, alumnos, cupos y pagos del mes. Falta uno: si se baja un jugador, sugiere reemplazos por categoría y posición.</p></div>
            <div className="rounded-2xl bg-slate-950 p-4"><p className="font-mono2 text-xs font-bold text-lime-400">Plata</p><p className="mt-1 text-xs text-slate-400">Caja con ingresos, gastos y cierre diario. Stock con faltantes y descuento automático por venta o canje. Cuotas de socios con vencimientos, deudores y estado visible al escanear el carnet. Reportes de ingresos por mes, horarios más pedidos y productos más vendidos.</p></div>
            <div className="rounded-2xl bg-slate-950 p-4"><p className="font-mono2 text-xs font-bold text-lime-400">Torneos y competencia</p><p className="mt-1 text-xs text-slate-400">Inscripciones con enlace público, horarios y seña. Check-in con QR y partidos dados por ausencia. Americano con parejas rotativas y puntaje individual. Circuito anual con Master. Escalera. Cierre de torneo con podio, premios, fotos e imagen para compartir.</p></div>
            <div className="rounded-2xl bg-slate-950 p-4"><p className="font-mono2 text-xs font-bold text-lime-400">Jugadores y Visor TV</p><p className="mt-1 text-xs text-slate-400">Desafíos con «Armar partido» por nivel e invitaciones por WhatsApp. Cara a cara en el Histórico. Logros en la ficha. Visor TV con cartelera de promos, avisos y sponsors con logo o video, 10 animaciones configurables y puntos 15/30/40/AD en el tanteador en vivo.</p></div>
          </div>
          <p className="text-xs text-slate-500">Probá: cargá un turno en Reservas → cobralo y miralo en Caja → abrí el Visor TV en otra pestaña y verificá que recibe los cambios al instante.</p>
        </div>
      </Modal>
    </div>
    </DatosContext.Provider>
  );
}
