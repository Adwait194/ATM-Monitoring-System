// App.jsx
import { useState, createContext, useContext } from "react";
import { usePolling } from "./hooks/usePolling";
import { SetupScreen } from "./components/SetupScreen";
import { ATMGrid } from "./components/ATMGrid";
import { ATMDetail } from "./components/ATMDetail";
import { ISPPanel, IncidentPanel, EngineEventFeed, DemoControls, RegionalBanner } from "./components/SidebarWidgets";

export const ThemeContext = createContext("dark");
export const useTheme = () => useContext(ThemeContext);

export const DARK = {
  bg: "#0f1117",
  surface: "#161b27",
  surfaceAlt: "#1e2535",
  surfaceCard: "#1a2130",
  border: "rgba(255,255,255,0.07)",
  text: "#c9d1e0",
  textStrong: "#e8ecf4",
  textMuted: "#64748b",
  accent: "#60a5fa",
  tabActive: "rgba(96,165,250,0.1)",
  inputBg: "#0f1117",
};

export const LIGHT = {
  bg: "#f0f2f7",
  surface: "#ffffff",
  surfaceAlt: "#f5f7fb",
  surfaceCard: "#ffffff",
  border: "rgba(0,0,0,0.08)",
  text: "#374151",
  textStrong: "#111827",
  textMuted: "#9ca3af",
  accent: "#2563eb",
  tabActive: "rgba(37,99,235,0.08)",
  inputBg: "#ffffff",
};

