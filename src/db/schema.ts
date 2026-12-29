import { jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { AppData } from "@/lib/logic";

export const clubState = pgTable("club_state", {
  id: text("id").primaryKey(),
  data: jsonb("data").$type<AppData>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
