import { backups } from "../../lib/backup.cjs";
import { networkInterfaces } from "node:os";
import { randomBytes } from "node:crypto";
import { counters } from "../../lib/counters.cjs";
import { create } from "../../lib/market.cjs";
import { createLiveFeed } from "../../lib/liveFeed.cjs";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

let market, storage, backupError, accounts, live;
let alarm;
function armStart() {
  clearTimeout(alarm);
  const { plan } = JSON.parse(
    market.db.prepare("SELECT data FROM state WHERE id=1").get().data,
  );
  if (!plan) return;
  alarm = setTimeout(
    () => {
      try {
        market.run("guest");
        live.invalidate();
        armStart();
      } catch (error) {
        console.error("Start verschoben", error);
        alarm = setTimeout(armStart, 1000);
        alarm.unref();
      }
    },
    Math.min(2147483647, Math.max(1, plan.at - Date.now())),
  );
  alarm.unref();
}
const failures = new Map();
function init() {
  const dir = process.env.DX_DATA || path.resolve("database", "v2");
  fs.mkdirSync(dir, { recursive: true });
  const old = path.join(dir, "pins.json");
  const initialPin =
    process.env.DX_ADMIN_PIN ||
    (fs.existsSync(old)
      ? JSON.parse(fs.readFileSync(old, "utf8")).admin
      : "333333");
  if (!/^\d{6}$/.test(initialPin))
    throw Error("DX_ADMIN_PIN must have six digits");
  market = create(path.join(dir, "market.sqlite"));
  live = createLiveFeed(market);
  const secret = path.join(dir, "counter.key");
  if (!fs.existsSync(secret))
    fs.writeFileSync(secret, randomBytes(32), { flag: "wx", mode: 0o600 });
  accounts = counters(market.db, initialPin, fs.readFileSync(secret));
  armStart();
  storage = backups(market.db, dir);
  function automatic() {
    try {
      storage.save("auto");
      backupError = "";
    } catch (e) {
      backupError = "Automatische Sicherung fehlgeschlagen.";
      console.error(e);
    }
  }
  if (!storage.list().length && !market.run("guest").setup) automatic();
  setInterval(automatic, 900000).unref();
}
export default function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (!market) init();
  const { db } = market;
  const admin = req.query.page === "admin";
  const seller = req.query.page === "verkauf";
  if (
    req.method === "GET" &&
    !admin &&
    !seller &&
    !req.query.logo &&
    !req.query.backup
  ) {
    if (req.query.stream !== "1") return res.json(live.read());
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "private, no-store, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    return new Promise((resolve) => {
      const unsubscribe = live.subscribe((frame) => {
        if (res.destroyed || res.writableEnded) return;
        if (res.writableNeedDrain) return res.end();
        res.write(frame);
      });
      res.once("close", () => {
        unsubscribe();
        resolve();
      });
    });
  }
  const token = req.cookies.dx || "";
  const now = Date.now();
  const session = db
    .prepare("SELECT role FROM sessions WHERE token=? AND expires>?")
    .get(token, now)?.role;
  const counter = session?.startsWith("counter:")
    ? accounts.one(session.slice(8))
    : null;
  const isAdmin = session === "admin";
  const role =
    admin && isAdmin
      ? "admin"
      : seller && (counter?.enabled || isAdmin)
        ? "seller"
        : "guest";
  const fail = (msg, status = 400) => res.status(status).json({ error: msg });
  const actor = isAdmin ? "admin" : counter?.id || "guest";
  const view = (body = {}) => {
    if (body.action === "bars")
      return fail("Bitte die Thekenverwaltung verwenden.");
    if (role === "seller" && body.action === "buy" && body.counterId !== actor)
      return fail("Anmeldung geändert. Bitte Bestellung neu erfassen.");
    const result = market.run(
      role,
      body,
      Date.now(),
      actor,
      counter?.name || "Admin",
    );
    if (body.action) live.invalidate();
    if (role === "seller") {
      result.counterId = actor;
      result.isAdmin = isAdmin;
    }
    if (result.admin) {
      result.admin.defaultPin = accounts.isAdminPin("333333");
      result.admin.counters = accounts.report(result.event);
      result.admin.backups = storage.list();
      result.admin.backupError = backupError || "";
      result.admin.addresses = Object.values(networkInterfaces())
        .flat()
        .filter((i) => !i.internal && i.family === "IPv4")
        .map((i) => i.address);
    }
    return res.json(result);
  };
  if (req.method === "GET") {
    if (req.query.logo) {
      const img = db.prepare("SELECT image FROM logos WHERE id=1").get()?.image;
      if (!img) return res.status(404).end();
      res.setHeader("Content-Type", "image/webp");
      res.setHeader("Cache-Control", "private, max-age=3600");
      return res.end(Buffer.from(img.split(",")[1], "base64"));
    }
    if (req.query.backup && role === "admin") {
      const file = storage.file(req.query.backup);
      if (!file) return fail("Nicht gefunden", 404);
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=" + req.query.backup,
      );
      res.setHeader("Content-Type", "application/octet-stream");
      return res.end(fs.readFileSync(file));
    }
    return view();
  }
  if (req.method !== "POST" || req.headers["x-dx"] !== "1" || !req.body?.action)
    return fail("Ungültige Anfrage.");
  const { action, pin } = req.body;
  if (action === "login" || action === "logout") {
    let key = "";
    if (action === "login") {
      const ip = req.socket.remoteAddress;
      const f = failures.get(ip);
      if (f?.until > now && f.n >= 8)
        return fail("Bitte eine Minute warten.", 429);
      const counterId = seller ? accounts.login(req.body, now) : null;
      const access = accounts.isAdminPin(pin)
        ? "admin"
        : counterId
          ? "counter:" + counterId
          : null;
      if (!access) {
        failures.set(
          ip,
          f?.until > now ? { ...f, n: f.n + 1 } : { until: now + 60000, n: 1 },
        );
        return fail(
          req.body.code
            ? "QR-Code ungültig oder Theke deaktiviert."
            : "PIN stimmt nicht.",
          403,
        );
      }
      failures.delete(ip);
      key = randomUUID();
      db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
        key,
        access,
        now + 43200000,
      );
    }
    db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
      token,
      now,
    );
    res.setHeader(
      "Set-Cookie",
      "dx=" +
        key +
        "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
        (key ? 43200 : 0),
    );
    return res.json({ ok: true });
  }
  try {
    if (role === "admin" && action === "adminPin") {
      accounts.changeAdminPin(req.body.current, req.body.next, token);
      return view();
    }
    if (
      role === "admin" &&
      ["counter", "toggleCounter", "ticket", "deleteCounter"].includes(action)
    ) {
      const ticket = accounts.change(req.body, now);
      if (ticket) return res.json({ ticket });
      return view();
    }
    if (
      role === "admin" &&
      ["backup", "restore", "deleteBackup"].includes(action)
    ) {
      if (action === "deleteBackup") storage.remove(req.body.file);
      else if (action === "backup") storage.save();
      else {
        storage.restore(req.body.file);
        live.invalidate();
        armStart();
      }
      return view();
    }
    const result = view(req.body);
    if (
      ["schedule", "cancelSchedule", "reset", "config", "clearMarket"].includes(
        action,
      )
    )
      armStart();
    return result;
  } catch (e) {
    return fail(
      e.code || e instanceof TypeError
        ? "Buchung fehlgeschlagen. Eingabe prüfen."
        : e.message,
    );
  }
}
