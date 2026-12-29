import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { clubState } from "@/db/schema";
import type { AppData } from "@/lib/logic";
import { normalizarDatos } from "@/lib/players";
import defaultData from "@/data/defaultData.json";

const STATE_ROW_ID = "default";

async function ensureTable() {
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS club_state (
      id text PRIMARY KEY,
      data jsonb NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
}

export async function loadClubState(): Promise<AppData> {
  await ensureTable();
  const rows = await db
    .select()
    .from(clubState)
    .where(eq(clubState.id, STATE_ROW_ID))
    .limit(1);

  if (rows.length > 0 && rows[0]?.data) {
    return normalizarDatos(rows[0].data as AppData);
  }

  const seeded = normalizarDatos(defaultData as unknown as AppData);
  await db
    .insert(clubState)
    .values({
      id: STATE_ROW_ID,
      data: seeded,
      updatedAt: new Date(),
    })
    .onConflictDoNothing();

  return seeded;
}

export async function saveClubState(payload: AppData): Promise<AppData> {
  await ensureTable();
  const normalized = normalizarDatos(payload);
  await db
    .insert(clubState)
    .values({
      id: STATE_ROW_ID,
      data: normalized,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: clubState.id,
      set: {
        data: normalized,
        updatedAt: new Date(),
      },
    });
  return normalized;
}
