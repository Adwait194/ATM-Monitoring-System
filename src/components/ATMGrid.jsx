// components/ATMGrid.jsx
import { HEALTH, ROOT_CAUSE, REGION_COLORS } from "../lib/constants";

export function ATMGrid({ atms, selectedId, onSelect, theme: t }) {
  const list = Object.values(atms).sort((a, b) => a.atm_id.localeCompare(b.atm_id));
  const count = list.length;

  const cols = count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : count <= 25 ? 5 : count <= 36 ? 6 : 7;

  return (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: "10px" }}>
      {list.map(atm => (
        <ATMTile key={atm.atm_id} atm={atm} selected={atm.atm_id === selectedId} onClick={() => onSelect(atm.atm_id === selectedId ? null : atm.atm_id)} theme={t} />
      ))}
    </div>
  );
}

function ATMTile({ atm, selected, onClick, theme: t }) {
  const h = HEALTH[atm.health_state] || HEALTH.GREEN;
  const rc = ROOT_CAUSE[atm.root_cause] || ROOT_CAUSE.NORMAL_OPERATION;
  const pulse = atm.health_state === "RED" || atm.health_state === "BLUE";

  // Solid vibrant background color based on health state
  const bg = h.bg;

  return (
    <button
      onClick={onClick}
      title={`${atm.atm_id} · ${atm.region} · ${h.label}`}
      style={{
        background: bg,
        border: selected ? "2px solid rgba(255,255,255,0.6)" : "2px solid transparent",
        borderRadius: "12px",
        padding: "13px 12px 11px",
        cursor: "pointer",
        textAlign: "left",
        position: "relative",
        transition: "all 0.18s ease",
        outline: "none",
        boxShadow: selected
          ? `0 0 0 3px ${bg}40, 0 4px 16px ${bg}40`
          : pulse ? `0 0 12px ${bg}50` : "0 1px 3px rgba(0,0,0,0.2)",
        overflow: "hidden",
        animation: pulse ? "cellPulse 2s ease-in-out infinite" : "none",
        transform: selected ? "scale(1.02)" : "scale(1)",
      }}
    >
      {/* State label */}
      <div style={{ fontSize: "9px", fontWeight: 700, color: "rgba(255,255,255,0.75)", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "5px" }}>
        {h.label}
      </div>

      {/* ATM ID */}
      <div style={{ color: "#ffffff", fontSize: "13px", fontWeight: 700, letterSpacing: "-0.01em", lineHeight: 1 }}>
        {atm.atm_id}
      </div>

      {/* Region */}
      <div style={{ color: "rgba(255,255,255,0.7)", fontSize: "10px", marginTop: "3px" }}>
        {atm.region}
      </div>

      {/* Cash bar */}
      <div style={{ marginTop: "9px" }}>
        <div style={{ height: "3px", background: "rgba(255,255,255,0.2)", borderRadius: "2px", overflow: "hidden" }}>
          <div style={{
            width: `${Math.round(atm.cash_balance * 100)}%`,
            height: "100%",
            background: atm.cash_balance > 0.4 ? "rgba(255,255,255,0.9)" : atm.cash_balance > 0.15 ? "rgba(255,220,100,0.9)" : "rgba(255,100,100,0.9)",
            borderRadius: "2px",
            transition: "width 0.6s ease",
          }} />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.65)", fontSize: "9px", marginTop: "3px" }}>
          <span>{rc.icon} {atm.root_cause.replace(/_/g, " ")}</span>
          <span>{Math.round(atm.cash_balance * 100)}%</span>
        </div>
      </div>
    </button>
  );
}
