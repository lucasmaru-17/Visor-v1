import type { AppData, CaraCarnet, CarnetDesign, CarnetPlantilla, ElementoCarnet, Jugador, TipoElementoCarnet } from "./logic";
import { nombreCompleto, nombreMostrar, normalizarJugador } from "./players";

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */
export const clonar = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

let contador = 0;
export function nuevoElemento(tipo: TipoElementoCarnet, extra: Partial<ElementoCarnet> = {}): ElementoCarnet {
  contador += 1;
  return { id: `el_${Date.now().toString(36)}_${contador}`, tipo, x: 10, y: 10, w: 30, h: 10, visible: true, ...extra };
}

const oscurecer = (hex: string, factor: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  if (Number.isNaN(n)) return "#0b1220";
  return `rgb(${Math.round(((n >> 16) & 255) * factor)}, ${Math.round(((n >> 8) & 255) * factor)}, ${Math.round((n & 255) * factor)})`;
};

export function resolverColor(valor: string | undefined, design: CarnetDesign, porDefecto: string) {
  if (!valor || valor === "auto") return porDefecto;
  if (valor === "primario") return design.colorPrimario;
  if (valor === "secundario") return design.colorSecundario;
  if (valor === "claro") return "#ffffff";
  if (valor === "oscuro") return "#0b1220";
  if (valor === "tenue") return "rgba(255,255,255,0.55)";
  return valor;
}

export const PALETA_CARNET = [
  { valor: "#ffffff", nombre: "Blanco" },
  { valor: "tenue", nombre: "Blanco tenue" },
  { valor: "secundario", nombre: "Acento" },
  { valor: "primario", nombre: "Principal" },
  { valor: "#0b1220", nombre: "Oscuro" },
  { valor: "#fde047", nombre: "Amarillo" },
  { valor: "#f87171", nombre: "Rojo" },
];

/* ------------------------------------------------------------------ */
/* Plantillas                                                          */
/* ------------------------------------------------------------------ */
type PlantillaIntegrada = { id: string; nombre: string; descripcion: string; design: CarnetDesign };

const BASE_DESIGN: CarnetDesign = {
  colorPrimario: "#0f172a",
  colorSecundario: "#a3e635",
  imagenFondo: null,
  mostrarLogo: true,
  mostrarQR: true,
  mostrarFoto: true,
  mostrarCategoria: true,
  mostrarNumero: true,
  validez: "Temporada 2026",
  reglamento: "Presentar carnet para reservar cancha.\nLos turnos se abonan en recepción o por transferencia.\nEl club no se responsabiliza por objetos perdidos.\nRespetar horarios y compañeros de juego.",
  pieReverso: "Gracias por ser parte del club",
  plantilla: "Clásico",
  caras: { frente: { elementos: [] }, reverso: { elementos: [] } },
};

