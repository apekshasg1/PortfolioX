const BASE = import.meta.env.VITE_API_URL ?? "/api";

async function request(path, options) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, { headers: { "Content-Type": "application/json" }, ...options });
  } catch {
    throw new Error("Cannot reach the API server. Is it running (npm run dev in /server)?");
  }
  if (res.status === 204) return null;
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body;
}

export const runAnalysis = (params) => request("/analyze", { method: "POST", body: JSON.stringify(params) });
export const runBacktest = (params) => request("/backtest", { method: "POST", body: JSON.stringify(params) });
export const listSaved = () => request("/analyses");
export const getSaved = (id) => request(`/analyses/${id}`);
export const saveRun = (payload) => request("/analyses", { method: "POST", body: JSON.stringify(payload) });
export const deleteSaved = (id) => request(`/analyses/${id}`, { method: "DELETE" });
