// Only the public projection is shared. Sessions and receipts never enter the feed.
function createLiveFeed(market) {
  const clients = new Set();
  let view,
    fingerprint,
    expires = 0,
    lastSent = 0,
    timer,
    queued;

  function broadcast(data) {
    const frame = "data: " + JSON.stringify(data) + "\n\n";
    for (const client of clients) client(frame);
    lastSent = Date.now();
  }

  function read() {
    const now = Date.now();
    if (!view || now >= expires || now < view.serverTime) {
      view = market.run("guest", {}, now);
      const { serverTime, now: clock, ...content } = view;
      const key = JSON.stringify([content, view.paused ? clock : null]);
      expires = now + 1000;
      if (!view.setup && !view.ended) {
        for (const at of [
          !view.paused && view.next,
          !view.paused && view.deal?.until,
          view.hours.close,
          view.hours.end,
        ])
          if (at > now) expires = Math.min(expires, at);
      }
      if (clients.size && key !== fingerprint) broadcast(view);
      fingerprint = key;
    }
    return { ...view, serverTime: now, now: view.paused ? view.now : now };
  }

  function schedule() {
    clearTimeout(timer);
    if (!clients.size) return;
    timer = setTimeout(tick, Math.max(10, expires - Date.now()));
    timer.unref();
  }

  function tick() {
    try {
      read();
      if (Date.now() - lastSent >= 5000) broadcast({ heartbeat: Date.now() });
    } catch (error) {
      console.error("Live-Update fehlgeschlagen", error);
      expires = Date.now() + 1000;
    }
    schedule();
  }

  function invalidate() {
    expires = 0;
    if (clients.size && !queued) {
      // Combine sales from multiple tills in the same short burst.
      queued = setTimeout(() => {
        queued = null;
        tick();
      }, 120);
      queued.unref();
    }
  }

  function subscribe(write) {
    const initial = read();
    write("data: " + JSON.stringify(initial) + "\n\n");
    clients.add(write);
    schedule();
    return () => {
      clients.delete(write);
      if (!clients.size) {
        clearTimeout(timer);
        clearTimeout(queued);
        queued = null;
      }
    };
  }
  return { read, subscribe, invalidate };
}

module.exports = { createLiveFeed };
