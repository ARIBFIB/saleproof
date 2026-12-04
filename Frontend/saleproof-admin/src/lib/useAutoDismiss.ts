import { useEffect } from "react";

// Status messages fade away by themselves after a few seconds, so an old "Draft saved"
// does not stay on screen and become wrong. Problems (could not, failed, must, ...) stay
// until the next action, so nobody misses them.
const KEEP = /(could not|cannot|can't|failed|error|too large|too many|must |please |skipped|not allowed|unavailable|denied)/i;

export function useAutoDismiss(msg: string, clear: (value: string) => void, ms = 8000): void {
  useEffect(() => {
    if (!msg || KEEP.test(msg)) return;
    const timer = window.setTimeout(() => clear(""), ms);
    return () => window.clearTimeout(timer);
  }, [msg, clear, ms]);
}
