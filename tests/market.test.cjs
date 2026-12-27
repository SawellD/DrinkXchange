const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { create, validate } = require("../src/lib/market.cjs");
const minute = 60000;
function setup() {
  const { run } = create(":memory:", 0, true);
  const read = (n = 0) => run("admin", {}, n * minute);
  const s = run("admin", { action: "reset", event: read().event }, 0);
  const act = (n, action, params = {}, role = "admin") =>
    run(role, { action, event: s.event, rev: s.rev, ...params }, n * minute);
  const order = (ids, deal = null) => ({
    deal,
    id: randomUUID(),
    items: ids.map((id) => ({ id, n: 1 })),
  });
  return { run, read, act, order, s };
}
test("Stock is admin-only and blocks new sales without changing receipts", () => {
  const { act, order, read, run } = setup();
  const original = order(["1", "3"]);
  const stock = { id: "1", soldOut: true };
  act(1, "buy", original, "seller");
  for (const role of ["guest", "seller"])
    assert.throws(() => act(2, "stock", stock, role), /anmelden/);
  act(2, "stock", stock);
  for (const role of ["guest", "seller", "admin"]) {
    const drink = run(role, {}, 2 * minute).drinks[0];
    assert.equal(drink.soldOut, true);
    assert.equal(drink.level, null);
  }
  assert.throws(
    () => act(3, "buy", order(["2", "1"]), "seller"),
    /ausverkauft/,
  );
  assert.throws(
    () => act(3, "correct", { id: original.id, counts: [2, 1] }, "seller"),
    /ausverkauft/,
  );
  assert.throws(() => act(3, "offer", { id: "1" }));
  act(4, "buy", original, "seller");
  assert.equal(read(4).admin.qty, 2);
  act(4, "stock", { ...stock, soldOut: false });
  act(5, "buy", order(["1"]), "seller");
  assert.equal(read(5).admin.qty, 3);
});
test("Stock changes preserve other offers and apply for one event only", () => {
  const { act, read, order } = setup();
  act(1, "buy", order(["1", "2", "3", "4"]));
  act(2, "stock", { id: "5", soldOut: true });
  assert.equal(read(30).deal.id, "6");
  act(31, "stock", { id: "2", soldOut: true });
  assert.equal(read(31).deal.id, "6");
  const after = act(32, "stock", { id: "6", soldOut: true });
  assert.equal(after.deal, null);
  assert.equal(after.admin.history[0].until, 32 * minute);
  const configured = act(33, "config", { c: after.admin.c });
  assert.equal(configured.drinks[5].soldOut, true);
  const next = act(34, "reset", { rev: configured.rev });
  assert.equal(
    next.drinks.some((d) => d.soldOut),
    false,
  );
});
test("No crash or countdown when all candidates are sold out", () => {
  const { act, read, order, s } = setup();
  act(1, "buy", order(["1"]));
  for (const d of s.drinks) act(2, "stock", { id: d.id, soldOut: true });
  assert.equal(read(29).upcoming, false);
  assert.equal(read(30).deal, null);
});
test("Zero sales win, half-open intervals, discount and expiry", () => {
  const { act, read, order } = setup();
  act(29.99, "buy", order(["1", "2", "3", "5", "6"]), "seller");
  assert.equal(read(29.999).deal, null);
  assert.equal(read(30).deal.id, "4");
  assert.equal(read(30).admin.round, 0);
  act(30, "buy", order(["4"], "4"));
  assert.equal(read(39.99).admin.income, 20);
  assert.equal(read(40).deal, null);
  assert.equal(read(40).admin.round, 1);
  assert.notEqual(read(60).deal.id, "4");
});
test("No public quantities, only admin changes settings", () => {
  const { run, act, order } = setup();
  act(1, "buy", order(["1"]));
  for (const role of ["guest", "seller"]) {
    const view = run(role, {}, minute);
    assert.equal(view.admin, undefined);
    assert.deepEqual(Object.keys(view.drinks[0]), [
      "id",
      "name",
      "price",
      "icon",
      "level",
    ]);
    assert.throws(() => act(1, "reset", {}, role));
  }
  assert.throws(() => act(2, "buy", order(["2"]), "guest"));
});
test("Idempotent retries, cancellation and empty round", () => {
  const { act, order, read } = setup();
  const b = order(["1"]);
  act(1, "buy", b);
  act(2, "buy", b);
  assert.equal(read(3).admin.qty, 1);
  act(4, "undo", { id: b.id });
  assert.equal(read(30).deal, null);
  assert.equal(read(30).admin.qty, 0);
});
test("Equal ranks rotate and pause freezes timers", () => {
  const { act, order, read } = setup();
  act(1, "buy", order(["1", "2", "3", "4"]));
  const first = read(30).deal.id;
  act(34, "pause");
  act(44, "pause");
  assert.equal(read(49).deal.until, 50 * minute);
  act(51, "buy", order(["1", "2", "3", "4"]));
  assert.equal(read(69).deal, null);
  assert.notEqual(read(70).deal.id, first);
  assert.equal(read(70).next, 100 * minute);
});
test("Reject fractional tokens and exclude inactive drinks", () => {
  const { s, act, read, order } = setup();
  const c = s.admin.c;
  c.drinks[0].price = 2.5;
  assert.throws(() => validate(c));
  c.drinks[0].price = 2;
  c.drinks[0].active = false;
  c.drinks[1].eligible = false;
  const r = act(0, "config", { c });
  act(2, "buy", { ...order(["3", "4", "5"]), rev: r.rev });
  assert.equal(read(30).deal.id, "6");
});
test("Sales at expired prices are rejected, downtime does not extend deals", () => {
  const { act, order, read } = setup();
  act(1, "buy", order(["1", "2", "3", "4", "5"]));
  assert.throws(() => act(41, "buy", order(["6"], "6")));
  assert.equal(read(500).deal, null);
  assert.equal(read(500).admin.history.length, 1);
  assert.equal(read(500).next, 510 * minute);
});
test("Fullscreen caption updates without touching prices or the current offer", () => {
  const { act, read, run } = setup();
  const initial = act(1, "offer", { id: "1" });
  assert.throws(() => act(2, "banner", { text: "Test" }, "seller"));
  assert.throws(() => act(2, "banner", { text: "a".repeat(65) }));
  const after = act(2, "banner", { text: "  Zeltdisco 2026  " });
  assert.deepEqual(after.deal, initial.deal);
  assert.equal(after.rev, initial.rev);
  assert.equal(run("guest", {}, 2 * minute).banner, "Zeltdisco 2026");
  assert.equal(act(3, "banner", { text: " " }).banner, "");
});
test("Scheduled event starts once on time, even from pause, with empty counts", () => {
  const { act, read, order, s } = setup();
  act(1, "buy", order(["1"]));
  act(2, "theme", { theme: "brome" });
  act(3, "schedule", { title: "JG Brome", at: 60 * minute });
  act(4, "pause");
  assert.equal(read(59.99).event, s.event);
  const started = read(60);
  assert.notEqual(started.event, s.event);
  assert.equal(started.title, "JG Brome");
  assert.equal(started.theme, "brome");
  assert.equal(started.admin.qty, 0);
  assert.equal(started.paused, false);
  assert.equal(started.demo, false);
  assert.equal(started.plan, null);
  assert.equal(started.next, 90 * minute);
  assert.equal(read(61).event, started.event);
  assert.throws(() => act(62, "buy", order(["2"])));
});
test("Plan can be moved and cancelled, past dates and unauthorized edits fail", () => {
  const { act, read, s } = setup();
  const p = { title: "Abend", at: 10 * minute };
  assert.throws(() => act(1, "schedule", p, "seller"));
  assert.throws(() => act(1, "schedule", { ...p, at: 1 }));
  act(2, "schedule", p);
  act(3, "schedule", { ...p, at: 30 * minute });
  assert.equal(read(12).event, s.event);
  act(14, "cancelSchedule");
  assert.equal(read(31).event, s.event);
});
test("Theme changes preserve offers, sales and scheduled dates", () => {
  const { act, order, read } = setup();
  const plan = { title: "Nacht", at: 50 * minute };
  act(1, "schedule", plan);
  act(2, "buy", order(["2"]));
  const before = act(3, "offer", { id: "2" });
  assert.equal(before.theme, "standard");
  assert.throws(() => act(4, "theme", { theme: "brome" }, "seller"));
  assert.throws(() => act(4, "theme", { theme: "other" }));
  const after = act(4, "theme", { theme: "brome" });
  assert.deepEqual(after.deal, before.deal);
  assert.equal(after.admin.qty, 1);
  assert.deepEqual(after.plan, plan);
  assert.equal(act(5, "theme", { theme: "standard" }).theme, "standard");
  assert.equal(read(115).next, 140 * minute);
});
test("Indicator is admin-only and independent of theme, plan, counts and offer", () => {
  const { act, order, read, run } = setup();
  const plan = { title: "Brome", at: 50 * minute };
  act(1, "schedule", plan);
  act(2, "buy", order(["2"]));
  act(3, "theme", { theme: "brome" });
  const before = act(4, "offer", { id: "2" });
  assert.equal(before.indicator, "bar");
  assert.throws(() => act(5, "indicator", { indicator: "dial" }, "seller"));
  assert.throws(() => act(5, "indicator", { indicator: "invalid" }));
  for (const indicator of ["led", "bar", "dial"]) {
    const after = act(5, "indicator", { indicator });
    assert.deepEqual(after.deal, before.deal);
    assert.deepEqual(after.drinks, before.drinks);
    assert.equal(after.admin.qty, 1);
    assert.equal(after.theme, "brome");
    assert.deepEqual(after.plan, plan);
    assert.equal(run("guest", {}, 5 * minute).indicator, indicator);
  }
  assert.equal(read(51).indicator, "dial");
});
test("Welcome, secret ranks, last offer, bar close and event end across midnight", () => {
  const { act, run } = setup();
  const base = Date.UTC(2026, 11, 27, 23, 30);
  const demo = act(0, "reset", { demo: true });
  const hours = {
    doors: base - 1000,
    last: base + 30 * minute,
    close: base + 45 * minute,
    end: base + 60 * minute,
  };
  run(
    "admin",
    { action: "schedule", title: "Test", event: demo.event, at: base, hours },
    base - 2000,
  );
  assert.equal(run("guest", {}, base - 1500).waiting, false);
  assert.equal(run("guest", {}, base - 500).waiting, true);
  const m = run("guest", {}, base);
  const post = (offset, action, params = {}) =>
    run(
      "admin",
      { event: m.event, rev: m.rev, action, ...params },
      base + offset * minute,
    );
  post(0, "appearance", { display: { secret: 2 } });
  post(1, "buy", { id: randomUUID(), deal: null, items: [{ id: "1", n: 1 }] });
  const secret = run("guest", {}, base + 29 * minute);
  assert.ok(
    secret.secret && secret.drinks.every((x) => x.level === null && !x.trace),
  );
  assert.ok(run("guest", {}, base + 30 * minute).deal);
  assert.ok(run("guest", {}, base + 45 * minute).normalOnly);
  post(46, "buy", { id: randomUUID(), deal: null, items: [{ id: "1", n: 1 }] });
  assert.throws(() =>
    post(60, "buy", {
      id: randomUUID(),
      deal: null,
      items: [{ id: "1", n: 1 }],
    }),
  );
  assert.ok(run("guest", {}, base + 60 * minute).ended);
});
test("Sellers can only correct own orders in the open round at the original price", () => {
  const { act, order, s, run, read } = setup();
  act(0, "bars", { bars: ["Nord", "Süd"] });
  act(1, "offer", { id: "1" });
  const b = order(["1"], "1");
  const sale = (actor, action, extra) =>
    run(
      "seller",
      { event: s.event, rev: s.rev, ...extra, action },
      12 * minute,
      actor,
      "Nord",
    );
  run(
    "seller",
    { event: s.event, rev: s.rev, ...b, action: "buy" },
    2 * minute,
    "a",
    "Nord",
  );
  assert.throws(() => sale("b", "undo", { id: b.id }));
  assert.throws(() => sale("b", "correct", { id: b.id, counts: [3] }));
  const v = sale("a", "correct", { id: b.id, counts: [3] });
  assert.equal(v.recent[0].items[0].price, 1);
  assert.equal(read(12).admin.byBar[0].income, 3);
  assert.equal(run("seller", {}, 12 * minute, "b").recent.length, 0);
  assert.throws(() =>
    run(
      "seller",
      { event: s.event, action: "correct", id: b.id, counts: [4] },
      31 * minute,
      "a",
    ),
  );
});
test("Local backup restores state and sales without login data", (t) => {
  const fs = require("node:fs"),
    path = require("node:path");
  const dir = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "dx-test-"),
  );
  const { db, run } = create(":memory:", 0, true);
  const storage = require("../src/lib/backup.cjs").backups(db, dir);
  const before = run("admin", {}, 0);
  const name = storage.save();
  const copy = require("better-sqlite3")(storage.file(name), {
    readonly: true,
  });
  assert.equal(
    copy.prepare("SELECT name FROM sqlite_master WHERE name='sessions'").get(),
    undefined,
  );
  copy.close();
  run("admin", { action: "reset", event: before.event }, 1);
  storage.restore(name);
  assert.equal(run("admin", {}, 2).admin.qty, before.admin.qty);
  assert.notEqual(run("admin", {}, 2).rev, before.rev);
  assert.equal(storage.list().length, 2);
  db.close();
  assert.throws(() => storage.remove("../" + name));
  for (const n of storage.list()) storage.remove(n);
  assert.deepEqual(storage.list(), []);
  fs.rmdirSync(path.join(dir, "backups"));
  fs.rmdirSync(dir);
});
test("All new themes and rank charts keep public data relative", () => {
  const { act, order, run } = setup();
  act(1, "buy", order(["1"]));
  for (const theme of ["neon", "gold", "ice", "street"])
    assert.equal(act(2, "theme", { theme }).theme, theme);
  for (const indicator of ["trend", "curve"]) {
    act(3, "indicator", { indicator });
    const data = run("guest", {}, 4 * minute);
    assert.equal(data.activity.length, 30);
    assert.ok(
      data.drinks.every(
        (d) => d.trace.length === 16 && d.trace.at(-1) === d.level,
      ),
    );
  }
});
test("Each counter has one name, unique PIN and reusable QR access", () => {
  const { db, run } = create(":memory:", 0, true);
  const { counters } = require("../src/lib/counters.cjs");
  const a = counters(db, "123456", Buffer.alloc(32, 3));
  const { event } = run("admin", {}, 0);
  const first = a.report(event)[0];
  assert.equal(first.enabled, 0);
  const save = (name, pin, id) =>
    a.change({ event, action: "counter", name, pin, id });
  save("Verkäufer 1", "0246", first.id);
  save("Verkäufer 2", "4567");
  assert.throws(() => save("Duplikat", "0246"));
  assert.throws(() => save("Falsch", "123456"));
  assert.throws(() => save("Verkäufer 2", "7890"));
  assert.equal(a.login({ pin: "0246" }), first.id);
  assert.notEqual(a.login({ pin: "4567" }), first.id);
  const issue = () => a.change({ event, action: "ticket", id: first.id }, 1000);
  const qr = issue();
  assert.equal(a.login(qr, 2000), first.id);
  assert.equal(a.login(qr, 3000), first.id);
  assert.deepEqual(issue(), qr);
  const reopened = counters(db, "123456", Buffer.alloc(32, 3));
  assert.equal(reopened.login(qr, 302000), first.id);
  assert.deepEqual(
    reopened.change({ event, action: "ticket", id: first.id }),
    qr,
  );
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    "second",
    "counter:" + first.id,
    10000,
  );
  const revoked = issue();
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    "test",
    "counter:" + first.id,
    10000,
  );
  a.change({ event, action: "toggleCounter", enabled: false, id: first.id });
  assert.equal(a.login({ pin: "0246" }), undefined);
  assert.equal(a.login(revoked, 3000), undefined);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sessions").get().n, 0);
  assert.ok(!JSON.stringify(a.report(event)).includes("0246"));
  a.change({ event, action: "toggleCounter", enabled: true, id: first.id });
  assert.equal(a.login(qr), undefined);
  assert.equal(a.login(issue()), first.id);
  assert.equal(a.login({ pin: "0246" }), first.id);
  db.close();
});
test("Admin edits an earlier round, seller remains bound to one counter", () => {
  const { db, run } = create(":memory:", 0, true);
  const access = require("../src/lib/counters.cjs").counters(
    db,
    "123456",
    Buffer.alloc(32, 7),
  );
  const { event, rev } = run(
    "admin",
    { action: "reset", event: run("admin", {}, 0).event },
    0,
  );
  access.change({ event, action: "counter", name: "Verkäufer 1", pin: "0007" });
  const actor = access.login({ pin: "0007" });
  const b = {
    event,
    rev,
    id: randomUUID(),
    action: "buy",
    items: [{ id: "1", n: 1 }],
    deal: null,
  };
  assert.throws(() =>
    run("seller", { ...b, bar: "Fremd" }, 100, actor, "Verkäufer 1"),
  );
  run("seller", b, 100, actor, "Verkäufer 1");
  const edit = { event, id: b.id, action: "correct", counts: [3] };
  assert.throws(() => run("seller", edit, 31 * minute, actor, "Verkäufer 1"));
  run("admin", edit, 31 * minute);
  assert.equal(access.report(event).find((r) => r.id === actor).income, 6);
  assert.equal(
    run("seller", {}, 31 * minute, access.login({ pin: "0007" }), "Verkäufer 1")
      .recent[0].items[0].n,
    3,
  );
  run("admin", { event, id: b.id, action: "undo" }, 31 * minute);
  assert.equal(access.report(event).find((r) => r.id === actor).qty, 0);
  db.close();
});

