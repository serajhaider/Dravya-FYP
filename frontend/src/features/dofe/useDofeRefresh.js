import { useEffect, useReducer } from 'react';

// The API includes the next Nepal midnight or earlier expiry across all pages.
export function useDofeRefresh(refreshAt, enabled = true) {
  const [revision, refresh] = useReducer((value) => value + 1, 0);
  useEffect(() => {
    if (!enabled) return;
    const onVisible = () => { if (!document.hidden) refresh(); };
    const onRestore = (event) => { if (event.persisted) refresh(); };
    // The server knows the next expiry, but new listings can arrive at any time.
    const poll = setInterval(onVisible, 120_000);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onRestore);
    document.addEventListener('visibilitychange', onVisible);
    const delay = Date.parse(refreshAt) - Date.now();
    // Allow the response to be replaced before another request on a skewed clock.
    const timer = Number.isFinite(delay)
      ? setTimeout(refresh, delay > 0 ? delay : 1000)
      : null;
    return () => {
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onRestore);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, refreshAt]);
  return [revision, refresh];
}
