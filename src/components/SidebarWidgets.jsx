// components/SidebarWidgets.jsx
import { useState, useEffect, useRef } from "react";
import {
  demoNetworkFailure, demoRegionalOutage, demoHardwareFailure,
  demoCashDepletion, demoIspDegradation, demoReset,
} from "../lib/api";

const REGIONS = ["NORTH", "SOUTH", "EAST", "WEST", "CENTRAL"];

// ── ISP Panel ──────────────────────────────────────────────────────────────
export function ISPPanel({ isps, theme: t }) {
  if (!isps) return null;
  return (
    <div style={{ display: "flex", gap: "10px" }}>
      {Object.values(isps).map(isp => <ISPCard key={isp.isp_id} isp={isp} theme={t} />)}
    </div>
  );
}

function ISPCard({ isp, theme: t }) {
  const hc = isp.health === "healthy" ? "#22c55e" : isp.health === "degraded" ? "#eab308" : "#ef4444";
  const load = Math.min(100, (isp.connected_count / 50) * 100);
  const lc = load > 70 ? "#ef4444" : load > 40 ? "#eab308" : "#22c55e";

  return (
    <div style={{ flex: 1, background: t.surface, border: `1px solid ${t.border}`, borderRadius: "10px", padding: "12px 14px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
        <span style={{ fontWeight: 600, fontSize: "13px", color: t.textStrong }}>{isp.isp_id}</span>
        <span style={{ color: hc, fontSize: "10px", fontWeight: 700, background: hc + "15", border: `1px solid ${hc}30`, borderRadius: "20px", padding: "1px 8px" }}>
          {isp.health.toUpperCase()}
        </span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginBottom: "10px" }}>
        <div>
          <div style={{ color: t.textMuted, fontSize: "10px", marginBottom: "2px" }}>Latency</div>
          <div style={{ color: isp.effective_latency_ms > 200 ? "#f59e0b" : t.textStrong, fontSize: "15px", fontWeight: 700 }}>{Math.round(isp.effective_latency_ms)}ms</div>
        </div>
        <div>
          <div style={{ color: t.textMuted, fontSize: "10px", marginBottom: "2px" }}>ATMs</div>
          <div style={{ color: t.textStrong, fontSize: "15px", fontWeight: 700 }}>{isp.connected_count}</div>
        </div>
      </div>
      <div style={{ height: "4px", background: t.surfaceAlt, borderRadius: "2px", overflow: "hidden" }}>
        <div style={{ width: `${load}%`, height: "100%", background: lc, borderRadius: "2px", transition: "width 0.5s ease" }} />
      </div>
    </div>
  );
}

// ── Incident Panel ─────────────────────────────────────────────────────────
export function IncidentPanel({ incidents = [], stats = {}, theme: t, expanded }) {
  const open = incidents.filter(i => i.status !== "RESOLVED");
  const resolved = incidents.filter(i => i.status === "RESOLVED").slice(0, expanded ? 20 : 5);

  return (
    <div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "16px" }}>
        {[
          { label: "Total",  value: stats.total ?? 0,  color: "#60a5fa" },
          { label: "Open",   value: stats.open  ?? 0,  color: "#f59e0b" },
          { label: "Auto ✓", value: stats.auto_resolved ?? 0, color: "#22c55e" },
          { label: "MTTR",   value: stats.avg_mttr_seconds != null ? `${stats.avg_mttr_seconds}s` : "—", color: "#a78bfa" },
        ].map(s => (
          <div key={s.label} style={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: "10px", padding: "12px" }}>
            <div style={{ color: t.textMuted, fontSize: "11px", marginBottom: "4px" }}>{s.label}</div>
            <div style={{ color: s.color, fontSize: "18px", fontWeight: 700 }}>{s.value}</div>
          </div>
        ))}
      </div>

      {open.length > 0 && (
        <div style={{ marginBottom: "16px" }}>
          <SectionLabel label="Open Incidents" t={t} />
          {open.map(i => <IncidentRow key={i.incident_id} inc={i} theme={t} />)}
        </div>
      )}
      {resolved.length > 0 && (
        <div>
          <SectionLabel label="Resolved" t={t} />
          {resolved.map(i => <IncidentRow key={i.incident_id} inc={i} theme={t} />)}
        </div>
      )}
      {incidents.length === 0 && (
        <div style={{ color: t.textMuted, fontSize: "13px", textAlign: "center", padding: "24px 0" }}>No incidents yet.</div>
      )}
    </div>
  );
}

