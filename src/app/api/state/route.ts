import { NextResponse } from "next/server";
import type { AppData } from "@/lib/logic";
import { loadClubState, saveClubState } from "@/lib/serverState";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await loadClubState();
    return NextResponse.json(state);
  } catch (error) {
    console.error("GET /api/state error:", error);
    return NextResponse.json({ error: "No se pudo leer el estado" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const payload = (await request.json()) as AppData;
    if (!payload || typeof payload !== "object" || !Array.isArray(payload.torneos)) {
      return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
    }
    const estado = await saveClubState(payload);
    return NextResponse.json({ ok: true, estado });
  } catch (error) {
    console.error("PUT /api/state error:", error);
    return NextResponse.json({ error: "No se pudo guardar el estado" }, { status: 500 });
  }
}
