const test = require("node:test");
const assert = require("node:assert/strict");
const { createLiveFeed } = require("../src/lib/liveFeed.cjs");
const { watchLive } = require("../src/lib/watchLive.cjs");

test("200 guests share one public calculation and only receive changed snapshots", () => {
  let reads = 0,
    stock = false;
  const feed = createLiveFeed({
    run(role, body, now) {
      assert.equal(role, "guest");
      reads++;
      return { serverTime: now, now, role, stock, hours: {} };
    },
  });
  const messages = [];
  const unsubscribe = Array.from({ length: 200 }, () =>
    feed.subscribe((frame) => messages.push(JSON.parse(frame.slice(6)))),
  );
  assert.equal(reads, 1);
  assert.equal(messages.length, 200);
  feed.invalidate();
  feed.read();
  assert.equal(messages.length, 200);
  unsubscribe.pop()();
  stock = true;
  feed.invalidate();
  feed.read();
  assert.equal(messages.length, 399);
  assert.equal(messages.at(-1).stock, true);
  assert.equal(reads, 3);
  unsubscribe.forEach((stop) => stop());
});

test("Live tab disconnects when hidden and falls back to HTTP on stream errors", async () => {
  const win = new EventTarget();
  const doc = (win.document = new EventTarget());
  doc.visibilityState = "visible";
  const streams = [],
    received = [];
  win.EventSource = class {
    constructor(url) {
      this.url = url;
      streams.push(this);
    }
    close() {
      this.closed = true;
    }
  };
  win.fetch = async () => ({ ok: true, json: async () => ({ role: "guest" }) });
  const stop = watchLive(
    win,
    (data) => received.push(data),
    () => {},
  );
  try {
    assert.match(streams[0].url, /stream=1/);
    streams[0].onmessage({ data: '{"heartbeat":1}' });
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    assert.ok(streams[0].closed);
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    streams[0].onmessage({ data: '{"stale":true}' });
    streams[1].onerror();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(received, [{ role: "guest" }]);
    assert.ok(streams[1].closed);
  } finally {
    stop();
  }
});
