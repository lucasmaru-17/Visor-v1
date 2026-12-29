import os from "os";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Devuelve la IP de red (LAN) de la PC donde corre el sistema, para armar los QR. */
export async function GET(request: Request) {
  const interfaces = os.networkInterfaces();
  let ip = "127.0.0.1";
  const candidatos: string[] = [];
  for (const nombre of Object.keys(interfaces)) {
    for (const iface of interfaces[nombre] || []) {
      if (iface.family === "IPv4" && !iface.internal) candidatos.push(iface.address);
    }
  }
  // Preferir rangos típicos de red local (192.168.x.x / 10.x.x.x / 172.16-31.x.x)
  ip =
    candidatos.find((c) => c.startsWith("192.168.")) ||
    candidatos.find((c) => c.startsWith("10.")) ||
    candidatos.find((c) => /^172\.(1[6-9]|2\d|3[01])\./.test(c)) ||
    candidatos[0] ||
    "127.0.0.1";

  const host = request.headers.get("host") || "localhost:3000";
  const puerto = host.split(":")[1] || process.env.PORT || "3000";
  return NextResponse.json({ ip, puerto, url: `http://${ip}:${puerto}` });
}
