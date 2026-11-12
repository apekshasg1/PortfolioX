// Card with title, chart and a plain-English reading of the chart.
export default function Chart({ title, children, reading, height = 340 }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div style={{ width: "100%", height }}>{children}</div>
      {reading && <p className="note">{reading}</p>}
    </section>
  );
}