function frenteClasico(): ElementoCarnet[] {
  return [
    nuevoElemento("barra", { id: "cl_barra", x: 0, y: 0, w: 1.8, h: 100, color: "secundario", radio: 0 }),
    nuevoElemento("logo", { id: "cl_logo", x: 4.5, y: 7, w: 9, h: 15, radio: 22 }),
    nuevoElemento("texto", { id: "cl_titulo", campo: "titulo", x: 15.5, y: 7, w: 46, h: 9, tamano: 5.2, color: "claro", negrita: true, mayusculas: true }),
    nuevoElemento("texto", { id: "cl_sub", texto: "CARNET DE SOCIO", x: 15.5, y: 16.5, w: 46, h: 5, tamano: 3.1, color: "secundario", negrita: true }),
    nuevoElemento("etiqueta", { id: "cl_validez", campo: "validez", x: 66, y: 8.5, w: 29, h: 9, tamano: 3.1, fondo: "#00000055", color: "claro", radio: 30 }),
    nuevoElemento("foto", { id: "cl_foto", x: 5, y: 38, w: 23, h: 54, radio: 12, color: "secundario" }),
    nuevoElemento("texto", { id: "cl_nombre", campo: "nombre", x: 32, y: 38, w: 45, h: 13, tamano: 10.5, color: "claro", negrita: true }),
    nuevoElemento("texto", { id: "cl_completo", campo: "nombreCompleto", x: 32, y: 52, w: 40, h: 6, tamano: 3.4, color: "tenue" }),
    nuevoElemento("etiqueta", { id: "cl_cat", campo: "categoria", x: 32, y: 61, w: 12.5, h: 8.5, tamano: 4, fondo: "secundario", color: "#0b1220", radio: 20 }),
    nuevoElemento("etiqueta", { id: "cl_pos", campo: "posicion", x: 46, y: 61, w: 12.5, h: 8.5, tamano: 4, fondo: "#ffffff22", color: "claro", radio: 20 }),
    nuevoElemento("etiqueta", { id: "cl_gen", campo: "genero", x: 60, y: 61, w: 13, h: 8.5, tamano: 4, fondo: "#ffffff22", color: "claro", radio: 20 }),
    nuevoElemento("texto", { id: "cl_num", campo: "numeroSocio", x: 32, y: 74.5, w: 42, h: 6, tamano: 3.6, color: "claro", negrita: true }),
    nuevoElemento("qr", { id: "cl_qr", x: 79, y: 58, w: 16, h: 28, radio: 10 }),
  ];
}

function reversoClasico(): ElementoCarnet[] {
  return [
    nuevoElemento("barra", { id: "cl_r_barra", x: 0, y: 0, w: 100, h: 3, color: "secundario", radio: 0 }),
    nuevoElemento("texto", { id: "cl_r_club", campo: "club", x: 5, y: 8, w: 60, h: 8, tamano: 5.4, color: "claro", negrita: true }),
    nuevoElemento("texto", { id: "cl_r_titulo", campo: "titulo", x: 60, y: 9, w: 35, h: 6, tamano: 3, color: "secundario", negrita: true, alineacion: "right" }),
    nuevoElemento("texto", { id: "cl_r_lab", texto: "REGLAMENTO", x: 5, y: 19, w: 40, h: 5, tamano: 3.2, color: "secundario", negrita: true }),
    nuevoElemento("texto", { id: "cl_r_reg", campo: "reglamento", x: 5, y: 25, w: 60, h: 54, tamano: 2.9, color: "claro", negrita: false }),
    nuevoElemento("texto", { id: "cl_r_pie", campo: "pie", x: 5, y: 85, w: 60, h: 5, tamano: 2.9, color: "tenue", cursiva: true }),
    nuevoElemento("qr", { id: "cl_r_qr", x: 70, y: 24, w: 15, h: 27, radio: 8 }),
    nuevoElemento("barra", { id: "cl_r_firma", x: 72, y: 75, w: 18, h: 0.5, color: "tenue", radio: 0 }),
    nuevoElemento("texto", { id: "cl_r_firma_txt", texto: "FIRMA DEL SOCIO", x: 68, y: 77, w: 26, h: 4, tamano: 2.3, color: "tenue", alineacion: "center", negrita: false }),
    nuevoElemento("texto", { id: "cl_r_num", campo: "numeroSocio", x: 5, y: 92, w: 90, h: 4.5, tamano: 2.5, color: "tenue", alineacion: "center" }),
  ];
}

