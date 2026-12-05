import { int, mediumtext, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const marketSnapshots = mysqlTable("market_snapshots", {
  id: int("id").autoincrement().primaryKey(),
  vertical: mysqlEnum("vertical", ["conta", "investimentos"]).notNull(),
  payload: mediumtext("payload").notNull(),
  source: mysqlEnum("source", ["fallback", "public-directory"]).notNull(),
  participantsCount: int("participantsCount"),
  endpointsDiscovered: int("endpointsDiscovered"),
  endpointsSucceeded: int("endpointsSucceeded"),
  endpointsFailed: int("endpointsFailed"),
  fetchedAt: timestamp("fetchedAt").defaultNow().notNull(),
});

export const endpointInventory = mysqlTable("openfinance_endpoint_inventory", {
  id: int("id").autoincrement().primaryKey(),
  institutionCode: varchar("institutionCode", { length: 64 }).notNull(),
  organisationName: text("organisationName").notNull(),
  registrationNumber: varchar("registrationNumber", { length: 32 }),
  organisationId: varchar("organisationId", { length: 128 }),
  phase: mysqlEnum("phase", ["fase1", "fase4a"]).notNull(),
  family: varchar("family", { length: 160 }).notNull(),
  version: varchar("version", { length: 32 }),
  status: varchar("status", { length: 32 }),
  endpoint: varchar("endpoint", { length: 1024 }).notNull(),
  checkedAt: timestamp("checkedAt").defaultNow().notNull(),
}, table => ({
  endpointUnique: uniqueIndex("openfinance_endpoint_unique").on(table.institutionCode, table.phase, table.family, table.endpoint),
}));

export const openFinanceParticipants = mysqlTable("openfinance_participants", {
  id: int("id").autoincrement().primaryKey(),
  organisationId: varchar("organisationId", { length: 128 }).notNull(),
  organisationName: text("organisationName").notNull(),
  registrationNumber: varchar("registrationNumber", { length: 32 }),
  status: varchar("status", { length: 32 }).notNull(),
  families: mediumtext("families").notNull(),
  authorisationServers: mediumtext("authorisationServers").notNull(),
  discoveredAt: timestamp("discoveredAt").defaultNow().notNull(),
}, table => ({
  organisationUnique: uniqueIndex("openfinance_participant_org_unique").on(table.organisationId),
}));

export const openFinanceEndpointCatalog = mysqlTable("openfinance_endpoint_catalog", {
  id: int("id").autoincrement().primaryKey(),
  organisationId: varchar("organisationId", { length: 128 }).notNull(),
  institutionCode: varchar("institutionCode", { length: 96 }).notNull(),
  organisationName: text("organisationName").notNull(),
  registrationNumber: varchar("registrationNumber", { length: 32 }),
  phase: varchar("phase", { length: 32 }),
  family: varchar("family", { length: 160 }).notNull(),
  category: varchar("category", { length: 96 }).notNull(),
  modality: varchar("modality", { length: 64 }),
  version: varchar("version", { length: 32 }),
  endpoint: varchar("endpoint", { length: 1024 }).notNull(),
  directoryStatus: varchar("directoryStatus", { length: 32 }),
  selectionStatus: varchar("selectionStatus", { length: 32 }).notNull(),
  selectionReason: text("selectionReason").notNull(),
  discoveredAt: timestamp("discoveredAt").defaultNow().notNull(),
}, table => ({
  endpointCatalogUnique: uniqueIndex("openfinance_endpoint_catalog_unique").on(table.organisationId, table.family, table.version, table.endpoint),
}));

export const openFinanceEndpointAttempts = mysqlTable("openfinance_endpoint_attempts", {
  id: int("id").autoincrement().primaryKey(),
  endpointCatalogId: int("endpointCatalogId").notNull(),
  worker: int("worker").notNull(),
  institutionCode: varchar("institutionCode", { length: 96 }).notNull(),
  organisationName: text("organisationName").notNull(),
  phase: varchar("phase", { length: 32 }),
  family: varchar("family", { length: 160 }).notNull(),
  endpoint: varchar("endpoint", { length: 1024 }).notNull(),
  status: varchar("status", { length: 32 }).notNull(),
  httpStatus: int("httpStatus"),
  error: text("error"),
  payloadAccepted: int("payloadAccepted").notNull().default(0),
  attemptedAt: timestamp("attemptedAt").defaultNow().notNull(),
  completedAt: timestamp("completedAt"),
});

export const openDataPayloads = mysqlTable("openfinance_payloads", {
  id: int("id").autoincrement().primaryKey(),
  institutionCode: varchar("institutionCode", { length: 64 }).notNull(),
  institutionName: text("institutionName").notNull(),
  phase: mysqlEnum("phase", ["fase1", "fase4a"]).notNull(),
  family: varchar("family", { length: 160 }).notNull(),
  endpoint: varchar("endpoint", { length: 1024 }).notNull(),
  httpStatus: int("httpStatus"),
  payload: mediumtext("payload"),
  error: text("error"),
  fetchedAt: timestamp("fetchedAt").defaultNow().notNull(),
}, table => ({
  payloadUnique: uniqueIndex("openfinance_payload_unique").on(table.institutionCode, table.phase, table.family, table.endpoint),
}));

export type MarketSnapshot = typeof marketSnapshots.$inferSelect;
export type InsertMarketSnapshot = typeof marketSnapshots.$inferInsert;
