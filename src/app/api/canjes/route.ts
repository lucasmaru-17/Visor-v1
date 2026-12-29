import { NextResponse } from "next/server";
import { getCanjesConfig } from "@/lib/canje";
import { loadClubState, saveClubState } from "@/lib/serverState";

export const dynamic = "force-dynamic";

/**
 * Alta de un canje pedido desde la página pública del jugador.
 * Valida jugador, recompensa y saldo, y lo deja en "pendiente"
 * para que el mostrador lo vea igual que un pedido nuevo.
 */
export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as {
      jugadorId?: unknown;
      recompensaId?: unknown;
      nombre?: unknown;
      costo?: unknown;
      pin?: unknown;
    };
    const estado = await loadClubState();
    const jugadorId = String(payload.jugadorId || "");
    const jugador = estado.jugadores_catalogo.find((j) => j.id === jugadorId);
    if (!jugador) {
      return NextResponse.json({ detail: "Jugador no encontrado." }, { status: 400 });
    }
    const pinEsperado = /^\d{4}$/.test(String(jugador.pin || "")) ? String(jugador.pin) : "1234";
    if (String(payload.pin || "") !== pinEsperado) {
      return NextResponse.json({ detail: "PIN incorrecto." }, { status: 403 });
    }

    const cfg = getCanjesConfig(estado);
    const recompensaId = payload.recompensaId != null ? String(payload.recompensaId) : null;
    const recompensa = recompensaId ? cfg.catalogo.find((r) => r.id === recompensaId && r.activo !== false) : null;
    if (!recompensa) {
      return NextResponse.json({ detail: "Recompensa no válida." }, { status: 400 });
    }

    const { balancesTodos } = await import("@/lib/canje");
    const balance = balancesTodos(estado).find((b) => b.jugador.id === jugadorId);
    if (!balance || balance.disponible < recompensa.costo) {
      return NextResponse.json({ detail: "Saldo de puntos insuficiente." }, { status: 400 });
    }

    const canje = {
      id: `canje_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      jugadorId,
      recompensaId: recompensa.id,
      nombre: `${recompensa.nombre} (pedido desde el Portal)`,
      costo: recompensa.costo,
      fecha: new Date().toISOString(),
      estado: "pendiente" as const,
    };
    await saveClubState({
      ...estado,
      canjes_config: { ...cfg, canjes: [canje, ...cfg.canjes] },
    });
    return NextResponse.json({ ok: true, canje });
  } catch (error) {
    console.error("POST /api/canjes error:", error);
    return NextResponse.json({ detail: "Error al registrar el canje." }, { status: 500 });
  }
}