export default function App() {
  const [launched, setLaunched] = useState(false);
  const [atmCount, setAtmCount] = useState(0);
  const [selectedId, setSelected] = useState(null);
  const [theme, setTheme] = useState("dark");
  const [activeTab, setActiveTab] = useState("fleet");

  const { data, error } = usePolling(launched);

  function handleReady(count) {
    setAtmCount(count);
    setLaunched(true);
  }

  if (!launched) return (
    <ThemeContext.Provider value={theme}>
      <SetupScreen onReady={handleReady} onTheme={setTheme} currentTheme={theme} />
    </ThemeContext.Provider>
  );

  const atms = data?.atms || {};
  const atm = selectedId ? atms[selectedId] : null;
  const atmList = Object.values(atms);
  const critCnt = atmList.filter(a => a.health_state === "RED").length;
  const blueCnt = atmList.filter(a => a.health_state === "BLUE").length;
  const greyCnt = atmList.filter(a => a.health_state === "GREY").length;

  const t = theme === "dark" ? DARK : LIGHT;

  return (
    <ThemeContext.Provider value={theme}>
      <div style={{ minHeight: "100vh", height: "100vh", background: t.bg, color: t.text, fontFamily: "'DM Sans', 'Segoe UI', sans-serif", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <GlobalStyles theme={theme} />
        <RegionalBanner banner={data?.regional_banner} theme={t} />

        {/* ── Top bar ── */}
        <header style={{
          padding: "0 24px",
          background: t.surface,
          borderBottom: `1px solid ${t.border}`,
          display: "flex", alignItems: "center", height: "56px", gap: "16px",
          flexShrink: 0,
          boxShadow: theme === "light" ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
        }}>
          {/* Brand */}
          <div style={{ display: "flex", alignItems: "center", gap: "9px", marginRight: "4px" }}>
            <div style={{ width: "28px", height: "28px", borderRadius: "7px", background: "linear-gradient(135deg, #2563eb 0%, #7c3aed 100%)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="1" y="1" width="5" height="5" rx="1" fill="white"/><rect x="8" y="1" width="5" height="5" rx="1" fill="rgba(255,255,255,0.7)"/><rect x="1" y="8" width="5" height="5" rx="1" fill="rgba(255,255,255,0.7)"/><rect x="8" y="8" width="5" height="5" rx="1" fill="white"/></svg>
            </div>
            <span style={{ fontWeight: 700, fontSize: "15px", color: t.textStrong, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>ATM Monitor</span>
          </div>

          <div style={{ width: "1px", height: "20px", background: t.border, flexShrink: 0 }} />

          {/* Nav */}
          <nav style={{ display: "flex", gap: "2px" }}>
            {[{ id: "fleet", label: "Fleet" }, { id: "incidents", label: "Incidents" }, { id: "logs", label: "Engine Log" }].map(tab => (
              <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
                background: activeTab === tab.id ? t.tabActive : "transparent",
                border: "none", borderRadius: "6px",
                padding: "5px 13px", cursor: "pointer",
                fontSize: "13px", fontWeight: activeTab === tab.id ? 600 : 400,
                color: activeTab === tab.id ? t.accent : t.textMuted,
                transition: "all 0.15s",
                fontFamily: "'DM Sans', 'Segoe UI', sans-serif",
                whiteSpace: "nowrap",
              }}>{tab.label}</button>
            ))}
          </nav>

          <div style={{ flex: 1 }} />

          {/* Stats */}
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <Chip label="Fleet" value={atmCount} color={t.textMuted} t={t} />
            {critCnt > 0 && <Chip label="Critical" value={critCnt} color="#ef4444" t={t} />}
            {blueCnt > 0 && <Chip label="Auto-Fix" value={blueCnt} color="#3b82f6" t={t} />}
            {greyCnt > 0 && <Chip label="Maint" value={greyCnt} color="#9ca3af" t={t} />}
            <Chip label="Incidents" value={data?.incident_stats?.open ?? 0} color={data?.incident_stats?.open > 0 ? "#f59e0b" : t.textMuted} t={t} />
          </div>

          {/* Live indicator */}
          <div style={{ display: "flex", alignItems: "center", gap: "5px", padding: "4px 10px", background: t.surfaceAlt, borderRadius: "20px", border: `1px solid ${t.border}` }}>
            <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: error ? "#ef4444" : "#22c55e", animation: "pulse 2s ease-in-out infinite", flexShrink: 0 }} />
            <span style={{ fontSize: "11px", color: t.textMuted }}>{error ? "Disconnected" : "Live"}</span>
          </div>

          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} style={{ background: t.surfaceAlt, border: `1px solid ${t.border}`, borderRadius: "6px", padding: "5px 11px", cursor: "pointer", color: t.textMuted, fontSize: "12px", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            {theme === "dark" ? "☀ Light" : "🌙 Dark"}
          </button>

          <button onClick={() => { setLaunched(false); setSelected(null); }} style={{ background: "transparent", border: `1px solid ${t.border}`, borderRadius: "6px", padding: "5px 12px", cursor: "pointer", color: t.textMuted, fontSize: "12px", fontFamily: "inherit", whiteSpace: "nowrap" }}>
            Reconfigure
          </button>
        </header>

        {/* ── Body ── */}
        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {activeTab === "fleet" && (
            <div style={{ flex: 1, display: "grid", gridTemplateColumns: atm ? "1fr 360px 300px" : "1fr 300px", overflow: "hidden" }}>
              {/* LEFT — ATM grid */}
              <div style={{ padding: "20px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "16px" }}>
                <ISPPanel isps={data?.isps} theme={t} />

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "13px", fontWeight: 600, color: t.textStrong }}>
                    Fleet &mdash; <span style={{ color: t.textMuted, fontWeight: 400 }}>{atmList.length} ATMs</span>
                  </span>
                  <Legend theme={t} />
                </div>

                {!data && !error && (
                  <div style={{ color: t.textMuted, padding: "60px 40px", textAlign: "center", fontSize: "13px" }}>Waiting for simulation data…</div>
                )}
                {error && (
                  <div style={{ color: "#ef4444", padding: "14px 16px", background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", borderRadius: "10px", fontSize: "13px" }}>
                    ⚠ Backend disconnected: {error}
                  </div>
                )}
                {data?.atms && (
                  <ATMGrid atms={data.atms} selectedId={selectedId} onSelect={setSelected} theme={t} />
                )}
              </div>

              {/* CENTRE — Detail */}
              {atm && (
                <div style={{ borderLeft: `1px solid ${t.border}`, overflowY: "auto", padding: "20px 16px", background: t.bg }}>
                  <ATMDetail atm={atm} incidents={data?.incidents} escalatedAtms={data?.escalated_atms} onClose={() => setSelected(null)} theme={t} />
                </div>
              )}

              {/* RIGHT — Demo controls */}
              <div style={{ borderLeft: `1px solid ${t.border}`, background: t.surface, padding: "20px 16px", overflowY: "auto" }}>
                <DemoControls selectedId={selectedId} theme={t} />
              </div>
            </div>
          )}

          {activeTab === "incidents" && (
            <div style={{ flex: 1, padding: "24px", overflowY: "auto" }}>
              <IncidentPanel incidents={data?.incidents || []} stats={data?.incident_stats || {}} theme={t} expanded />
            </div>
          )}

          {activeTab === "logs" && (
            <div style={{ flex: 1, padding: "24px", overflowY: "auto" }}>
              <EngineEventFeed events={data?.engine_events || []} theme={t} expanded />
            </div>
          )}
        </div>
      </div>
    </ThemeContext.Provider>
  );
}

function Chip({ label, value, color, t }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "5px", padding: "3px 10px", background: t.surfaceAlt, borderRadius: "20px", border: `1px solid ${t.border}` }}>
      <span style={{ fontSize: "11px", color: t.textMuted }}>{label}</span>
      <span style={{ fontSize: "12px", fontWeight: 700, color }}>{value}</span>
    </div>
  );
}

function Legend({ theme: t }) {
  const items = [
    { bg: "#22c55e", l: "OK" }, { bg: "#eab308", l: "Degraded" },
    { bg: "#f97316", l: "Investigating" }, { bg: "#3b82f6", l: "Auto-Fix" },
    { bg: "#ef4444", l: "Critical" }, { bg: "#9ca3af", l: "Maintenance" },
  ];
  return (
    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
      {items.map(it => (
        <div key={it.l} style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <div style={{ width: "8px", height: "8px", borderRadius: "2px", background: it.bg }} />
          <span style={{ color: t.textMuted, fontSize: "11px" }}>{it.l}</span>
        </div>
      ))}
    </div>
  );
}

function GlobalStyles({ theme }) {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=DM+Mono:wght@400;500&display=swap');
      * { box-sizing: border-box; margin: 0; padding: 0; }
      ::-webkit-scrollbar { width: 5px; height: 5px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${theme === "dark" ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.12)"}; border-radius: 4px; }
      @keyframes pulse { 0%,100% { opacity:1; transform:scale(1); } 50% { opacity:.5; transform:scale(1.3); } }
      @keyframes slideDown { from { opacity:0; transform:translateX(-50%) translateY(-10px); } to { opacity:1; transform:translateX(-50%) translateY(0); } }
      @keyframes cellPulse { 0%,100% { opacity:1; } 50% { opacity:.7; } }
    `}</style>
  );
}
