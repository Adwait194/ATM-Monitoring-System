// lib/constants.js

export const HEALTH = {
  GREEN:  { label: "Operational",   dot: "#22c55e", solid: "#16a34a", bg: "#16a34a", glow: "#16a34a",  text: "#ffffff" },
  YELLOW: { label: "Degraded",      dot: "#eab308", solid: "#ca8a04", bg: "#ca8a04", glow: "#ca8a04",  text: "#ffffff" },
  ORANGE: { label: "Investigating", dot: "#f97316", solid: "#ea580c", bg: "#ea580c", glow: "#ea580c",  text: "#ffffff" },
  BLUE:   { label: "Auto-Fix",      dot: "#3b82f6", solid: "#2563eb", bg: "#2563eb", glow: "#3b82f6",  text: "#ffffff" },
  RED:    { label: "Critical",      dot: "#ef4444", solid: "#dc2626", bg: "#dc2626", glow: "#ef4444",  text: "#ffffff" },
  GREY:   { label: "Maintenance",   dot: "#9ca3af", solid: "#6b7280", bg: "#6b7280", glow: "#9ca3af",  text: "#ffffff" },
};

export const ROOT_CAUSE = {
  NORMAL_OPERATION: { color: "#22c55e", icon: "✓", resolvable: true,  action: "No action required." },
  NETWORK_FAILURE:  { color: "#eab308", icon: "⟳", resolvable: true,  action: "Engine will switch ISP automatically." },
  REGIONAL_OUTAGE:  { color: "#f97316", icon: "⚠", resolvable: true,  action: "Regional rerouting initiated." },
  HARDWARE_FAILURE: { color: "#ef4444", icon: "✖", resolvable: false, action: "On-site technician required." },
  CASH_DEPLETION:   { color: "#9ca3af", icon: "₿", resolvable: false, action: "Manual cash refill required." },
  USER_ERROR:       { color: "#a78bfa", icon: "!", resolvable: true,  action: "User-side error. No action needed." },
};

export const REGIONS = ["NORTH", "SOUTH", "EAST", "WEST", "CENTRAL"];

export const REGION_COLORS = {
  NORTH:   "#38bdf8",
  SOUTH:   "#a78bfa",
  EAST:    "#34d399",
  WEST:    "#fb923c",
  CENTRAL: "#f472b6",
};
