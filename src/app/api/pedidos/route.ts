import { NextResponse } from "next/server";
import type { ItemPedido, Pedido } from "@/lib/tipos";
import { loadClubState, saveClubState } from "@/lib/serverState";

export const dynamic = "force-dynamic";

function limpiarTexto(valor: unknown, largo: number): string {
  return String(valor ?? "").trim().slice(0, largo);
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as Record<string, unknown>;
    const estado = await loadClubState();
    const stockMap = new Map(
      (estado.stock || [])
        .filter((i) => i.activo !== false)
        .map((i) => [i.id, i])
    );

    const items: ItemPedido[] = [];
    const crudos = Array.isArray(payload.items) ? payload.items : [];
    for (const crudo of crudos) {
      if (!crudo || typeof crudo !== "object") continue;
      const entry = crudo as Record<string, unknown>;
      const item = stockMap.get(String(entry.itemId ?? ""));
      if (!item) continue;
      const cantidad = Number.parseInt(String(entry.cantidad ?? 0), 10);
      if (!Number.isFinite(cantidad) || cantidad < 1) continue;
      items.push({
        itemId: item.id,
        nombre: item.nombre || "",
        precio: Number(item.precio || 0),
        cantidad: Math.min(cantidad, 20),
      });
    }

    if (!items.length) {
      return NextResponse.json(
        { detail: "El pedido no tiene productos válidos." },
        { status: 400 }
      );
    }

    const ahora = new Date();
    const marca = ahora.toISOString().slice(0, 19);
    const fecha = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;
    const hora = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
    const esCancha = payload.esCancha !== false;
    const destino = limpiarTexto(payload.cancha, 60) || (esCancha ? "Cancha 1" : "Mostrador");
    const notas = limpiarTexto(payload.notas, 300);

    const pedido: Pedido = {
      id: limpiarTexto(payload.id, 40) || `ped_${Date.now()}`,
      codigo: limpiarTexto(payload.codigo, 12) || undefined,
      creado: marca,
      fecha,
      hora,
      cancha: destino,
      esCancha,
      cliente: limpiarTexto(payload.cliente, 80) || destino,
      items,
      ...(notas ? { notas } : {}),
      estado: "nuevo",
      origen: "celular",
      total: items.reduce((acc, i) => acc + i.precio * i.cantidad, 0),
      historial: [{ estado: "nuevo", fecha: marca }],
    };

    const existentes = estado.pedidos || [];
    const yaExiste = existentes.some((p) => p.id === pedido.id);
    if (!yaExiste) {
      await saveClubState({
        ...estado,
        pedidos: [pedido, ...existentes],
      });
    }

    return NextResponse.json({ ok: true, pedido });
  } catch (error) {
    console.error("POST /api/pedidos error:", error);
    return NextResponse.json({ detail: "Error al crear pedido." }, { status: 500 });
  }
}
