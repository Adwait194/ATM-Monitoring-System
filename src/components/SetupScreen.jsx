// SetupScreen.jsx — Professional configuration screen
// Aesthetic: precision industrial · dark-first · architectural clarity
import { useState, useEffect } from "react";
import { configureSystem } from "../lib/api";

const PRESETS = [
  { count: 4, label: "Micro", tag: "Demo", icon: "◈" },
  { count: 8, label: "Small", tag: "Dev", icon: "◈◈" },
  { count: 15, label: "Standard", tag: "Recommended", icon: "◈◈◈" },
  { count: 25, label: "Large", tag: "Multi-region", icon: "◈◈◈◈" },
  { count: 40, label: "Enterprise", tag: "Stress", icon: "◈◈◈◈◈" },
];

const REGION_NAMES = ["NORTH", "SOUTH", "EAST", "WEST", "CENTRAL"];

function getRegionDistribution(count) {
  const dist = {};
  REGION_NAMES.forEach((r, i) => {
    dist[r] = Math.floor(count / 5) + (i < count % 5 ? 1 : 0);
  });
  return dist;
}

export function SetupScreen({ onReady, onTheme, currentTheme }) {
  const [count, setCount] = useState(15);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [tick, setTick] = useState(0);

  // Animated ticker
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1200);
    return () => clearInterval(id);
  }, []);

  const isDark = currentTheme !== "light";
  const regionDist = getRegionDistribution(count);

  async function launch() {
    setLoading(true);
    setError(null);
    try {
      await configureSystem(count);
      onReady(count);
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  }

  // Colour scheme
  const C = isDark ? {
    pageBg: "#080c14",
    panelBg: "#0d1422",
    surfaceBg: "#111827",
    border: "#1e2d45",
    borderAlt: "#243044",
    accent: "#3b82f6",
    accentGlow: "rgba(59,130,246,0.15)",
    accentHard: "#60a5fa",
    green: "#10b981",
    textHigh: "#f1f5f9",
    textMid: "#94a3b8",
    textLow: "#475569",
    tag: "#1e3a5f",
    tagText: "#60a5fa",
  } : {
    pageBg: "#f0f4f8",
    panelBg: "#ffffff",
    surfaceBg: "#f8fafc",
    border: "#e2e8f0",
    borderAlt: "#cbd5e1",
    accent: "#2563eb",
    accentGlow: "rgba(37,99,235,0.08)",
    accentHard: "#1d4ed8",
    green: "#059669",
    textHigh: "#0f172a",
    textMid: "#475569",
    textLow: "#94a3b8",
    tag: "#dbeafe",
    tagText: "#1d4ed8",
  };

  const statusDots = ["ONLINE", "SYNCED", "ML READY"];
  const currentStatus = statusDots[tick % statusDots.length];

  return (
    <div style={{
      minHeight: "100vh",
      background: C.pageBg,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'DM Sans', 'Segoe UI', system-ui, sans-serif",
      padding: "24px",
      position: "relative",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300;9..40,400;9..40,500;9..40,600;9..40,700&family=DM+Mono:wght@400;500&display=swap');
        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes blink { 0%,49%{opacity:1} 50%,100%{opacity:0} }
        @keyframes slideUp { from{opacity:0;transform:translateY(12px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse-ring { 0%{transform:scale(1);opacity:1} 100%{transform:scale(1.8);opacity:0} }
        .setup-card { animation: slideUp 0.4s ease both; }
        .preset-btn:hover { transform: translateY(-1px); }
        .launch-btn:hover:not(:disabled) { filter: brightness(1.08); transform: translateY(-1px); }
        .launch-btn:active:not(:disabled) { transform: translateY(0); }
      `}</style>

      {/* Corner — theme toggle */}
      <button
        onClick={() => onTheme(isDark ? "light" : "dark")}
        style={{
          position: "absolute", top: "20px", right: "20px",
          background: C.surfaceBg, border: `1px solid ${C.border}`,
          borderRadius: "8px", padding: "6px 14px",
          color: C.textMid, fontSize: "12px", fontWeight: 500,
          cursor: "pointer", letterSpacing: "0.03em",
          fontFamily: "inherit", transition: "all 0.15s",
        }}
      >
        {isDark ? "☀ Light" : "🌙 Dark"}
      </button>

      {/* Main card */}
      <style>
        {`
      .setup-card::-webkit-scrollbar {
        display: none;
      }
    `}
      </style>
      <div
        className="setup-card"
        style={{
          background: C.panelBg,
          border: `1px solid ${C.border}`,
          borderRadius: "20px",
          width: "100%",
          maxWidth: "640px",
          maxHeight: "95vh",
          overflowY: "auto",

          boxShadow: isDark
            ? "0 32px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.04)"
            : "0 8px 48px rgba(0,0,0,0.10), 0 2px 8px rgba(0,0,0,0.06)",

          overflowX: "hidden",
        }}
      >

        {/* ── Top status bar ── */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "14px 24px",
          borderBottom: `1px solid ${C.border}`,
          background: isDark ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <div style={{
              width: "7px", height: "7px", borderRadius: "50%",
              background: C.green,
              boxShadow: `0 0 8px ${C.green}`,
              position: "relative",
            }}>
              <div style={{
                position: "absolute", inset: 0,
                borderRadius: "50%",
                background: C.green,
                animation: "pulse-ring 1.5s ease-out infinite",
              }} />
            </div>
            <span style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.1em", color: C.green, fontFamily: "'DM Mono', monospace" }}>
              SYSTEM {currentStatus}
            </span>
          </div>
          <div style={{ display: "flex", gap: "16px" }}>
            {[
              { label: "sklearn", value: "1.8.0" },
              { label: "model", value: "RF·15F" },
              { label: "F1", value: "0.987" },
            ].map(s => (
              <div key={s.label} style={{ textAlign: "right" }}>
                <span style={{ fontSize: "10px", color: C.textLow, fontFamily: "'DM Mono', monospace" }}>{s.label} </span>
                <span style={{ fontSize: "10px", fontWeight: 600, color: C.textMid, fontFamily: "'DM Mono', monospace" }}>{s.value}</span>
              </div>
            ))}
          </div>
        </div>

        {/* ── Body ── */}
        <div style={{ padding: "36px 32px 32px" }}>

          {/* Title block */}
          <div style={{ marginBottom: "32px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "14px", marginBottom: "12px" }}>
              {/* Logo mark */}
              <div style={{
                width: "44px", height: "44px", flexShrink: 0,
                borderRadius: "12px",
                background: `linear-gradient(135deg, ${C.accent}, #7c3aed)`,
                display: "flex", alignItems: "center", justifyContent: "center",
                boxShadow: `0 4px 16px ${C.accentGlow}`,
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M3 4h18v3H3zm0 13h18v3H3zm0-6.5h8v3H3zm10 0h8v3h-8z" fill="white" fillOpacity="0.9" />
                </svg>
              </div>
              <div>
                <h1 style={{
                  fontSize: "22px", fontWeight: 700, color: C.textHigh,
                  letterSpacing: "-0.025em", lineHeight: 1.2,
                }}>
                  ATM Monitoring System
                </h1>
                <p style={{ fontSize: "12px", color: C.textMid, marginTop: "3px", letterSpacing: "0.01em" }}>
                  ML-powered fault detection · Dual ISP failover · Predictive alerting
                </p>
              </div>
            </div>

            {/* Feature pills */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "14px" }}>
              {[
                "RandomForest · 12,780 records",
                "6 failure classes",
                "Delta-feature ML",
                "Predictive alerts",
                "Smart ISP routing",
                "MTTR tracking",
              ].map(f => (
                <span key={f} style={{
                  fontSize: "11px", fontWeight: 500,
                  background: C.tag, color: C.tagText,
                  borderRadius: "6px", padding: "3px 10px",
                  letterSpacing: "0.02em",
                }}>
                  {f}
                </span>
              ))}
            </div>
          </div>

          {/* ── Section: Fleet Size ── */}
          <div style={{ marginBottom: "24px" }}>
            <div style={{
              display: "flex", justifyContent: "space-between", alignItems: "baseline",
              marginBottom: "12px",
            }}>
              <span style={{
                fontSize: "11px", fontWeight: 600, letterSpacing: "0.1em",
                color: C.textLow, textTransform: "uppercase",
              }}>
                Fleet Size
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: "4px" }}>
                <span style={{ fontSize: "28px", fontWeight: 700, color: C.accentHard, letterSpacing: "-0.02em", lineHeight: 1 }}>
                  {count}
                </span>
                <span style={{ fontSize: "13px", color: C.textMid, fontWeight: 500 }}>ATMs</span>
              </div>
            </div>

            {/* Preset grid */}
            <div style={{
              display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "8px",
              marginBottom: "14px",
            }}>
              {PRESETS.map(p => {
                const active = count === p.count;
                return (
                  <button
                    key={p.count}
                    className="preset-btn"
                    onClick={() => setCount(p.count)}
                    style={{
                      background: active ? C.accentGlow : C.surfaceBg,
                      border: `1px solid ${active ? C.accent : C.border}`,
                      borderRadius: "10px",
                      padding: "12px 6px 10px",
                      cursor: "pointer",
                      transition: "all 0.15s",
                      fontFamily: "inherit",
                      position: "relative",
                    }}
                  >
                    {active && (
                      <div style={{
                        position: "absolute", top: "4px", right: "4px",
                        width: "6px", height: "6px",
                        borderRadius: "50%", background: C.accent,
                      }} />
                    )}
                    <div style={{
                      fontSize: "16px", fontWeight: 700,
                      color: active ? C.accentHard : C.textHigh,
                      lineHeight: 1.2, marginBottom: "4px",
                    }}>
                      {p.count}
                    </div>
                    <div style={{ fontSize: "10px", fontWeight: 600, color: active ? C.accent : C.textMid }}>
                      {p.label}
                    </div>
                    {p.tag === "Recommended" && (
                      <div style={{
                        position: "absolute", top: "-8px", left: "50%", transform: "translateX(-50%)",
                        background: C.green, color: "#fff",
                        fontSize: "8px", fontWeight: 700, letterSpacing: "0.05em",
                        padding: "1px 6px", borderRadius: "4px",
                      }}>
                        REC
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Range slider */}
            <input
              type="range" min={4} max={50} value={count}
              onChange={e => setCount(Number(e.target.value))}
              style={{ width: "100%", accentColor: C.accent, cursor: "pointer", height: "4px" }}
            />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "4px" }}>
              <span style={{ fontSize: "10px", color: C.textLow, fontFamily: "'DM Mono', monospace" }}>4</span>
              <span style={{ fontSize: "10px", color: C.textLow, fontFamily: "'DM Mono', monospace" }}>50</span>
            </div>
          </div>

          {/* ── Section: Region Distribution ── */}
          <div style={{
            background: C.surfaceBg,
            border: `1px solid ${C.border}`,
            borderRadius: "12px",
            padding: "18px 20px",
            marginBottom: "24px",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <span style={{
                fontSize: "11px", fontWeight: 600, letterSpacing: "0.08em",
                color: C.textLow, textTransform: "uppercase",
              }}>
                Region Distribution
              </span>
              <span style={{ fontSize: "11px", color: C.textMid, fontFamily: "'DM Mono', monospace" }}>
                {REGION_NAMES.length} regions · ISP A/B mesh
              </span>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {REGION_NAMES.map((region, i) => {
                const n = regionDist[region];
                const pct = Math.round((n / count) * 100);
                const REGION_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#8b5cf6", "#ef4444"];
                const color = REGION_COLORS[i];
                return (
                  <div key={region} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{
                      width: "52px", fontSize: "10px", fontWeight: 700,
                      letterSpacing: "0.08em", color: color,
                      fontFamily: "'DM Mono', monospace",
                    }}>
                      {region}
                    </div>
                    <div style={{ flex: 1, height: "6px", background: C.border, borderRadius: "3px", overflow: "hidden" }}>
                      <div style={{
                        height: "100%", width: `${pct}%`,
                        background: color, borderRadius: "3px",
                        transition: "width 0.3s ease",
                        opacity: 0.85,
                      }} />
                    </div>
                    <div style={{
                      width: "28px", textAlign: "right",
                      fontSize: "12px", fontWeight: 600, color: C.textMid,
                      fontFamily: "'DM Mono', monospace",
                    }}>
                      {n}
                    </div>
                    <div style={{ width: "32px", textAlign: "right", fontSize: "10px", color: C.textLow }}>
                      {pct}%
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ATM mini grid preview */}
            <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: `1px solid ${C.border}` }}>
              <div style={{ fontSize: "10px", color: C.textLow, marginBottom: "8px", letterSpacing: "0.05em" }}>
                ATM GRID PREVIEW
              </div>
              <ATMPreviewGrid count={count} isDark={isDark} colors={{
                green: C.green, accent: C.accent, textLow: C.textLow, border: C.border,
              }} />
            </div>
          </div>

          {/* Error */}
          {error && (
            <div style={{
              background: "rgba(239,68,68,0.07)", border: "1px solid rgba(239,68,68,0.25)",
              borderRadius: "10px", padding: "12px 16px",
              color: "#f87171", fontSize: "12px", marginBottom: "16px",
              display: "flex", alignItems: "center", gap: "10px",
            }}>
              <span style={{ fontSize: "16px" }}>⚠</span>
              <span>{error} — is the backend running on <code style={{ fontFamily: "'DM Mono',monospace", background: "rgba(239,68,68,0.1)", padding: "1px 6px", borderRadius: "4px" }}>localhost:8000</code>?</span>
            </div>
          )}

          {/* Launch button */}
          <button
            className="launch-btn"
            onClick={launch}
            disabled={loading}
            style={{
              width: "100%", padding: "15px",
              background: loading
                ? (isDark ? "#1e3a5f" : "#bfdbfe")
                : `linear-gradient(135deg, ${C.accent}, #6366f1)`,
              border: "none", borderRadius: "12px",
              color: loading ? C.textMid : "#fff",
              fontSize: "14px", fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.2s",
              fontFamily: "inherit",
              letterSpacing: "0.01em",
              boxShadow: loading ? "none" : `0 4px 20px ${C.accentGlow}, 0 2px 6px rgba(99,102,241,0.2)`,
              display: "flex", alignItems: "center", justifyContent: "center", gap: "10px",
            }}
          >
            {loading ? (
              <>
                <Spinner />
                Initialising simulation…
              </>
            ) : (
              <>
                Launch {count}-ATM Fleet
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M5 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </>
            )}
          </button>

          {/* Footer note */}
          <p style={{
            textAlign: "center", marginTop: "14px",
            fontSize: "11px", color: C.textLow, letterSpacing: "0.02em",
          }}>
            Backend must be running on{" "}
            <span style={{ fontFamily: "'DM Mono', monospace", color: C.textMid }}>localhost:8000</span>
            {" "}·{" "}
            <span style={{ fontFamily: "'DM Mono', monospace", color: C.textMid }}>python main.py</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function ATMPreviewGrid({ count, isDark, colors }) {
  const HEALTH_COLORS = ["#10b981", "#10b981", "#10b981", "#10b981", "#f59e0b", "#10b981", "#10b981", "#3b82f6", "#10b981", "#10b981", "#ef4444", "#10b981"];
  const cols = Math.min(20, Math.ceil(Math.sqrt(count * 2.2)));
  return (
    <div style={{
      display: "grid",
      gridTemplateColumns: `repeat(${cols}, 1fr)`,
      gap: "3px",
    }}>
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          title={`ATM-${String(i + 1).padStart(3, "0")}`}
          style={{
            height: "10px",
            borderRadius: "3px",
            background: HEALTH_COLORS[i % HEALTH_COLORS.length],
            opacity: isDark ? 0.65 : 0.55,
            transition: "opacity 0.3s",
          }}
        />
      ))}
    </div>
  );
}

function Spinner() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" style={{ animation: "spin 1s linear infinite" }}>
      <style>{"@keyframes spin{to{transform:rotate(360deg)}}"}</style>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2.5" strokeOpacity="0.25" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
