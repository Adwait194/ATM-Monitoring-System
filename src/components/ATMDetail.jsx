// components/ATMDetail.jsx
import { HEALTH, ROOT_CAUSE, REGION_COLORS } from "../lib/constants";
import { refillAtm, acknowledgeAtm } from "../lib/api";
import { Sparkline } from "./Sparkline";
import { MLProbBar } from "./MLProbBar";

export function ATMDetail({ atm, incidents = [], escalatedAtms = [], onClose, theme: t }) {
  if (!atm) return null;

  const h = HEALTH[atm.health_state] || HEALTH.GREEN;
  const rc = ROOT_CAUSE[atm.root_cause] || ROOT_CAUSE.NORMAL_OPERATION;
  const rColor = REGION_COLORS[atm.region] || "#9ca3af";
  const isEsc = escalatedAtms.includes(atm.atm_id);
  const needRef = atm.operational_mode === "maintenance" || atm.cash_balance < 0.08;
  const atmIncs = incidents.filter(i => i.affected_atms?.includes(atm.atm_id));
  const pct = v => `${Math.round(v * 100)}%`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      {/* Header */}
      <div style={{ background: h.bg, borderRadius: "12px", padding: "16px", color: "#fff" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: "20px", fontWeight: 700, letterSpacing: "-0.02em" }}>{atm.atm_id}</div>
            <div style={{ display: "flex", gap: "8px", marginTop: "4px", fontSize: "12px", opacity: 0.85 }}>
              <span>{atm.region}</span>
              <span>·</span>
              <span>{atm.current_isp}</span>
              <span>·</span>
              <span>{atm.operational_mode}</span>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <span style={{ background: "rgba(255,255,255,0.2)", borderRadius: "20px", padding: "3px 12px", fontSize: "11px", fontWeight: 700, color: "#fff" }}>
              {h.label}
            </span>
            <button onClick={onClose} style={{ background: "rgba(255,255,255,0.15)", border: "none", borderRadius: "6px", color: "#fff", padding: "4px 10px", cursor: "pointer", fontSize: "14px", lineHeight: 1 }}>✕</button>
          </div>
        </div>

        {/* Action buttons */}
        {(needRef || isEsc) && (
          <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
            {needRef && (
              <button onClick={() => refillAtm(atm.atm_id).catch(console.error)} style={{ flex: 1, background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "8px", padding: "8px", color: "#fff", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: "inherit" }}>
                💵 Refill Cash
              </button>
            )}
            {isEsc && (
              <button onClick={() => acknowledgeAtm(atm.atm_id).catch(console.error)} style={{ flex: 1, background: "rgba(255,255,255,0.2)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "8px", padding: "8px", color: "#fff", cursor: "pointer", fontSize: "12px", fontWeight: 600, fontFamily: "inherit" }}>
                👤 Acknowledge
              </button>
            )}
          </div>
        )}
      </div>

      {/* Metrics */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <Metric label="Cash" value={pct(atm.cash_balance)} warn={atm.cash_balance < 0.35} crit={atm.cash_balance < 0.1} theme={t} />
        <Metric label="Latency" value={`${Math.round(atm.latency_ms)}ms`} warn={atm.latency_ms > 300} crit={atm.latency_ms > 800} theme={t} />
        <Metric label="CPU" value={pct(atm.cpu_usage)} warn={atm.cpu_usage > 0.6} crit={atm.cpu_usage > 0.85} theme={t} />
        <Metric label="Temp" value={`${atm.temperature_c.toFixed(1)}°C`} warn={atm.temperature_c > 50} crit={atm.temperature_c > 58} theme={t} />
      </div>

      {/* Sparklines */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <Card label="Latency (ms)" theme={t}><Sparkline data={atm.latency_history} color="#38bdf8" height={44} showValue /></Card>
        <Card label="Failure Rate" theme={t}><Sparkline data={atm.failure_rate_history} color="#f87171" height={44} showValue /></Card>
      </div>

      {/* Health score */}
      <Card label="Health Score" theme={t}>
        <HealthBar score={atm.health_score} theme={t} />
        <div style={{ color: t.textMuted, fontSize: "10px", marginTop: "6px", fontFamily: "'DM Mono', monospace" }}>
          0.4×fail + 0.3×latency + 0.2×cpu + 0.1×(1−cash) = {atm.health_score.toFixed(4)}
        </div>
      </Card>

      {/* ML */}
      <Card label="ML Classification" theme={t}>
        <div style={{ marginBottom: "10px", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span style={{ color: rc.color, fontWeight: 700, fontSize: "13px" }}>{rc.icon} {atm.root_cause.replace(/_/g, " ")}</span>
          <span style={{ background: rc.color + "20", border: `1px solid ${rc.color}40`, borderRadius: "20px", padding: "1px 8px", color: rc.color, fontSize: "10px" }}>
            {Math.round(atm.root_cause_confidence * 100)}% conf
          </span>
          <span style={{ color: rc.resolvable ? "#22c55e" : "#ef4444", fontSize: "11px", marginLeft: "auto" }}>
            {rc.resolvable ? "✓ Auto-resolvable" : "✗ Human required"}
          </span>
        </div>
        <MLProbBar probabilities={atm.root_cause_probabilities} predicted={atm.root_cause} confidence={atm.root_cause_confidence} theme={t} />
        <div style={{ marginTop: "10px", padding: "8px 10px", background: rc.color + "0d", border: `1px solid ${rc.color}20`, borderRadius: "7px", color: t.text, fontSize: "11px" }}>
          💡 {rc.action}
        </div>
      </Card>

      {/* Incidents */}
      {atmIncs.length > 0 && (
        <Card label={`Incidents (${atmIncs.length})`} theme={t}>
          {atmIncs.slice(0, 4).map(inc => <IncRow key={inc.incident_id} inc={inc} theme={t} />)}
        </Card>
      )}

      {/* Logs */}
      <Card label="ATM Logs" theme={t}>
        <div style={{ maxHeight: "160px", overflowY: "auto", background: t.surfaceAlt, borderRadius: "8px", padding: "8px", fontFamily: "'DM Mono', monospace" }}>
          {(atm.logs || []).slice(0, 20).map((l, i) => <LogLine key={i} log={l} theme={t} />)}
          {(!atm.logs || atm.logs.length === 0) && <span style={{ color: t.textMuted, fontSize: "11px" }}>No logs yet.</span>}
        </div>
      </Card>
    </div>
  );
}

function Metric({ label, value, warn, crit, theme: t }) {
  const color = crit ? "#ef4444" : warn ? "#f59e0b" : "#22c55e";
  return (
    <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: "10px", padding: "12px" }}>
      <div style={{ color: t.textMuted, fontSize: "11px", marginBottom: "4px" }}>{label}</div>
      <div style={{ color, fontSize: "18px", fontWeight: 700 }}>{value}</div>
    </div>
  );
}

function Card({ label, children, theme: t }) {
  return (
    <div style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: "10px", padding: "14px" }}>
      <div style={{ color: t.textMuted, fontSize: "10px", fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "10px", paddingBottom: "8px", borderBottom: `1px solid ${t.border}` }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function HealthBar({ score, theme: t }) {
  const pct = Math.min(100, score * 100);
  const c = pct > 70 ? "#ef4444" : pct > 50 ? "#f97316" : pct > 30 ? "#f59e0b" : "#22c55e";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <div style={{ flex: 1, height: "6px", background: t.surfaceAlt, borderRadius: "3px", overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: c, borderRadius: "3px", transition: "width 0.5s ease" }} />
      </div>
      <span style={{ color: c, minWidth: "38px", textAlign: "right", fontSize: "12px", fontWeight: 700 }}>{pct.toFixed(1)}%</span>
    </div>
  );
}

function IncRow({ inc, theme: t }) {
  const c = inc.status === "RESOLVED" ? "#22c55e" : inc.status === "ESCALATED" ? "#ef4444" : inc.status === "MITIGATING" ? "#3b82f6" : "#f59e0b";
  return (
    <div style={{ background: t.surfaceAlt, border: `1px solid ${t.border}`, borderRadius: "7px", padding: "8px 10px", marginBottom: "5px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <div>
        <div style={{ color: t.textStrong, fontSize: "12px", fontWeight: 600 }}>{inc.incident_id}</div>
        <div style={{ color: t.textMuted, fontSize: "10px", marginTop: "2px" }}>{inc.root_cause} · {inc.start_time_str}{inc.mttr_seconds != null && ` · MTTR ${inc.mttr_seconds}s`}</div>
      </div>
      <span style={{ color: c, fontSize: "10px", fontWeight: 700, background: c + "15", borderRadius: "20px", padding: "2px 8px" }}>{inc.status}</span>
    </div>
  );
}

function LogLine({ log, theme: t }) {
  const c = log.level === "CRITICAL" || log.level === "ERROR" ? "#f87171" : log.level === "WARN" ? "#f59e0b" : t.textMuted;
  const ts = new Date(log.ts * 1000).toLocaleTimeString();
  return (
    <div style={{ marginBottom: "3px", lineHeight: 1.6, fontSize: "10px" }}>
      <span style={{ color: t.textMuted }}>{ts} </span>
      <span style={{ color: c, fontWeight: log.level !== "INFO" ? 600 : 400 }}>[{log.level}] </span>
      <span style={{ color: t.text }}>{log.message}</span>
    </div>
  );
}
