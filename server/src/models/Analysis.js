import mongoose from "mongoose";

// Stores a finished run (parameters + results) so it can be reopened later.
const analysisSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    kind: { type: String, enum: ["analysis", "backtest"], required: true },
    params: { type: mongoose.Schema.Types.Mixed, required: true },
    result: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

export default mongoose.models.Analysis || mongoose.model("Analysis", analysisSchema);
