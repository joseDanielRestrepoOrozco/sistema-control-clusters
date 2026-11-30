import { useCallback, useEffect, useRef, useState } from "react";

const REFRESH_MS = 10000;

/**
 * Reads the gateway event log. Polls while mounted so new events show up
 * without a manual reload, and keeps the last successful list on screen.
 */
export function useEventHistory({ limit = 30, category = "" } = {}) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState("loading");
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++requestId.current;
    const params = new URLSearchParams({ limit: String(limit) });
    if (category) params.set("category", category);

    try {
      const response = await fetch(`/api/events?${params.toString()}`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (id !== requestId.current) return;
      setItems(Array.isArray(data.items) ? data.items : []);
      setTotal(Number(data.total) || 0);
      setStatus("ready");
    } catch {
      if (id === requestId.current) setStatus("error");
    }
  }, [limit, category]);

  useEffect(() => {
    reload();
    const timer = window.setInterval(reload, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  return { items, total, status, reload };
}
