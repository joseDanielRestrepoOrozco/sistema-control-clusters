import { useEffect, useRef, useState } from "react";

/**
 * Keeps the door open for `holdMs` every time the PIR goes from idle to motion.
 * A new activation restarts the timer; the timer is not cancelled when the PIR
 * goes back to idle, so the door always completes its 3 s opening.
 */
export function usePirDoor(pir, holdMs = 3000) {
  const [autoOpen, setAutoOpen] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    if (!pir) return;
    setAutoOpen(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAutoOpen(false), holdMs);
  }, [pir, holdMs]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return autoOpen;
}