test("Empty setup, first scheduled start, archive cleanup and admin-only reset", () => {
  const { db, run } = create(":memory:", 0);
  const a = require("../src/lib/counters.cjs").counters(
    db,
    "123456",
    Buffer.alloc(32, 1),
  );
  let m = run("admin", {}, 0);
  const act = (action, data = {}, now = 1, role = "admin") =>
    run(role, { action, event: m.event, rev: m.rev, ...data }, now);
  assert.equal(m.setup, true);
  assert.equal(m.display.explain, true);
  assert.equal(m.drinks.length, 0);
  assert.equal(a.report(m.event).length, 0);
  assert.throws(() => act("reset"));
  assert.throws(() => act("buy", {}, 1, "seller"));
  const drink = {
    id: "cola",
    name: "Cola",
    active: true,
    eligible: true,
    price: 2,
    offer: 1,
    icon: 0,
  };
  m = act("config", { c: { ...m.admin.c, drinks: [drink] } });
  m = act("schedule", { at: 5000, title: "Disco" });
  assert.equal(m.waiting, true);
  m = run("admin", {}, 5000);
  assert.equal(m.setup, false);
  assert.deepEqual(m.admin.archive, []);
  const old = m.event;
  act(
    "buy",
    { id: randomUUID(), deal: null, items: [{ id: "cola", n: 1 }] },
    5001,
    "seller",
  );
  m = act("reset", {}, 6000);
  assert.equal(m.admin.archive.length, 1);
  for (const role of ["guest", "seller"])
    for (const action of [
      "deleteArchive",
      "clearMarket",
      "deleteBackup",
      "deleteCounter",
    ])
      assert.throws(() =>
        act(action, { id: old, confirm: "LEEREN" }, 6001, role),
      );
  assert.throws(() => act("deleteArchive", { id: m.event }, 6001));
  m = act("deleteArchive", { id: old }, 6001);
  assert.equal(m.admin.archive.length, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM sales").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM assignments").get().n, 0);
  a.change({ action: "counter", name: "Test", pin: "5555", event: m.event });
  const id = a.login({ pin: "5555" });
  const code = a.change({ action: "ticket", id, event: m.event });
  a.change({ action: "deleteCounter", id, event: m.event });
  assert.equal(a.login(code), undefined);
  assert.equal(a.login({ pin: "5555" }), undefined);
  a.change({ action: "counter", name: "Test", pin: "5555", event: m.event });
  assert.throws(() => act("clearMarket", {}, 6002));
  m = act("clearMarket", { confirm: "LEEREN" }, 6003);
  assert.equal(m.setup, true);
  assert.equal(m.admin.qty, 0);
  assert.equal(m.drinks.length, 0);
  assert.equal(a.report(m.event).length, 0);
  m = act("reset", { demo: true }, 13 * minute);
  assert.ok(m.admin.qty > 0);
  db.close();
});