export const PLANTILLAS_CARNET: PlantillaIntegrada[] = [
  {
    id: "clasico", nombre: "Clásico", descripcion: "Franja lateral, foto a la izquierda y QR a la derecha.",
    design: { ...clonar(BASE_DESIGN), plantilla: "Clásico", caras: { frente: { elementos: frenteClasico() }, reverso: { elementos: reversoClasico() } } },
  },
  {
    id: "moderno", nombre: "Moderno", descripcion: "Foto grande a la derecha, nombre protagonista y datos en columna.",
    design: {
      ...clonar(BASE_DESIGN),
      colorPrimario: "#1e1b4b", colorSecundario: "#38bdf8", plantilla: "Moderno",
      caras: {
        frente: { elementos: [
          nuevoElemento("barra", { id: "mo_deco", x: 78, y: 0, w: 22, h: 100, color: "secundario", radio: 0 }),
          nuevoElemento("logo", { id: "mo_logo", x: 4, y: 7, w: 8.5, h: 14, radio: 50 }),
          nuevoElemento("texto", { id: "mo_titulo", campo: "titulo", x: 14, y: 8, w: 50, h: 9, tamano: 4.6, color: "claro", negrita: true, mayusculas: true }),
          nuevoElemento("texto", { id: "mo_nombre", campo: "nombre", x: 4, y: 30, w: 70, h: 18, tamano: 13, color: "claro", negrita: true }),
          nuevoElemento("texto", { id: "mo_num", campo: "numeroSocio", x: 4, y: 52, w: 60, h: 6, tamano: 3.6, color: "secundario", negrita: true }),
          nuevoElemento("etiqueta", { id: "mo_cat", campo: "categoria", x: 4, y: 63, w: 14, h: 9, tamano: 4.2, fondo: "secundario", color: "#0b1220", radio: 14 }),
          nuevoElemento("etiqueta", { id: "mo_pos", campo: "posicion", x: 19.5, y: 63, w: 14, h: 9, tamano: 4.2, fondo: "#ffffff22", color: "claro", radio: 14 }),
          nuevoElemento("etiqueta", { id: "mo_gen", campo: "genero", x: 35, y: 63, w: 14, h: 9, tamano: 4.2, fondo: "#ffffff22", color: "claro", radio: 14 }),
          nuevoElemento("texto", { id: "mo_val", campo: "validez", x: 4, y: 82, w: 60, h: 6, tamano: 3.2, color: "tenue" }),
          nuevoElemento("foto", { id: "mo_foto", x: 80.5, y: 15, w: 17, h: 46, radio: 30, color: "claro" }),
          nuevoElemento("qr", { id: "mo_qr", x: 80.5, y: 65, w: 17, h: 29, radio: 8 }),
        ] }, reverso: { elementos: reversoClasico() } },
    },
  },
  {
    id: "neon", nombre: "Neón", descripcion: "Fondo oscuro con acentos fluorescentes y QR destacado.",
    design: {
      ...clonar(BASE_DESIGN),
      colorPrimario: "#111827", colorSecundario: "#f472b6", plantilla: "Neón",
      caras: {
        frente: { elementos: [
          nuevoElemento("barra", { id: "ne_top", x: 0, y: 0, w: 100, h: 1.6, color: "secundario", radio: 0 }),
          nuevoElemento("barra", { id: "ne_bot", x: 0, y: 98.4, w: 100, h: 1.6, color: "secundario", radio: 0 }),
          nuevoElemento("logo", { id: "ne_logo", x: 5, y: 8, w: 8, h: 14, radio: 20 }),
          nuevoElemento("texto", { id: "ne_titulo", campo: "titulo", x: 14.5, y: 9, w: 46, h: 9, tamano: 4.8, color: "secundario", negrita: true, mayusculas: true }),
          nuevoElemento("texto", { id: "ne_nombre", campo: "nombre", x: 5, y: 36, w: 58, h: 20, tamano: 14, color: "claro", negrita: true, mayusculas: true }),
          nuevoElemento("texto", { id: "ne_num", campo: "numeroSocio", x: 5, y: 60, w: 58, h: 6, tamano: 3.8, color: "secundario", negrita: true }),
          nuevoElemento("texto", { id: "ne_sub", texto: "PADEL CLUB · MEMBER", x: 5, y: 88, w: 58, h: 5, tamano: 3, color: "tenue" }),
          nuevoElemento("foto", { id: "ne_foto", x: 66, y: 14, w: 28, h: 58, radio: 18, color: "secundario" }),
          nuevoElemento("qr", { id: "ne_qr", x: 70, y: 74, w: 13, h: 22, radio: 6 }),
          nuevoElemento("etiqueta", { id: "ne_cat", campo: "categoria", x: 84, y: 78, w: 11, h: 14, tamano: 3.6, fondo: "secundario", color: "#0b1220", radio: 30 }),
        ] }, reverso: { elementos: reversoClasico() } },
    },
  },
  {
    id: "minimal", nombre: "Minimal", descripcion: "Sin foto ni adornos: solo nombre, número y QR.",
    design: {
      ...clonar(BASE_DESIGN),
      colorPrimario: "#0b1220", colorSecundario: "#e2e8f0", plantilla: "Minimal",
      caras: {
        frente: { elementos: [
          nuevoElemento("texto", { id: "mi_titulo", campo: "titulo", x: 6, y: 8, w: 60, h: 8, tamano: 4, color: "tenue", negrita: true, mayusculas: true }),
          nuevoElemento("texto", { id: "mi_nombre", campo: "nombre", x: 6, y: 36, w: 62, h: 18, tamano: 12.5, color: "claro", negrita: true }),
          nuevoElemento("barra", { id: "mi_linea", x: 6, y: 58, w: 12, h: 0.8, color: "secundario", radio: 0 }),
          nuevoElemento("texto", { id: "mi_num", campo: "numeroSocio", x: 6, y: 64, w: 60, h: 6, tamano: 3.8, color: "secundario", negrita: true }),
          nuevoElemento("texto", { id: "mi_val", campo: "validez", x: 6, y: 86, w: 60, h: 5, tamano: 3, color: "tenue" }),
          nuevoElemento("qr", { id: "mi_qr", x: 74, y: 62, w: 19, h: 31, radio: 8 }),
        ] }, reverso: { elementos: reversoClasico() } },
    },
  },
];

