import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import portfolioRouter from "./routes/portfolio.js";

export function createApp() {
  const app = express();
  app.use(cors({ origin: process.env.CLIENT_ORIGIN?.split(",") ?? true }));
  app.use(express.json({ limit: "20mb" }));
  app.get("/api/health", (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));
  app.use("/api", portfolioRouter);
  app.use((err, _req, res, _next) => {
    const status = err.status ?? 500;
    if (status >= 500 && !err.status) console.error(err);
    res.status(status).json({ error: err.message ?? "Internal error" });
  });
  return app;
}