function IncidentRow({ inc, theme: t }) {
  const c = inc.status === "RESOLVED" ? "#22c55e" : inc.status === "ESCALATED" ? "#ef4444" : inc.status === "MITIGATING" ? "#3b82f6" : "#f59e0b";
  return (
    <div style={{ background: t.surfaceCard, border: `1px solid ${t.border}`, borderRadius: "8px", padding: "10px 12px", marginBottom: "6px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
        <span style={{ color: t.textStrong, fontSize: "12px", fontWeight: 600 }}>{inc.incident_id}</span>
        <span style={{ color: c, fontSize: "10px", fontWeight: 700, background: c + "15", borderRadius: "20px", padding: "1px 8px" }}>{inc.status}</span>
      </div>
      <div style={{ color: t.textMuted, fontSize: "11px" }}>
        {inc.root_cause} · {inc.region} · {inc.start_time_str}
        {inc.mttr_seconds != null && ` · MTTR ${inc.mttr_seconds}s`}
      </div>
    </div>
  );
}

// ── Engine Event Feed ──────────────────────────────────────────────────────
export function EngineEventFeed({ events = [], theme: t, expanded }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; }, [events.length]);
  const display = expanded ? events : events.slice(0, 50);

  return (
    <div>
      {!expanded && <SectionLabel label="Engine Log" t={t} />}
      <div ref={ref} style={{
        maxHeight: expanded ? "calc(100vh - 120px)" : "200px",
        overflowY: "auto",
        background: t.surfaceAlt,
        borderRadius: "10px",
        padding: "10px",
        border: `1px solid ${t.border}`,
        fontFamily: "'DM Mono', 'Consolas', monospace",
      }}>
        {display.length === 0 && <div style={{ color: t.textMuted, fontSize: "11px" }}>Engine initialising…</div>}
        {display.map((ev, i) => {
          const m = ev.message || "";
          const c = m.startsWith("🚨") ? "#f87171" : m.startsWith("✅") ? "#22c55e"
            : m.startsWith("🔧") || m.startsWith("↩") ? "#60a5fa"
            : m.startsWith("⚠") ? "#f59e0b" : m.startsWith("🌐") ? "#fb923c"
            : m.startsWith("👤") || m.startsWith("💵") ? "#a78bfa" : t.textMuted;
          return (
            <div key={i} style={{ display: "flex", gap: "8px", marginBottom: "3px", lineHeight: 1.6 }}>
              <span style={{ color: t.textMuted, fontSize: "10px", flexShrink: 0 }}>{ev.ts_str}</span>
              <span style={{ color: c, fontSize: "11px" }}>{m}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Demo Controls ──────────────────────────────────────────────────────────
export function DemoControls({ selectedId, theme: t }) {
  const [busy,          setBusy]          = useState(null);
  const [status,        setStatus]        = useState(null);
  const [targetRegion,  setTargetRegion]  = useState("NORTH");
  const [targetIsp,     setTargetIsp]     = useState("ISP_A");

  async function trigger(id, fn, label) {
    setBusy(id);
    setStatus(null);
    try {
      await fn();
      setStatus({ ok: true, msg: `${label} triggered successfully.` });
    } catch (e) {
      setStatus({ ok: false, msg: e.message });
    } finally {
      setBusy(null);
      setTimeout(() => setStatus(null), 5000);
    }
  }

  async function reset() {
    setBusy("reset");
    setStatus(null);
    try { await demoReset(); setStatus({ ok: true, msg: "System fully reset." }); }
    catch (e) { setStatus({ ok: false, msg: e.message }); }
    finally { setBusy(null); setTimeout(() => setStatus(null), 4000); }
  }

  const selectStyle = {
    background: t.surfaceAlt, border: `1px solid ${t.border}`,
    borderRadius: "6px", color: t.textStrong,
    padding: "4px 8px", fontSize: "12px",
    fontFamily: "inherit", cursor: "pointer", outline: "none",
    width: "100%",
  };

  const scenarios = [
    {
      id: "net",
      label: "Network Failure",
      desc: selectedId ? `on ${selectedId}` : "auto-pick ATM",
      color: "#f59e0b",
      fn: () => demoNetworkFailure(selectedId || null),
    },
    {
      id: "reg",
      label: "Regional Outage",
      color: "#f97316",
      extra: (
        <select value={targetRegion} onChange={e => setTargetRegion(e.target.value)} style={selectStyle} onClick={e => e.stopPropagation()}>
          {REGIONS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      ),
      desc: `cluster of ATMs in ${targetRegion}`,
      fn: () => demoRegionalOutage(targetRegion),
    },
    {
      id: "isp",
      label: "ISP Degradation",
      color: "#38bdf8",
      extra: (
        <select value={targetIsp} onChange={e => setTargetIsp(e.target.value)} style={selectStyle} onClick={e => e.stopPropagation()}>
          <option value="ISP_A">ISP A</option>
          <option value="ISP_B">ISP B</option>
        </select>
      ),
      desc: `ATMs on ${targetIsp} auto-switch to backup`,
      fn: () => demoIspDegradation(targetIsp),
    },
    {
      id: "cash",
      label: "Cash Depletion",
      desc: selectedId ? `on ${selectedId}` : "auto-pick ATM",
      color: "#9ca3af",
      fn: () => demoCashDepletion(selectedId || null),
    },
    {
      id: "hw",
      label: "Hardware Failure",
      desc: `${selectedId ? `on ${selectedId}` : "auto-pick ATM"} — requires human fix`,
      color: "#ef4444",
      fn: () => demoHardwareFailure(selectedId || null),
    },
  ];

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
        <div>
          <div style={{ fontSize: "13px", fontWeight: 600, color: t.textStrong }}>Failure Scenarios</div>
          <div style={{ fontSize: "11px", color: t.textMuted, marginTop: "2px" }}>
            {selectedId
              ? <span>Targeting: <span style={{ color: t.accent, fontWeight: 600 }}>{selectedId}</span></span>
              : "Select an ATM cell to target it"
            }
          </div>
        </div>
        <button onClick={reset} disabled={!!busy} style={{
          background: t.surfaceAlt, border: `1px solid ${t.border}`,
          borderRadius: "6px", color: t.textMuted,
          padding: "5px 11px", cursor: busy ? "not-allowed" : "pointer",
          fontSize: "12px", fontFamily: "inherit",
        }}>
          {busy === "reset" ? "…" : "↺ Reset"}
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "7px" }}>
        {scenarios.map(s => (
          <div key={s.id} style={{
            background: t.surfaceAlt,
            border: `1px solid ${busy === s.id ? s.color + "80" : t.border}`,
            borderRadius: "10px",
            overflow: "hidden",
            opacity: busy && busy !== s.id ? 0.55 : 1,
            transition: "all 0.15s",
          }}>
            <button
              onClick={() => trigger(s.id, s.fn, s.label)}
              disabled={!!busy}
              style={{
                width: "100%", background: "transparent",
                border: "none", padding: "10px 12px",
                cursor: busy ? "not-allowed" : "pointer",
                textAlign: "left", fontFamily: "inherit",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: s.color, flexShrink: 0,
                  animation: busy === s.id ? "pulse 0.8s ease-in-out infinite" : "none" }} />
                <span style={{ color: busy === s.id ? s.color : t.textStrong, fontSize: "13px", fontWeight: 600 }}>
                  {busy === s.id ? "Triggering…" : s.label}
                </span>
              </div>
              <div style={{ color: t.textMuted, fontSize: "11px", marginTop: "2px", paddingLeft: "16px" }}>{s.desc}</div>
            </button>
            {/* Extra control (region/ISP selector) */}
            {s.extra && (
              <div style={{ padding: "0 12px 10px", paddingTop: "2px" }}>
                {s.extra}
              </div>
            )}
          </div>
        ))}
      </div>

      {status && (
        <div style={{
          marginTop: "10px", padding: "8px 12px",
          background: status.ok ? "rgba(34,197,94,0.08)" : "rgba(239,68,68,0.08)",
          border: `1px solid ${status.ok ? "rgba(34,197,94,0.25)" : "rgba(239,68,68,0.25)"}`,
          borderRadius: "8px", color: status.ok ? "#22c55e" : "#ef4444",
          fontSize: "12px",
        }}>
          {status.ok ? "✓" : "✗"} {status.msg}
        </div>
      )}
    </div>
  );
}

// ── Regional Banner ────────────────────────────────────────────────────────
export function RegionalBanner({ banner, theme: t }) {
  const [visible, setVisible] = useState(false);
  const [cur, setCur] = useState(null);

  useEffect(() => {
    if (banner && banner.incident_id !== cur?.incident_id) {
      setCur(banner);
      setVisible(true);
      const timeout = setTimeout(() => setVisible(false), 10000);
      return () => clearTimeout(timeout);
    }
  }, [banner]);

  if (!visible || !cur) return null;

  return (
    <div style={{
      position: "fixed", top: "70px", left: "50%", transform: "translateX(-50%)",
      zIndex: 999, background: t.surface, border: "1px solid rgba(239,68,68,0.4)",
      borderRadius: "12px", padding: "14px 20px",
      boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
      display: "flex", alignItems: "center", gap: "14px",
      minWidth: "360px", animation: "slideDown 0.25s ease",
    }}>
      <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#ef4444", animation: "pulse 1s infinite", flexShrink: 0 }} />
      <div style={{ flex: 1 }}>
        <div style={{ color: "#ef4444", fontWeight: 700, fontSize: "13px" }}>Regional Outage Confirmed</div>
        <div style={{ color: t.textMuted, fontSize: "11px", marginTop: "3px" }}>
          Region: <span style={{ color: "#f59e0b" }}>{cur.region}</span>
          {" · "}{cur.atm_ids?.length} ATMs{" · "}
          <span style={{ color: t.accent }}>{cur.incident_id}</span>
        </div>
      </div>
      <button onClick={() => setVisible(false)} style={{ background: t.surfaceAlt, border: `1px solid ${t.border}`, borderRadius: "6px", color: t.textMuted, padding: "4px 10px", cursor: "pointer", fontSize: "12px" }}>✕</button>
    </div>
  );
}

function SectionLabel({ label, t }) {
  return (
    <div style={{ fontSize: "11px", fontWeight: 600, color: t.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "8px", marginTop: "4px" }}>
      {label}
    </div>
  );
}
