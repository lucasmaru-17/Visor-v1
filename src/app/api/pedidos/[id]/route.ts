import { NextResponse } from "next/server";
import { loadClubState } from "@/lib/serverState";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const estado = await loadClubState();
    const pedido = (estado.pedidos || []).find((p) => p.id === id);
    if (!pedido) {
      return NextResponse.json({ detail: "Pedido no encontrado." }, { status: 404 });
    }
    return NextResponse.json({
      id: pedido.id,
      codigo: pedido.codigo || "",
      estado: pedido.estado || "nuevo",
      cobrado: !!pedido.cobrado,
    });
  } catch (error) {
    console.error("GET /api/pedidos/[id] error:", error);
    return NextResponse.json({ detail: "Error interno." }, { status: 500 });
  }
}
