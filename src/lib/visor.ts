import type { AppData, CategoriaJugador, GeneroJugador, Torneo, VisorConfig, VisorSlideTipo } from "./logic";
import { normalizarCategoria, normalizarGenero } from "./players";
import type { AnimacionVisor } from "./tipos";
import { sorteoEnTV } from "./sorteo";

export const VISOR_STORAGE_KEY = "visor_padel_v1";
export const VISOR_CHANNEL_NAME = "visor_padel_v1_sync";

export interface SlideMeta {
  id: VisorSlideTipo;
  label: string;
  desc: string;
  alcance: "torneo" | "global";
}

export const SLIDE_CATALOGO: SlideMeta[] = [
  { id: "portada", label: "Portada del torneo", desc: "Título, partidos en juego y líder actual", alcance: "torneo" },
  { id: "tabla", label: "Tabla de posiciones", desc: "Clasificación general ordenada por puntos, sets y games", alcance: "torneo" },
  { id: "resultados", label: "Últimos resultados", desc: "Marcadores de partidos finalizados", alcance: "torneo" },
  { id: "proximos", label: "Próximos partidos", desc: "Horarios, canchas y encuentros en juego", alcance: "torneo" },
  { id: "parejas", label: "Parejas del torneo", desc: "Tarjetas con fotos, puntos y rachas", alcance: "torneo" },
  { id: "zonas", label: "Tablas por zona", desc: "Posiciones y clasificados por zona (si el torneo tiene zonas)", alcance: "torneo" },
  { id: "bracket", label: "Cuadro eliminatorio", desc: "Cruces y ganadores del bracket (si el torneo tiene cuadro)", alcance: "torneo" },
  { id: "desafios", label: "Desafíos TV", desc: "Desafíos en vivo o próximos marcados con “Mostrar en TV”", alcance: "global" },
  { id: "ranking", label: "Ranking por categoría", desc: "Tabla individual y ascensos/descensos por categoría", alcance: "global" },
  { id: "cartelera", label: "Cartelera", desc: "Promos, avisos y sponsors con logo o video", alcance: "global" },
  { id: "videos", label: "Videos del club", desc: "Clips y grabaciones de la cancha a pantalla completa", alcance: "global" },
];

/** Animaciones de transición disponibles para la rotación de diapositivas. */
export const ANIMACIONES: { id: AnimacionVisor; label: string }[] = [
  { id: "fundido", label: "Fundido suave" },
  { id: "deslizar", label: "Deslizar lateral" },
  { id: "zoom", label: "Zoom de acercamiento" },
  { id: "cubrir", label: "Cortina (wipe)" },
  { id: "voltear", label: "Voltear 3D" },
  { id: "desenfoque", label: "Desenfoque" },
  { id: "barrido", label: "Barrido" },
  { id: "elevar", label: "Elevar" },
  { id: "rotar", label: "Rotar" },
  { id: "rebote", label: "Rebote" },
];

/** Animaciones/estilos de la pantalla de pelea (partido en juego del Visor TV). */
export const ANIMACIONES_PELEA: { id: string; label: string; desc: string }[] = [
  { id: "clasica", label: "Clásica (pelea)", desc: "La pantalla original: VS en llamas, brasas y golpe de FIGHT!" },
  { id: "fuego", label: "Fuego · Póster", desc: "Fotos a sangre, nombres gigantes a los costados y marcador en un medallón central" },
  { id: "hielo", label: "Hielo · Cristal", desc: "Tarjetas esmeriladas con fotos redondas, marcador limpio y nieve cayendo" },
  { id: "neon", label: "Neón · Arcade", desc: "Números gigantes en contorno neón, games al centro y jugadores en fila abajo" },
  { id: "rayos", label: "Rayos · Transmisión", desc: "Score bug de TV arriba (nombres, sets y puntos) y fotos grandes abajo" },
  { id: "cosmos", label: "Cosmos · Órbita", desc: "Marcador al centro de un planeta y los cuatro jugadores orbitando alrededor" },
  { id: "retro", label: "Retro 80 · Synthwave", desc: "Sol con el marcador encima, equipos a los costados y grilla en perspectiva" },
  { id: "glitch", label: "Glitch · Señal", desc: "Dígitos RGB partidos, ticker con los nombres y miniaturas laterales" },
  { id: "oro", label: "Oro · Gala", desc: "Tarjeta central con marco dorado, retratos circulares y tipografía serif" },
  { id: "torneo", label: "Noche de torneo · Estadio", desc: "Jumbotron arriba con el marcador y los sets, y fotos grandes abajo" },
];

