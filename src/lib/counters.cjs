const { randomUUID, randomBytes, createHmac } = require("node:crypto");
function counters(db, adminPin, secret) {
  const digest = (type, value) =>
    createHmac("sha256", secret)
      .update(type + ":" + value)
      .digest("hex");
  const valid = (pin) => typeof pin === "string" && /^\d{4,8}$/.test(pin);
  const state = () =>
    JSON.parse(db.prepare("SELECT data FROM state WHERE id=1").get().data);
  db.transaction(() => {
    db.exec(
      "CREATE TABLE IF NOT EXISTS admin_access(id INTEGER PRIMARY KEY, pin TEXT NOT NULL)",
    );
    const added = db
      .prepare("INSERT OR IGNORE INTO admin_access VALUES (1,?)")
      .run(digest("admin", adminPin));
    if (added.changes)
      db.prepare("DELETE FROM sessions WHERE role='admin'").run();
    const initial = !db
      .prepare("SELECT 1 FROM sqlite_master WHERE name='counters'")
      .get();
    db.exec(`CREATE TABLE IF NOT EXISTS counters(id TEXT PRIMARY KEY,name TEXT UNIQUE COLLATE NOCASE,pin TEXT UNIQUE,enabled INTEGER,code TEXT UNIQUE,expires INTEGER);
 CREATE INDEX IF NOT EXISTS countersByRole ON sessions(role)`);
    if (
      !db
        .prepare("PRAGMA table_info(counters)")
        .all()
        .some((col) => col.name === "qrSeed")
    ) {
      db.exec(
        "ALTER TABLE counters ADD COLUMN qrSeed TEXT; UPDATE counters SET code=NULL,expires=NULL",
      );
    }
    if (initial) {
      for (const name of state().c.bars || ["Haupttheke"]) {
        const id = randomUUID();
        db.prepare(
          "INSERT OR IGNORE INTO counters(id,name,enabled) VALUES(?,?,0)",
        ).run(id, name);
      }
      db.prepare("DELETE FROM sessions WHERE role='seller'").run();
    }
  }).immediate();
  const isAdminPin = (pin) =>
    valid(pin) &&
    !!db
      .prepare("SELECT 1 FROM admin_access WHERE id=1 AND pin=?")
      .get(digest("admin", pin));
  function changeAdminPin(current, next, token) {
    db.transaction(() => {
      if (!isAdminPin(current)) throw Error("Aktuelle PIN stimmt nicht.");
      if (typeof next !== "string" || !/^\d{6}$/.test(next) || isAdminPin(next))
        throw Error("Bitte eine neue sechsstellige PIN eingeben.");
      if (
        db
          .prepare("SELECT 1 FROM counters WHERE pin=?")
          .get(digest("pin", next))
      )
        throw Error("PIN bereits vergeben.");
      db.prepare("UPDATE admin_access SET pin=? WHERE id=1").run(
        digest("admin", next),
      );
      db.prepare("DELETE FROM sessions WHERE role='admin' AND token<>?").run(
        token,
      );
    }).immediate();
  }
  const one = (id) =>
    db
      .prepare(
        "SELECT id,name,enabled,pin IS NOT NULL configured FROM counters WHERE id=?",
      )
      .get(id);
  const clear = (id, revokeQR = false) => {
    db.prepare("DELETE FROM sessions WHERE role=?").run("counter:" + id);
    db.prepare("DELETE FROM devices WHERE actor=?").run(id);
    if (revokeQR)
      db.prepare("UPDATE counters SET code=NULL,qrSeed=NULL WHERE id=?").run(
        id,
      );
  };
  function change(body) {
    return db
      .transaction(() => {
        const { action, id, pin } = body;
        if (body.event !== state().event)
          throw Error("Veranstaltung gewechselt. Bitte neu laden.");
        const old = one(id || "");
        if (id && !old) throw Error("Theke nicht gefunden.");
        if (action === "deleteCounter" && old) {
          clear(id, true);
          db.prepare("DELETE FROM counters WHERE id=?").run(id);
        } else if (action === "counter") {
          const name = typeof body.name === "string" ? body.name.trim() : "";
          if (!name || name.length > 40 || name.toLowerCase() === "admin")
            throw Error("Bitte einen eindeutigen Namen wählen.");
          if (
            db
              .prepare("SELECT id FROM counters WHERE name=? AND id<>?")
              .get(name, id || "")
          )
            throw Error("Name bereits vergeben.");
          if (!old?.configured || pin) {
            if (!valid(pin) || isAdminPin(pin))
              throw Error(
                "Bitte eine eigene PIN mit 4 bis 8 Ziffern eingeben.",
              );
            const key = digest("pin", pin);
            if (
              db
                .prepare("SELECT id FROM counters WHERE pin=? AND id<>?")
                .get(key, id || "")
            )
              throw Error("PIN bereits vergeben.");
            if (old) {
              clear(id);
              db.prepare(
                "UPDATE counters SET name=?,pin=?,enabled=1 WHERE id=?",
              ).run(name, key, id);
            } else
              db.prepare(
                "INSERT INTO counters(id,name,pin,enabled) VALUES(?,?,?,1)",
              ).run(randomUUID(), name, key);
          } else
            db.prepare("UPDATE counters SET name=? WHERE id=?").run(name, id);
        } else if (action === "toggleCounter" && old?.configured) {
          if (!body.enabled) clear(id, true);
          db.prepare("UPDATE counters SET enabled=? WHERE id=?").run(
            body.enabled ? 1 : 0,
            id,
          );
        } else if (action === "ticket" && old?.enabled) {
          const seed = db
            .prepare("SELECT qrSeed FROM counters WHERE id=?")
            .get(id).qrSeed;
          const key = seed || randomBytes(32).toString("hex");
          const code = createHmac("sha256", secret)
            .update("ticket:" + key)
            .digest("base64url");
          if (!seed)
            db.prepare("UPDATE counters SET code=?,qrSeed=? WHERE id=?").run(
              digest("qr", code),
              key,
              id,
            );
          return { code };
        } else
          throw Error(
            "Bitte zuerst eine PIN vergeben und den Zugang aktivieren.",
          );
      })
      .immediate();
  }
  function login({ pin, code }) {
    if (typeof code === "string" && code.length === 43)
      return db
        .prepare("SELECT id FROM counters WHERE enabled=1 AND code=?")
        .get(digest("qr", code))?.id;
    if (valid(pin))
      return db
        .prepare("SELECT id FROM counters WHERE enabled=1 AND pin=?")
        .get(digest("pin", pin))?.id;
  }
  function report(event) {
    const list = db
      .prepare(
        "SELECT c.id,c.name,c.enabled,c.pin IS NOT NULL configured,d.seen FROM counters c LEFT JOIN devices d ON d.actor=c.id ORDER BY c.rowid",
      )
      .all();
    const orders = db
      .prepare(
        "SELECT s.id,s.items,s.t,s.void,a.actor,a.bar FROM sales s JOIN assignments a ON s.id=a.id WHERE s.event=? ORDER BY s.t DESC",
      )
      .all(event);
    const groups = new Map(
      list.map((c) => [c.id, { ...c, qty: 0, income: 0, orders: [] }]),
    );
    for (const row of orders) {
      const id = groups.has(row.actor) ? row.actor : "past:" + row.bar;
      if (!groups.has(id))
        groups.set(id, {
          id,
          name: row.bar,
          legacy: true,
          qty: 0,
          income: 0,
          orders: [],
        });
      const group = groups.get(id);
      const items = JSON.parse(row.items);
      if (!row.void)
        for (const item of items) {
          group.qty += item.n;
          group.income += item.n * item.price;
        }
      group.orders.push({ id: row.id, t: row.t, void: row.void, items });
    }
    return [...groups.values()];
  }
  return { change, login, one, report, isAdminPin, changeAdminPin };
}
module.exports = { counters };
