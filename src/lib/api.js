// lib/api.js
const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

async function req(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`);
  return res.json();
}

export const configureSystem = (atm_count) =>
  req("/api/configure", { method: "POST", body: JSON.stringify({ atm_count }) });

export const fetchStatus = () => req("/api/status");
export const fetchConfig = () => req("/api/config");

export const refillAtm      = (id) => req(`/api/atm/${id}/refill`,      { method: "POST" });
export const acknowledgeAtm = (id) => req(`/api/atm/${id}/acknowledge`, { method: "POST" });

const demo = (name, body = {}) =>
  req(`/api/demo/${name}`, { method: "POST", body: JSON.stringify(body) });

export const demoNetworkFailure  = (id)       => demo("network_failure",  { target_atm: id });
export const demoRegionalOutage  = (region)   => demo("regional_outage",  { target_region: region });
export const demoHardwareFailure = (id)       => demo("hardware_failure", { target_atm: id });
export const demoCashDepletion   = (id)       => demo("cash_depletion",   { target_atm: id });
export const demoIspDegradation  = (isp)      => demo("isp_degradation",  { target_isp: isp });
export const demoReset           = ()         => demo("reset");