export function plantillaPorId(id: string): PlantillaIntegrada | undefined {
  return PLANTILLAS_CARNET.find((p) => p.id === id);
}

/** Completa el diseño del carnet (compatible con versiones anteriores sin caras). */
export function normalizarDisenoCarnet(design?: Partial<CarnetDesign> | null): CarnetDesign {
  const base = clonar(PLANTILLAS_CARNET[0].design);
  if (!design) return base;
  const mezcla: CarnetDesign = { ...base, ...design } as CarnetDesign;
  if (!mezcla.caras?.frente?.elementos?.length || !mezcla.caras?.reverso?.elementos?.length) {
    mezcla.caras = {
      frente: { elementos: design.caras?.frente?.elementos?.length ? design.caras.frente.elementos : base.caras!.frente.elementos },
      reverso: { elementos: design.caras?.reverso?.elementos?.length ? design.caras.reverso.elementos : base.caras!.reverso.elementos },
    };
  }
  return mezcla;
}

export function plantillaGuardada(nombre: string, design: CarnetDesign): CarnetPlantilla {
  return { id: `plant_${Date.now().toString(36)}`, nombre: nombre.trim(), creada: new Date().toISOString(), design: { ...clonar(design), plantilla: nombre.trim() } };
}

/* ------------------------------------------------------------------ */
/* Renderizador único (vista previa, PNG e impresión)                  */
/* ------------------------------------------------------------------ */
export interface RecursosCarnet { foto?: HTMLImageElement | null; logo?: HTMLImageElement | null; qr?: HTMLImageElement | null; fondo?: HTMLImageElement | null }

