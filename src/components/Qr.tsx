import { useEffect, useState } from "react";
import QRCode from "qrcode";

/** Imagen QR generada en el navegador (funciona sin conexión). */
export function QrImage({ value, size = 120, className = "", dark = "#0b1220", light = "#ffffff" }: { value: string; size?: number; className?: string; dark?: string; light?: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let activo = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, color: { dark, light } })
      .then((u) => { if (activo) setUrl(u); })
      .catch(() => { if (activo) setUrl(""); });
    return () => { activo = false; };
  }, [value, size, dark, light]);
  if (!url) return <div aria-hidden className={`rounded-lg bg-white ${className}`} style={{ width: size, height: size }} />;
  return <img src={url} width={size} height={size} className={`rounded-lg ${className}`} alt={`Código QR ${value}`} />;
}

export async function qrDataUrl(value: string, size = 512): Promise<string> {
  return QRCode.toDataURL(value, { width: size, margin: 1, color: { dark: "#0b1220", light: "#ffffff" } });
}
