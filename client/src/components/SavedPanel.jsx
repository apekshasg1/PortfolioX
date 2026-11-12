import { useEffect, useState } from "react";
import { deleteSaved, getSaved, listSaved } from "../api.js";

export default function SavedPanel({ refreshKey, onLoad }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const refresh = () => listSaved().then((x) => { setItems(x); setError(""); }).catch((e) => setError(e.message));
  useEffect(() => { refresh(); }, [refreshKey]);

  return (
    <div className="panel">
      <h2>Saved runs (MongoDB)</h2>
      {error && <p className="note">{error}</p>}
      {items && items.length === 0 && <p className="note">Nothing saved yet. Run an analysis or backtest, then press Save.</p>}
      {items && items.length > 0 && (
        <table>
          <thead><tr><th>Name</th><th>Type</th><th>Saved</th><th /></tr></thead>
          <tbody>
            {items.map((it) => (
              <tr key={it._id}>
                <td>{it.name}</td><td>{it.kind}</td><td>{new Date(it.createdAt).toLocaleString()}</td>
                <td>
                  <button className="ghost" onClick={async () => onLoad(await getSaved(it._id))}>Open</button>{" "}
                  <button className="ghost" onClick={async () => { await deleteSaved(it._id); refresh(); }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
