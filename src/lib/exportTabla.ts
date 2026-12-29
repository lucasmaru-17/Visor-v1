import type { ClubConfig, Jugador, Pareja, Torneo } from "./logic";
import { SISTEMA_LABEL, colorPara, iniciales } from "./logic";
import { buscarJugador, nombreDeClave } from "./players";

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function archivoBase(torneo: Torneo) {
  return `${torneo.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "torneo"}-tabla`;
}

export function descargarTablaCSV(torneo: Torneo, tabla: Pareja[]) {
  const filas = [
    ["Posicion", "Pareja", "PJ", "PG", "PP", "Sets a favor", "Sets en contra", "Games a favor", "Games en contra", "Dif. sets", "Dif. games", "Puntos"],
    ...tabla.map((p, i) => [i + 1, p.nombre, p.pj, p.pg, p.pp, p.sets_favor, p.sets_contra, p.games_favor, p.games_contra, p.sets_favor - p.sets_contra, p.games_favor - p.games_contra, p.puntos]),
  ];
  const csv = "\uFEFF" + filas.map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
  descargar(new Blob([csv], { type: "text/csv;charset=utf-8;" }), `${archivoBase(torneo)}.csv`);
}

function cargarImagen(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function dibujarAvatar(ctx: CanvasRenderingContext2D, jugadores: Jugador[], clave: string, x: number, y: number, r: number) {
  const nombre = nombreDeClave(jugadores, clave);
  const foto = buscarJugador(jugadores, clave)?.foto;
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fillStyle = colorPara(nombre);
  ctx.fill();
  ctx.clip();
  const img = foto ? await cargarImagen(foto) : null;
  if (img) {
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, x - r, y - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = "#0b1220";
    ctx.font = `800 ${Math.round(r * 0.8)}px Archivo, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(iniciales(nombre), x, y + 1);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#0b1220";
  ctx.stroke();
}

/** Genera una imagen PNG de la tabla con fotos, lista para compartir. */
export async function descargarTablaPNG(torneo: Torneo, tabla: Pareja[], jugadores: Jugador[], club?: ClubConfig) {
  const ancho = 1200;
  const filaAlto = 76;
  const cabecera = 190;
  const alto = cabecera + 54 + Math.max(1, tabla.length) * filaAlto + 70;
  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const primario = torneo.configuracion.colores?.primario || "#1e3a8a";

  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, ancho, alto);
  const grad = ctx.createLinearGradient(0, 0, ancho, cabecera);
  grad.addColorStop(0, primario);
  grad.addColorStop(1, "#0b1220");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ancho, cabecera);

  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = "700 22px Inter, Arial, sans-serif";
  ctx.fillText(`${club?.titulo || "VISOR"} · ${club?.nombre || ""}`.trim(), 48, 62);
  ctx.font = "900 54px Archivo, Arial, sans-serif";
  ctx.fillText("Tabla de posiciones", 48, 124);
  ctx.font = "600 22px Inter, Arial, sans-serif";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText(`${torneo.nombre} · ${SISTEMA_LABEL[torneo.configuracion.sistema_puntos]}`, 48, 162);

  const columnas: Array<{ t: string; x: number }> = [
    { t: "PJ", x: 700 }, { t: "PG", x: 770 }, { t: "PP", x: 840 }, { t: "SETS", x: 925 }, { t: "GAMES", x: 1025 }, { t: "PTS", x: 1125 },
  ];
  const yCab = cabecera + 36;
  ctx.font = "800 16px Inter, Arial, sans-serif";
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("#", 56, yCab);
  ctx.fillText("PAREJA", 210, yCab);
  ctx.textAlign = "center";
  columnas.forEach((c) => ctx.fillText(c.t, c.x, yCab));

  for (let i = 0; i < tabla.length; i++) {
    const p = tabla[i];
    const y = cabecera + 54 + i * filaAlto;
    const centro = y + filaAlto / 2;
    ctx.fillStyle = i === 0 ? "rgba(163,230,53,0.16)" : i % 2 ? "#0f172a" : "#0b1220";
    ctx.fillRect(32, y + 4, ancho - 64, filaAlto - 8);

    ctx.textAlign = "center";
    ctx.fillStyle = i === 0 ? "#a3e635" : "#1e293b";
    ctx.fillRect(44, centro - 20, 40, 40);
    ctx.fillStyle = i === 0 ? "#0b1220" : "#e2e8f0";
    ctx.font = "900 22px Archivo, Arial, sans-serif";
    ctx.fillText(String(i + 1), 64, centro + 8);

    await dibujarAvatar(ctx, jugadores, p.jugador1, 130, centro, 26);
    await dibujarAvatar(ctx, jugadores, p.jugador2, 172, centro, 26);

    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 24px Inter, Arial, sans-serif";
    let nombre = p.nombre;
    while (ctx.measureText(nombre).width > 440 && nombre.length > 4) nombre = `${nombre.slice(0, -2)}…`;
    ctx.fillText(nombre, 210, centro + 8);

    ctx.textAlign = "center";
    ctx.font = "700 22px Inter, Arial, sans-serif";
    const valores = [String(p.pj), String(p.pg), String(p.pp), `${p.sets_favor}-${p.sets_contra}`, `${p.games_favor}-${p.games_contra}`];
    valores.forEach((v, k) => {
      ctx.fillStyle = k === 1 ? "#a3e635" : k === 2 ? "#fb7185" : "#cbd5e1";
      ctx.fillText(v, columnas[k].x, centro + 8);
    });
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 30px Archivo, Arial, sans-serif";
    ctx.fillText(String(p.puntos), columnas[5].x, centro + 10);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#64748b";
  ctx.font = "500 16px Inter, Arial, sans-serif";
  ctx.fillText(`Generado el ${new Date().toLocaleString("es-AR")} · Desempate: puntos → dif. sets → dif. games`, 48, alto - 28);

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (blob) descargar(blob, `${archivoBase(torneo)}.png`);
      resolve();
    }, "image/png");
  });
}