/** Clase CSS del estilo de pelea elegido (por defecto: clasica). */
export function clasePeleaVisor(variante?: string | null) {
  const id = ANIMACIONES_PELEA.some((a) => a.id === variante) ? variante : "clasica";
  return `pelea-${id}`;
}

/** Clase CSS de la animación elegida (por defecto: fundido). */
export function claseAnimacionVisor(animacion?: string | null) {
  const id = ANIMACIONES.some((a) => a.id === animacion) ? animacion : "fundido";
  return `vis-anim-${id}`;
}

export const SLIDE_ENVIVO: SlideMeta = { id: "envivo", label: "Partido en vivo", desc: "Pantalla de pelea con fotos y tanteador en vivo para cada partido en juego", alcance: "torneo" };

/** No rota con las demás: mientras un sorteo está en «Mostrar en TV», ocupa el Visor completo. */
export const SLIDE_SORTEO: SlideMeta = { id: "sorteo", label: "Sorteo", desc: "Toma la pantalla cuando tocás «Mostrar en TV» en el módulo Sorteo", alcance: "global" };

export const SLIDE_META_MAP = Object.fromEntries([...SLIDE_CATALOGO, SLIDE_ENVIVO, SLIDE_SORTEO].map((s) => [s.id, s])) as Record<VisorSlideTipo, SlideMeta>;

/** Tipos de diapositiva a los que se les puede poner un fondo. */
export const SLIDES_CON_FONDO: SlideMeta[] = [SLIDE_ENVIVO, SLIDE_SORTEO, ...SLIDE_CATALOGO];

export interface VisorSlideItem {
  key: string;
  tipo: VisorSlideTipo;
  label: string;
  torneo?: Torneo;
  torneoIndice?: number;
  totalTorneos?: number;
  categoriaRanking?: CategoriaJugador;
  generoRanking?: GeneroJugador;
  partidoId?: string;
  desafioId?: string;
}

export function getVisorConfig(data: AppData): VisorConfig {
  const activo = data.torneos.find((t) => t.activo) || data.torneos[0];
  const cfg = data.visor_config;
  // «sorteo» se guardaba en la rotación en versiones anteriores: ahora toma la pantalla solo.
  const diapositivas = (cfg?.diapositivas || []).filter((d) => d !== "sorteo");
  return {
    alcance: cfg?.alcance || "activo",
    torneosSeleccionados: cfg?.torneosSeleccionados || (activo ? [activo.id] : []),
    diapositivas: diapositivas.length ? diapositivas : ["portada", "desafios", "tabla", "resultados", "proximos", "parejas"],
    categoriasRanking: cfg?.categoriasRanking?.length ? cfg.categoriasRanking : ["3ra", "4ta"],
    generosRanking: cfg?.generosRanking?.length ? cfg.generosRanking : ["Caballero", "Dama"],
    segundos: cfg?.segundos || activo?.configuracion?.segundos_diapositiva || 6,
    mostrarFotos: cfg?.mostrarFotos ?? activo?.configuracion?.mostrar_fotos ?? true,
    mostrarSponsors: cfg?.mostrarSponsors ?? true,
    mostrarReloj: cfg?.mostrarReloj ?? true,
    rotacionAutomatica: cfg?.rotacionAutomatica ?? true,
    mostrarEnVivo: cfg?.mostrarEnVivo ?? true,
    fondos: cfg?.fondos || {},
    // Opciones agregadas: animación de diapositivas, estilo de la pantalla de pelea, cartelera y videos.
    animacion: cfg?.animacion || "fundido",
    animacionPelea: cfg?.animacionPelea || "clasica",
    cartelera: cfg?.cartelera || [],
    videos: cfg?.videos || [],
  };
}

