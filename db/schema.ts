import { sqliteTable, text } from "drizzle-orm/sqlite-core";
export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  owner: text("owner").notNull(),
  created: text("created").notNull(),
  payload: text("payload").notNull(),
});
