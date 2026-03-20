// components/MLProbBar.jsx
import { ROOT_CAUSE } from "../lib/constants";

export function MLProbBar({ probabilities = {}, predicted, confidence, theme: t = {} }) {
  if (!probabilities || Object.keys(probabilities).length === 0) return null;

  const sorted = Object.entries(probabilities)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", color: t.textMuted || "#9ca3af", fontSize: "10px", marginBottom: "8px" }}>
        <span>ML Classifier Output</span>
        <span>RandomForest · F1=0.99</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {sorted.map(([cls, prob]) => {
          const meta = ROOT_CAUSE[cls] || { color: "#6b7280" };
          const isPred = cls === predicted;
          const pct = Math.round(prob * 100);
          return (
            <div key={cls} style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span style={{ color: isPred ? meta.color : (t.textMuted || "#9ca3af"), fontSize: "10px", minWidth: "130px", fontWeight: isPred ? 600 : 400 }}>
                {cls.replace(/_/g, " ")}
              </span>
              <div style={{ flex: 1, height: "5px", background: t.surfaceAlt || "rgba(0,0,0,0.1)", borderRadius: "3px", overflow: "hidden" }}>
                <div style={{ width: `${pct}%`, height: "100%", background: isPred ? meta.color : meta.color + "55", borderRadius: "3px", transition: "width 0.5s ease" }} />
              </div>
              <span style={{ color: isPred ? meta.color : (t.textMuted || "#9ca3af"), fontSize: "11px", minWidth: "32px", textAlign: "right", fontWeight: isPred ? 700 : 400 }}>
                {pct}%
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