test("Admission overrides the old display switch, full offer cycles fit before close", () => {
  const { cycles } = require("../src/lib/cycles.cjs");
  const { run, act } = setup();
  const at = Date.UTC(2026, 11, 27, 23, 30),
    doors = at - 30 * minute;
  const close = at + 69 * minute;
  assert.deepEqual(cycles(at, close, 30, 10), {
    count: 1,
    first: at + 30 * minute,
    last: at + 30 * minute,
  });
  assert.equal(cycles(at, close + minute, 30, 10).count, 2);
  assert.equal(cycles(at, at + 39 * minute, 30, 10).count, 0);
  act(1, "appearance", { display: { entry: false } });
  act(2, "schedule", { at, title: "Nacht", hours: { doors, close } });
  assert.equal(run("guest", {}, doors - 1).waiting, false);
  assert.equal(run("guest", {}, doors).waiting, true);
  const start = run("guest", {}, at);
  assert.equal(start.waiting, false);
  const buy = (n) =>
    run(
      "seller",
      {
        event: start.event,
        action: "buy",
        rev: start.rev,
        deal: null,
        id: randomUUID(),
        items: [{ id: "1", n: 1 }],
      },
      at + n * minute,
    );
  buy(1);
  const first = run("guest", {}, at + 30 * minute);
  assert.ok(first.deal);
  assert.equal(first.noMore, true);
  buy(41);
  assert.equal(run("guest", {}, at + 60 * minute).deal, null);
  assert.equal(run("guest", {}, close).normalOnly, true);
  buy(70);
});