export function valorCampo(el: ElementoCarnet, jugador: Jugador, club: AppData["club"], design: CarnetDesign): string {
  const j = normalizarJugador(jugador);
  const v = (() => {
    switch (el.campo || "texto") {
      case "nombre": return nombreMostrar(j);
      case "nombreCompleto": return j.usarApodo && j.apodo ? nombreCompleto(j) : `${j.genero} · ${j.posicion}`;
      case "apodo": return j.apodo ? `“${j.apodo}”` : "";
      case "categoria": return String(j.categoria || "");
      case "posicion": return String(j.posicion || "");
      case "genero": return String(j.genero || "");
      case "numeroSocio": return `N° SOCIO ${j.numeroSocio || "0000"}`;
      case "club": return club.nombre || "";
      case "titulo": return club.titulo || "VISOR";
      case "subtitulo": return club.subtitulo || "Torneos de Pádel";
      case "validez": return design.validez || "";
      case "nota": return j.carnetNotas || "";
      case "reglamento": return design.reglamento || "";
      case "pie": return design.pieReverso || "";
      default: return el.texto || "";
    }
  })();
  return el.mayusculas ? v.toUpperCase() : v;
}

function rutaRedondeada(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radio = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radio, y);
  ctx.arcTo(x + w, y, x + w, y + h, radio);
  ctx.arcTo(x + w, y + h, x, y + h, radio);
  ctx.arcTo(x, y + h, x, y, radio);
  ctx.arcTo(x, y, x + w, y, radio);
  ctx.closePath();
}

function dibujarImagenCubriendo(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number, espejo = false) {
  const escala = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const ancho = img.naturalWidth * escala;
  const alto = img.naturalHeight * escala;
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  if (espejo) ctx.scale(-1, 1);
  ctx.drawImage(img, -ancho / 2, -alto / 2, ancho, alto);
  ctx.restore();
}

function partirLineas(ctx: CanvasRenderingContext2D, texto: string, anchoMax: number): string[] {
  const salida: string[] = [];
  for (const parrafo of String(texto || "").split("\n")) {
    if (!parrafo.trim()) { salida.push(""); continue; }
    let linea = "";
    for (const palabra of parrafo.split(/\s+/)) {
      const prueba = linea ? `${linea} ${palabra}` : palabra;
      if (ctx.measureText(prueba).width > anchoMax && linea) { salida.push(linea); linea = palabra; }
      else linea = prueba;
    }
    if (linea) salida.push(linea);
  }
  return salida;
}

export interface CajaElemento { x: number; y: number; w: number; h: number }

