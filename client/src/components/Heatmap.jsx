// Correlation matrix heatmap: blue = positive, orange = negative, intensity = |rho|.
export default function Heatmap({ labels, matrix }) {
  const n = labels.length;
  return (
    <div className="scroll">
      <div className="heat" style={{ gridTemplateColumns: `60px repeat(${n}, minmax(38px, 1fr))` }}>
        <div />
        {labels.map((l) => (<div key={l} style={{ fontWeight: 600 }}>{l}</div>))}
        {matrix.map((row, i) => [
          <div key={`h${i}`} style={{ fontWeight: 600, textAlign: "right", paddingRight: 6 }}>{labels[i]}</div>,
          ...row.map((v, j) => (
            <div key={`${i}-${j}`} title={`${labels[i]} / ${labels[j]}: ${v.toFixed(3)}`}
              style={{ background: v >= 0 ? `rgba(59,125,216,${Math.min(0.85, Math.abs(v))})` : `rgba(224,116,47,${Math.min(0.85, Math.abs(v))})` }}>
              {v.toFixed(2)}
            </div>
          )),
        ])}
      </div>
    </div>
  );
}
