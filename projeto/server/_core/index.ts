import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { sdk } from "./sdk";
import { createHeartbeatJob, listHeartbeatJobs } from "./heartbeat";
import { refreshMarketSnapshot } from "../openFinance";

const DAILY_SYNC_JOB = "radar-open-finance-daily-sync";

async function ensureDailySyncJob() {
  try {
    const existing = await listHeartbeatJobs("", { page: 1, pageSize: 100 });
    if (existing.jobs.some(job => job.name === DAILY_SYNC_JOB && job.isEnable)) {
      console.log(`[Scheduler] ${DAILY_SYNC_JOB} already enabled`);
      return;
    }
    const created = await createHeartbeatJob({
      name: DAILY_SYNC_JOB,
      cron: "0 0 9 * * *",
      path: "/api/scheduled/open-finance-sync",
      method: "POST",
      description: "Atualiza as verticais Conta e Investimentos diariamente às 06:00 America/Sao_Paulo (09:00 UTC).",
    }, "");
    console.log(`[Scheduler] daily sync registered: ${created.taskUid}`);
  } catch (error) {
    console.error("[Scheduler] failed to register daily sync:", error);
  }
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  app.post("/api/scheduled/open-finance-sync", async (req, res) => {
    const startedAt = new Date().toISOString();
    console.log(`[Scheduler] open-finance-sync started at ${startedAt}`);
    try {
      const user = await sdk.authenticateRequest(req);
      if (!user.isCron) return res.status(403).json({ error: "scheduled callback only" });
      const results = [];
      for (const vertical of ["conta", "investimentos"] as const) {
        results.push({ vertical, result: await refreshMarketSnapshot(vertical, { rediscover: true }) });
      }
      const finishedAt = new Date().toISOString();
      console.log(`[Scheduler] open-finance-sync finished at ${finishedAt}`);
      return res.json({ ok: true, startedAt, finishedAt, results: results.map(({ vertical, result }) => ({ vertical, cooldown: result.cooldown ?? false, fetchedAt: result.meta.fetchedAt })) });
    } catch (error) {
      console.error(`[Scheduler] open-finance-sync failed:`, error);
      return res.status(500).json({ ok: false, error: "sync failed" });
    }
  });
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port}`);
    void ensureDailySyncJob();
  });
}

startServer().catch(error => { console.error(error); process.exit(1); });
