import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VISOR Pádel · Gestor del club + Visor TV",
  description: "Gestor del club de pádel: turnos, clases, caja, stock, cuotas, pedidos, torneos y Visor TV.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es">
      <body className="bg-[#070b14] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