/** Diapositiva única del sorteo que está en la TV, o null si no hay ninguno. La clave cambia en cada tirada para reiniciar la animación. */
export function diapositivaSorteoTV(data: AppData): VisorSlideItem | null {
  const s = sorteoEnTV(data);
  if (!s) return null;
  const tirada = data.sorteo_en_vivo?.sorteoId === s.id ? data.sorteo_en_vivo.iniciado : "espera";
  return { key: `sorteo_${s.id}_${tirada}`, tipo: "sorteo", label: `Sorteo · ${s.nombre}` };
}

export function torneosParaVisor(data: AppData): Torneo[] {
  const cfg = getVisorConfig(data);
  const activo = data.torneos.find((t) => t.activo) || data.torneos[0];
  if (cfg.alcance === "todos") return data.torneos;
  if (cfg.alcance === "seleccionados") {
    const elegidos = data.torneos.filter((t) => cfg.torneosSeleccionados.includes(t.id));
    if (elegidos.length) return elegidos;
  }
  return activo ? [activo] : [];
}

export function construirDiapositivasVisor(data: AppData): VisorSlideItem[] {
  const cfg = getVisorConfig(data);
  const torneos = torneosParaVisor(data);
  const desafiosTV = (data.desafios || []).filter((d) => d.mostrarTV && !d.archivado && (d.estado === "programado" || d.estado === "en_juego"));
  const items: VisorSlideItem[] = [];
  const multiple = torneos.length > 1;

  const pushTorneoSlide = (tipo: VisorSlideTipo, t: Torneo, idx: number) => {
    if (tipo === "zonas" && !t.zonas.length) return;
    if (tipo === "bracket" && !t.bracket) return;
    const baseLabel = SLIDE_META_MAP[tipo]?.label || tipo;
    items.push({
      key: `${t.id}_${tipo}`,
      tipo,
      label: multiple ? `${t.nombre} · ${baseLabel}` : baseLabel,
      torneo: t,
      torneoIndice: idx + 1,
      totalTorneos: torneos.length,
    });
  };

  const pushGlobalSlide = (tipo: VisorSlideTipo) => {
    if (tipo === "desafios") {
      if (!desafiosTV.length && cfg.diapositivas.length > 1) return;
      items.push({ key: "global_desafios", tipo: "desafios", label: "Desafíos TV" });
    } else if (tipo === "ranking") {
      // Una diapositiva por rama (caballeros / damas) y categoría; las que no tienen jugadores no se muestran.
      for (const genero of cfg.generosRanking || ["Caballero", "Dama"]) {
        for (const cat of cfg.categoriasRanking) {
          const hayJugadores = (data.jugadores_catalogo || []).some((j) => normalizarCategoria(j.categoria) === cat && normalizarGenero(j.genero) === genero);
          if (!hayJugadores) continue;
          items.push({
            key: `global_ranking_${genero}_${cat}`,
            tipo: "ranking",
            label: `Ranking ${genero === "Caballero" ? "Caballeros" : "Damas"} ${cat}`,
            categoriaRanking: cat,
            generoRanking: genero,
          });
        }
      }
    } else if (tipo === "cartelera") {
      const carteles = (cfg.cartelera || []).filter((c) => c.activo);
      if (!carteles.length && cfg.diapositivas.length > 1) return;
      items.push({ key: "global_cartelera", tipo: "cartelera", label: "Cartelera" });
    } else if (tipo === "videos") {
      const videos = (cfg.videos || []).filter((v) => v.activo && v.video);
      if (!videos.length && cfg.diapositivas.length > 1) return;
      items.push({ key: "global_videos", tipo: "videos", label: "Videos del club" });
    }
  };

  // Partidos en juego (pantalla de pelea): se insertan justo después de la portada de su torneo.
  const desafiosEnVivo = (data.desafios || []).filter((d) => d.mostrarTV && !d.archivado && d.estado === "en_juego");
  let desafiosInsertados = false;
  const envivoDe = (t: Torneo, idx: number): VisorSlideItem[] => {
    if (cfg.mostrarEnVivo === false) return [];
    const lista: VisorSlideItem[] = t.partidos
      .filter((p) => p.estado === "en_juego" && p.pareja_a && p.pareja_b)
      .map((p) => {
        const nombre = (id: string) => t.parejas.find((x) => x.id === id)?.nombre || id;
        return {
          key: `${t.id}_envivo_${p.id}`,
          tipo: "envivo" as VisorSlideTipo,
          label: `En vivo · ${nombre(p.pareja_a)} vs ${nombre(p.pareja_b)}`,
          torneo: t,
          torneoIndice: idx + 1,
          totalTorneos: torneos.length,
          partidoId: p.id,
        };
      });
    if (!desafiosInsertados) {
      desafiosInsertados = true;
      desafiosEnVivo.forEach((d) => lista.push({ key: `desafio_envivo_${d.id}`, tipo: "envivo", label: `Desafío en vivo · ${d.parejaA} vs ${d.parejaB}`, desafioId: d.id }));
    }
    return lista;
  };

  const bloqueTorneo = (t: Torneo, idx: number, tipos: VisorSlideTipo[]) => {
    const vivos = envivoDe(t, idx);
    let insertado = false;
    const inicio = items.length;
    for (const tipo of tipos) {
      const meta = SLIDE_META_MAP[tipo];
      if (!meta || tipo === "envivo") continue;
      if (meta.alcance === "torneo") {
        pushTorneoSlide(tipo, t, idx);
        if (tipo === "portada" && !insertado) {
          items.push(...vivos);
          insertado = true;
        }
      } else {
        pushGlobalSlide(tipo);
      }
    }
    if (!insertado) items.splice(inicio, 0, ...vivos);
  };

  if (torneos.length <= 1) {
    const unico = torneos[0];
    if (unico) bloqueTorneo(unico, 0, cfg.diapositivas);
    else cfg.diapositivas.forEach((tipo) => SLIDE_META_MAP[tipo]?.alcance === "global" && pushGlobalSlide(tipo));
  } else {
    const slidesTorneo = cfg.diapositivas.filter((s) => SLIDE_META_MAP[s]?.alcance === "torneo");
    const slidesGlobales = cfg.diapositivas.filter((s) => SLIDE_META_MAP[s]?.alcance === "global");
    torneos.forEach((t, idx) => bloqueTorneo(t, idx, slidesTorneo));
    slidesGlobales.forEach((tipo) => pushGlobalSlide(tipo));
  }
  if (!desafiosInsertados && cfg.mostrarEnVivo !== false) {
    desafiosEnVivo.forEach((d) => items.unshift({ key: `desafio_envivo_${d.id}`, tipo: "envivo", label: `Desafío en vivo · ${d.parejaA} vs ${d.parejaB}`, desafioId: d.id }));
  }

  if (!items.length) {
    const fallback = torneos[0] || data.torneos[0];
    items.push({
      key: fallback ? `${fallback.id}_portada` : "empty_portada",
      tipo: "portada",
      label: fallback ? fallback.nombre : "Portada",
      torneo: fallback,
      torneoIndice: 1,
      totalTorneos: fallback ? 1 : 0,
    });
  }

  return items;
}

export function urlVisorNuevaPestana(): string {
  const url = new URL(window.location.href);
  url.searchParams.set("visor", "1");
  url.hash = "";
  return url.toString();
}

export function abrirVisorNuevaPestana(data: AppData): Window | null {
  try {
    localStorage.setItem(VISOR_STORAGE_KEY, JSON.stringify(data));
  } catch {}
  return window.open(urlVisorNuevaPestana(), "_blank");
}