/** Dibuja una cara completa del carnet. Devuelve las cajas (en px) de cada elemento para la selección. */
export function dibujarCarnet(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  cara: CaraCarnet,
  design: CarnetDesign,
  jugador: Jugador,
  club: AppData["club"],
  rec: RecursosCarnet,
  opciones: { seleccion?: string | null } = {}
): Record<string, CajaElemento> {
  const cajas: Record<string, CajaElemento> = {};
  const j = normalizarJugador(jugador);
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  rutaRedondeada(ctx, 0, 0, W, H, Math.min(W, H) * 0.055);
  ctx.clip();

  // Fondo
  const fondo = ctx.createLinearGradient(0, 0, W, H);
  fondo.addColorStop(0, design.colorPrimario);
  fondo.addColorStop(1, oscurecer(design.colorPrimario, 0.42));
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, W, H);
  if (design.imagenFondo && rec.fondo) {
    ctx.save(); ctx.globalAlpha = 0.4; dibujarImagenCubriendo(ctx, rec.fondo, 0, 0, W, H); ctx.restore();
  }
  const velo = ctx.createLinearGradient(0, 0, W, H);
  velo.addColorStop(0, `${design.colorPrimario}cc`);
  velo.addColorStop(0.55, "rgba(0,0,0,0)");
  velo.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = velo;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = design.colorSecundario;
  ctx.globalAlpha = 0.12;
  ctx.beginPath(); ctx.arc(W * 1.02, H * 0.95, H * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;

  for (const el of cara.elementos) {
    if (el.visible === false) continue;
    const x = (el.x / 100) * W, y = (el.y / 100) * H, w = (el.w / 100) * W, h = (el.h / 100) * H;
    cajas[el.id] = { x, y, w, h };
    const radio = ((el.radio ?? 8) / 100) * Math.min(w, h) * 2;

    if (el.tipo === "barra") {
      ctx.fillStyle = resolverColor(el.color, design, design.colorSecundario);
      rutaRedondeada(ctx, x, y, w, h, Math.min(radio, h / 2)); ctx.fill();
      continue;
    }

    if (el.tipo === "foto" || el.tipo === "qr" || el.tipo === "logo") {
      ctx.save();
      if (el.tipo === "qr") {
        ctx.fillStyle = resolverColor(el.fondo, design, "#ffffff");
        rutaRedondeada(ctx, x, y, w, h, Math.min(w, h) * 0.12); ctx.fill();
        if (rec.qr) {
          const m = Math.min(w, h) * 0.09;
          ctx.drawImage(rec.qr, x + m, y + m, w - m * 2, h - m * 2);
        }
      } else if (el.tipo === "logo") {
        ctx.fillStyle = "rgba(255,255,255,0.94)";
        rutaRedondeada(ctx, x, y, w, h, radio); ctx.fill();
        if (rec.logo) {
          const m = Math.min(w, h) * 0.1;
          const escala = Math.min((w - m * 2) / rec.logo.naturalWidth, (h - m * 2) / rec.logo.naturalHeight);
          const lw = rec.logo.naturalWidth * escala, lh = rec.logo.naturalHeight * escala;
          ctx.drawImage(rec.logo, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh);
        } else {
          ctx.fillStyle = design.colorSecundario;
          ctx.font = `900 ${Math.min(w, h) * 0.55}px Archivo, Arial, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText(String(club.titulo || "V").trim()[0]?.toUpperCase() || "V", x + w / 2, y + h / 2 + 1);
        }
      } else {
        rutaRedondeada(ctx, x, y, w, h, radio); ctx.clip();
        ctx.fillStyle = "rgba(2,6,23,0.45)";
        ctx.fillRect(x, y, w, h);
        if (rec.foto) dibujarImagenCubriendo(ctx, rec.foto, x, y, w, h);
        else {
          ctx.fillStyle = "rgba(255,255,255,0.16)";
          ctx.font = `900 ${Math.min(w, h) * 0.42}px Archivo, Arial, sans-serif`;
          ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillText((j.nombre || "?")[0]?.toUpperCase() || "?", x + w / 2, y + h / 2);
        }
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = resolverColor(el.color, design, design.colorSecundario);
        ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.035);
        rutaRedondeada(ctx, x, y, w, h, radio); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      continue;
    }

    // Texto y etiqueta
    const texto = valorCampo(el, jugador, club, design);
    const tamano = Math.max(6, ((el.tamano ?? 6) / 100) * H);
    const peso = el.negrita === false ? 600 : 800;
    const fuente = `${el.cursiva ? "italic " : ""}${peso} ${tamano}px ${el.campo === "numeroSocio" ? "'JetBrains Mono', " : ""}Archivo, Inter, Arial, sans-serif`;
    const alineacion = el.alineacion || "left";

    if (el.tipo === "etiqueta") {
      ctx.fillStyle = resolverColor(el.fondo, design, "rgba(255,255,255,0.15)");
      rutaRedondeada(ctx, x, y, w, h, radio); ctx.fill();
      ctx.font = fuente;
      ctx.fillStyle = resolverColor(el.color, design, "#0b1220");
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(texto, x + w / 2, y + h / 2 + 1);
      continue;
    }

    const parrafo: string[] = el.campo === "reglamento"
      ? String(texto || "").split("\n").filter((l) => l.trim()).map((l) => `▸  ${l.trim()}`)
      : [texto];
    if (!parrafo.join("").trim()) continue;
    ctx.font = fuente;
    ctx.fillStyle = resolverColor(el.color, design, "#ffffff");
    ctx.textBaseline = "top";
    ctx.textAlign = alineacion;
    const origenX = alineacion === "center" ? x + w / 2 : alineacion === "right" ? x + w : x;
    let cursor = y;
    for (const bloque of parrafo) {
      for (const linea of partirLineas(ctx, bloque, w)) {
        if (cursor > y + h + tamano) break;
        ctx.fillText(linea, origenX, cursor);
        cursor += tamano * 1.18;
      }
      if (el.campo === "reglamento") cursor += tamano * 0.25;
    }
  }

  // Selección (solo en el editor)
  if (opciones.seleccion) {
    const caja = cajas[opciones.seleccion];
    if (caja) {
      ctx.save();
      ctx.strokeStyle = "#a3e635"; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.strokeRect(caja.x - 4, caja.y - 4, caja.w + 8, caja.h + 8);
      ctx.setLineDash([]);
      ctx.fillStyle = "#a3e635";
      ctx.beginPath(); ctx.arc(caja.x + caja.w + 4, caja.y + caja.h + 4, 10, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
  return cajas;
}

export const PROPORCION_CARNET = 85.6 / 54; // CR80

export async function cargarImagen(src?: string | null): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolver) => {
    const img = new Image();
    img.onload = () => resolver(img);
    img.onerror = () => resolver(null);
    img.src = src;
  });
}

/** Genera el PNG de una cara (misma salida que la vista previa). */
export async function renderizarCaraPNG(
  design: CarnetDesign,
  cara: "frente" | "reverso",
  jugador: Jugador,
  club: AppData["club"],
  ancho = 1024,
  recursos?: RecursosCarnet
): Promise<{ dataUrl: string; rec: RecursosCarnet }> {
  const { default: QRCode } = await import("qrcode");
  const j = normalizarJugador(jugador);
  const rec: RecursosCarnet = recursos || {
    foto: await cargarImagen(j.foto),
    logo: await cargarImagen(club.logo),
    fondo: await cargarImagen(design.imagenFondo),
    qr: await cargarImagen(await QRCode.toDataURL(`PADCLUB:${j.id}`, { width: 420, margin: 1, color: { dark: "#0b1220", light: "#ffffff" } })),
  };
  const alto = Math.round(ancho / PROPORCION_CARNET);
  const canvas = document.createElement("canvas");
  canvas.width = ancho; canvas.height = alto;
  const ctx = canvas.getContext("2d")!;
  const caras = normalizarDisenoCarnet(design).caras!;
  dibujarCarnet(ctx, ancho, alto, caras[cara], normalizarDisenoCarnet(design), j, club, rec);
  return { dataUrl: canvas.toDataURL("image/png"), rec };
}

/** Imprime frente y reverso a tamaño real CR80 (85,6 × 54 mm) usando un iframe (no lo bloquean los popups). */
export async function imprimirCarnet(frenteUrl: string, reversoUrl: string) {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Carnet</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: Arial, sans-serif; background: #fff; }
  .hoja { display: flex; flex-direction: column; align-items: center; gap: 10mm; padding-top: 4mm; }
  .tarjeta { width: 85.6mm; height: 54mm; background-size: 100% 100%; background-repeat: no-repeat; outline: 0.25mm dashed #94a3b8; break-inside: avoid; page-break-inside: avoid; }
  .pie { font-size: 8pt; color: #475569; text-align: center; }
</style></head><body>
  <div class="hoja">
    <div class="tarjeta" style="background-image:url('${frenteUrl}')"></div>
    <div class="tarjeta" style="background-image:url('${reversoUrl}')"></div>
    <p class="pie">Imprimir al 100% (sin ajustar a la página). Recortar por la línea punteada.</p>
  </div>
</body></html>`;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.dataset.testid = "carnet-print-frame";
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.open(); doc.write(html); doc.close();
  await new Promise((r) => setTimeout(r, 350));
  try {
    if (!/HeadlessChrome/.test(navigator.userAgent)) {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    }
  } catch {}
  window.setTimeout(() => frame.remove(), 6000);
}
