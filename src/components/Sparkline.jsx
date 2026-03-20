// components/Sparkline.jsx
export function Sparkline({ data = [], color = "#3b82f6", height = 44, showValue = false }) {
  if (!data || data.length < 2) {
    return (
      <div style={{ height, display: "flex", alignItems: "center" }}>
        <span style={{ color: "#374151", fontSize: "10px" }}>Gathering data…</span>
      </div>
    );
  }
  const W = 240, H = height;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = (i / (data.length - 1)) * W;
    const y = H - ((v - min) / range) * (H - 6) - 3;
    return [x, y];
  });
  const poly   = pts.map(([x, y]) => `${x},${y}`).join(" ");
  const fillD  = `M ${pts[0][0]},${pts[0][1]} ` +
                 pts.slice(1).map(([x, y]) => `L ${x},${y}`).join(" ") +
                 ` L ${W},${H} L 0,${H} Z`;
  const last   = pts[pts.length - 1];
  const gid    = `g${color.replace("#", "")}`;
  const cur    = data[data.length - 1];

  return (
    <div style={{ position: "relative" }}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: "block" }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%"   stopColor={color} stopOpacity="0.25" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>
        <path d={fillD} fill={`url(#${gid})`} />
        <polyline points={poly} fill="none" stroke={color}
          strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={last[0]} cy={last[1]} r="3" fill={color}
          style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
      </svg>
      {showValue && (
        <div style={{
          position: "absolute", top: 0, right: 0,
          color, fontSize: "13px", fontWeight: 700,
        }}>
          {typeof cur === "number" ? cur.toFixed(cur < 10 ? 2 : 0) : cur}
        </div>
      )}
    </div>
  );
}