test("Admin PIN survives restart, rejects collisions and invalidates other admin sessions", () => {
  const { db, run } = create(":memory:", 0);
  const key = Buffer.alloc(32, 8);
  const load = () =>
    require("../src/lib/counters.cjs").counters(db, "333333", key);
  const a = load(),
    event = run("admin", {}, 0).event;
  const add = (pin) =>
    a.change({ event, action: "counter", name: "Bar " + pin, pin });
  assert.ok(a.isAdminPin("333333"));
  assert.throws(() => add("333333"));
  add("004422");
  for (const [old, next] of [
    ["111111", "222222"],
    ["333333", "004422"],
    ["333333", "1234"],
    ["333333", "abc456"],
  ])
    assert.throws(() => a.changeAdminPin(old, next, "here"));
  const insert = db.prepare("INSERT INTO sessions VALUES (?,?,99999)");
  insert.run("here", "admin");
  insert.run("other", "admin");
  insert.run("seller", "counter:" + a.login({ pin: "004422" }));
  a.changeAdminPin("333333", "012345", "here");
  assert.deepEqual(
    db.prepare("SELECT token FROM sessions ORDER BY token").pluck().all(),
    ["here", "seller"],
  );
  assert.throws(() => add("012345"));
  assert.ok(load().isAdminPin("012345"));
  assert.ok(!load().isAdminPin("333333"));
  assert.equal(db.prepare("SELECT pin FROM admin_access").get().pin.length, 64);
  db.close();
});
test("Only admins can change the language for every device", () => {
  const { run, act, read } = setup();
  assert.equal(read().language, "de");
  for (const role of ["seller", "guest"])
    assert.throws(() => act(1, "language", { language: "en" }, role));
  assert.throws(() => act(1, "language", { language: "xx" }));
  act(1, "language", { language: "en" });
  for (const role of ["seller", "guest", "admin"])
    assert.equal(run(role, {}, minute).language, "en");
  act(2, "config", { c: read(1).admin.c });
  assert.equal(read(3).language, "en");
  assert.equal(act(4, "language", { language: "de" }).language, "de");
});
