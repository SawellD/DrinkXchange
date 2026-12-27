// Close background tabs' streams. A non-streaming proxy can still serve normal GETs.
function watchLive(win, receive, online) {
  const url = "/api/market?page=live";
  const doc = win.document;
  let source,
    timer,
    controller,
    retryAt,
    stopped = false;

  function close() {
    clearTimeout(timer);
    source?.close();
    source = null;
    controller?.abort();
    controller = null;
  }

  async function poll() {
    const current = new AbortController();
    controller = current;
    timer = setTimeout(() => current.abort(), 6000);
    try {
      const response = await win.fetch(url, {
        cache: "no-store",
        signal: current.signal,
      });
      if (!response.ok) throw Error("Live");
      const data = await response.json();
      if (current === controller) receive(data);
    } catch {
      if (current === controller) online(false);
    } finally {
      if (current === controller) {
        clearTimeout(timer);
        controller = null;
        timer = setTimeout(
          win.EventSource && Date.now() >= retryAt ? connect : poll,
          1800 + Math.random() * 400,
        );
      }
    }
  }

  function fallback() {
    close();
    retryAt = Date.now() + 60000 + Math.random() * 15000;
    poll();
  }

  function connect() {
    close();
    if (stopped || doc.visibilityState !== "visible") return;
    if (!win.EventSource) return fallback();
    try {
      const stream = new win.EventSource(url + "&stream=1");
      source = stream;
      timer = setTimeout(fallback, 4000);
      stream.onmessage = ({ data }) => {
        if (source !== stream) return;
        clearTimeout(timer);
        timer = setTimeout(fallback, 10000);
        let snapshot;
        try {
          snapshot = JSON.parse(data);
        } catch {
          return fallback();
        }
        if (!snapshot.heartbeat) receive(snapshot);
        else online(true);
      };
      stream.onerror = () => {
        if (source === stream) fallback();
      };
    } catch {
      fallback();
    }
  }

  doc.addEventListener("visibilitychange", connect);
  win.addEventListener("online", connect);
  win.addEventListener("pagehide", close);
  win.addEventListener("pageshow", connect);
  connect();
  return () => {
    stopped = true;
    close();
    doc.removeEventListener("visibilitychange", connect);
    win.removeEventListener("online", connect);
    win.removeEventListener("pagehide", close);
    win.removeEventListener("pageshow", connect);
  };
}
module.exports = { watchLive };
