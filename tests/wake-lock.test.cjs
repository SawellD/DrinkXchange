const test = require("node:test");
const assert = require("node:assert/strict");
const { watchDisplay } = require("../src/lib/wakeLock.cjs");
const tick = () => new Promise((resolve) => setImmediate(resolve));

function browser() {
  const win = new EventTarget();
  win.document = Object.assign(new EventTarget(), {
    visibilityState: "visible",
  });
  win.isSecureContext = true;
  const locks = [];
  win.navigator = {
    wakeLock: {
      async request(type) {
        assert.equal(type, "screen");
        const lock = new EventTarget();
        lock.release = async () => {
          lock.released = true;
          lock.dispatchEvent(new Event("release"));
        };
        locks.push(lock);
        return lock;
      },
    },
  };
  return { win, locks, doc: win.document };
}

test("live display follows visibility and page lifecycle without duplicate locks", async () => {
  const { win, locks, doc } = browser();
  const stop = watchDisplay(win, () => {});
  doc.dispatchEvent(new Event("fullscreenchange"));
  await tick();
  assert.equal(locks.length, 1);
  doc.visibilityState = "hidden";
  doc.dispatchEvent(new Event("visibilitychange"));
  assert.ok(locks[0].released);
  doc.visibilityState = "visible";
  doc.dispatchEvent(new Event("visibilitychange"));
  await tick();
  win.dispatchEvent(new Event("pagehide"));
  assert.ok(locks[1].released);
  win.dispatchEvent(new Event("pageshow"));
  await tick();
  stop();
  win.dispatchEvent(new Event("pageshow"));
  assert.ok(locks[2].released);
  assert.equal(locks.length, 3);
});

test("leaving during a pending request releases the late lock", async () => {
  const { win, locks } = browser();
  watchDisplay(win, () => assert.fail())();
  await tick();
  assert.ok(locks[0].released);
});

test("HTTP and unsupported browsers report unavailable", () => {
  const { win } = browser();
  win.isSecureContext = false;
  watchDisplay(win, (s) => assert.equal(s, "http"))();
  win.isSecureContext = true;
  delete win.navigator.wakeLock;
  watchDisplay(win, (s) => assert.equal(s, "unsupported"))();
});

test("denial and system release pause until another request", async () => {
  const { win, doc, locks } = browser();
  const api = win.navigator.wakeLock;
  const request = api.request;
  api.request = async () => {
    throw new Error("Battery saver");
  };
  const states = [];
  const stop = watchDisplay(win, (s) => states.push(s));
  await tick();
  api.request = request;
  doc.dispatchEvent(new Event("fullscreenchange"));
  await tick();
  await locks[0].release();
  assert.deepEqual(states, ["paused", "on", "paused"]);
  stop();
});
