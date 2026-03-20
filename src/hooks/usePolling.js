// hooks/usePolling.js
import { useState, useEffect, useRef } from "react";
import { fetchStatus } from "../lib/api";

export function usePolling(enabled = true) {
  const [data,  setData]  = useState(null);
  const [error, setError] = useState(null);
  const timer = useRef(null);

  const poll = async () => {
    try {
      const d = await fetchStatus();
      setData(d);
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    if (!enabled) return;
    poll();
    timer.current = setInterval(poll, 2000);
    return () => clearInterval(timer.current);
  }, [enabled]);

  return { data, error };
}
