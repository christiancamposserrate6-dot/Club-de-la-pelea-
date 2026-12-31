import "dotenv/config";
import express, { type Express } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { ensureSeeded } from "../quiz/repo";
import type { Server } from "http";

export async function createApp(options: { server?: Server; serveFrontend?: boolean } = {}): Promise<Express> {
  const app = express();

  // Configure body parser with larger size limit for file uploads.
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);

  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    }),
  );

  if (process.env.NODE_ENV === "development") {
    if (!options.server) throw new Error("A development HTTP server is required for Vite middleware");
    await setupVite(app, options.server);
  } else if (options.serveFrontend !== false) {
    serveStatic(app);
  }

  // Idempotent seed: base categories, initial DEMO data and default PIN.
  ensureSeeded().catch(error => console.error("[Seed] failed:", error));
  return app;
}
