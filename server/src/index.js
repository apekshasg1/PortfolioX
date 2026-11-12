import "dotenv/config";
import mongoose from "mongoose";
import { createApp } from "./app.js";

const port = process.env.PORT ?? 5001;
const uri = process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/portfoliox";

// The maths API works without a database; only "save analysis" needs MongoDB.
mongoose
  .connect(uri, { serverSelectionTimeoutMS: 4000 })
  .then(() => console.log("MongoDB connected"))
  .catch((e) => console.warn(`MongoDB not connected (${e.message}). Saving analyses is disabled.`));

createApp().listen(port, () => console.log(`PortfolioX API listening on http://localhost:${port}`));
