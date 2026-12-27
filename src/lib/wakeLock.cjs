function watchDisplay(win, update) {
  const doc = win.document;
  const api = win.navigator.wakeLock;
  if (!win.isSecureContext || !api?.request) {
    update(win.isSecureContext ? "unsupported" : "http");
    return () => {};
  }

  let active = true;
  let present = true;
  let pending = false;
  let lock = null;
  const visible = () => active && present && doc.visibilityState === "visible";

  async function sync() {
    if (!visible()) {
      const previous = lock;
      lock = null;
      if (active) update("paused");
      if (previous) await previous.release().catch(() => {});
      return;
    }
    if (pending || lock) return;
    pending = true;
    try {
      const next = await api.request("screen");
      if (!visible()) {
        next.release().catch(() => {});
        return;
      }
      if (next.released) return update("paused");
      lock = next;
      next.addEventListener(
        "release",
        () => {
          if (lock !== next) return;
          lock = null;
          update("paused");
        },
        { once: true },
      );
      update("on");
    } catch {
      if (active) update("paused");
    } finally {
      pending = false;
    }
  }

  const hide = () => {
    present = false;
    sync();
  };
  const show = () => {
    present = true;
    sync();
  };
  doc.addEventListener("visibilitychange", sync);
  doc.addEventListener("fullscreenchange", sync);
  win.addEventListener("pagehide", hide);
  win.addEventListener("pageshow", show);
  sync();
  return () => {
    active = false;
    doc.removeEventListener("visibilitychange", sync);
    doc.removeEventListener("fullscreenchange", sync);
    win.removeEventListener("pagehide", hide);
    win.removeEventListener("pageshow", show);
    sync();
  };
}

module.exports = { watchDisplay };
