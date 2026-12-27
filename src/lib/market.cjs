const { appearance, schedule, graph, levelFor } = require("./features.cjs");
const Database = require("better-sqlite3");
const { randomUUID, randomInt } = require("node:crypto");
const minute = 60000;
const { fits } = require("./cycles.cjs");
function canEvaluate(s, at) {
  const h = s.hours || {};
  return (!h.last || at <= h.last) && fits(at, h.close || h.end, s.c.duration);
}
const initial = {
  title: "Zeltdisco",
  interval: 30,
  duration: 10,
  unit: "Marke",
  plural: "Marken",
  digits: 0,
  drinks: [
    "Bier / Alster",
    "Lillet",
    "Korn Cola",
    "Havanna Cola",
    "Veterano Cola",
    "Wodka Energy",
  ].map((name, i) => ({
    id: String(i + 1),
    name,
    price: [2, 3, 4, 4, 4, 4][i],
    offer: [1, 2, 3, 3, 3, 3][i],
    active: true,
    eligible: true,
    icon: i,
  })),
};
function check(condition, message = "Eingabe ungültig") {
  if (!condition) throw Error(message);
}
const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
function validate(c, allowEmpty = false) {
  for (const key of ["title", "unit", "plural"])
    check(
      typeof c[key] === "string" && c[key].trim() && c[key].length <= 32,
      "Bitte alle Bezeichnungen ausfüllen.",
    );
  check(
    [0, 2].includes(c.digits) &&
      integer(c.interval, 2, 180) &&
      integer(c.duration, 1, c.interval - 1),
    "Angebotsdauer muss kürzer als die Runde sein.",
  );
  check(
    Array.isArray(c.drinks) &&
      c.drinks.length <= 60 &&
      ((allowEmpty && !c.drinks.length) || c.drinks.some((d) => d.active)),
    "Mindestens ein aktives Getränk nötig.",
  );
  const ids = new Set();
  for (const d of c.drinks) {
    check(
      typeof d.id === "string" &&
        /^[a-z0-9-]{1,48}$/.test(d.id) &&
        !ids.has(d.id) &&
        typeof d.name === "string" &&
        d.name.trim() &&
        d.name.length <= 32 &&
        integer(d.icon, 0, 5) &&
        typeof d.active === "boolean" &&
        typeof d.eligible === "boolean",
    );
    ids.add(d.id);
    check(
      integer(d.price, 1, 999999) &&
        integer(d.offer, 0, 999999) &&
        (!d.eligible || d.offer < d.price),
      "Preise prüfen. Der Angebotspreis muss niedriger sein.",
    );
  }
}
function create(file, started = Date.now(), withDemo = false) {
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 5000");
  db.exec(`CREATE TABLE IF NOT EXISTS state(id INTEGER PRIMARY KEY,data TEXT);
 CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY,event TEXT,t INTEGER,items TEXT,void INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS byTime ON sales(event,t);
 CREATE TABLE IF NOT EXISTS offers(event TEXT,t INTEGER,drink TEXT,name TEXT,until INTEGER);
 CREATE TABLE IF NOT EXISTS archive(event TEXT,data TEXT);
 CREATE TABLE IF NOT EXISTS assignments(id TEXT PRIMARY KEY,actor TEXT,bar TEXT);
 CREATE INDEX IF NOT EXISTS assignmentActor ON assignments(actor);
 CREATE TABLE IF NOT EXISTS devices(actor TEXT PRIMARY KEY, bar TEXT, seen INTEGER);
 CREATE TABLE IF NOT EXISTS logos(id INTEGER PRIMARY KEY,image TEXT);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,role TEXT,expires INTEGER);`);
  const put = (s) =>
    db
      .prepare("INSERT OR REPLACE INTO state VALUES(1,?)")
      .run(JSON.stringify(s));
  const rows = (s, start, end) =>
    db
      .prepare(
        "SELECT items FROM sales WHERE event=? AND t>=? AND t<? AND void=0",
      )
      .all(s.event, start, end);
  const insert = (id, s, t, items) =>
    db
      .prepare("INSERT OR IGNORE INTO sales(id,event,t,items) VALUES(?,?,?,?)")
      .run(id, s.event, t, JSON.stringify(items));
  function reset(c, now, demo, plan = null, hours = {}) {
    const s = {
      plan,
      hours,
      opened: now,
      c,
      demo,
      event: randomUUID(),
      start: now - (demo ? 12 : 0) * minute,
      rev: randomUUID(),
      paused: 0,
      freeze: 0,
      deal: null,
    };
    if (demo)
      insert(
        randomUUID(),
        s,
        s.start,
        c.drinks
          .filter((d) => d.active)
          .map((d, i) => ({
            id: d.id,
            name: d.name,
            price: d.price,
            n: [34, 17, 24, 5, 10, 29][i % 6],
          })),
      );
    put(s);
    return s;
  }
  function blank(now) {
    const s = reset(
      { ...initial, title: "Getränkebörse", drinks: [], bars: [] },
      now,
      false,
    );
    s.setup = true;
    put(s);
    return s;
  }
  db.transaction(() => {
    if (!db.prepare("SELECT id FROM state").get())
      withDemo ? reset(initial, started, true) : blank(started);
  }).immediate();
  function totals(s, start, end) {
    const counts = new Map();
    let income = 0,
      qty = 0;
    for (const row of rows(s, start, end))
      for (const item of JSON.parse(row.items)) {
        counts.set(item.id, (counts.get(item.id) || 0) + item.n);
        income += item.n * item.price;
        qty += item.n;
      }
    return { counts, income, qty };
  }
  function eligible(s) {
    return s.c.drinks.filter(
      (d) => d.active && d.eligible && !s.soldOut?.includes(d.id),
    );
  }
  function candidates(s, counts) {
    return eligible(s)
      .map((d) => ({ ...d, n: counts.get(d.id) || 0 }))
      .sort((a, b) => a.n - b.n);
  }
  function endDeal(s, t) {
    if (s.deal && s.deal.until > t)
      db.prepare("UPDATE offers SET until=? WHERE event=? AND until>?").run(
        t,
        s.event,
        t,
      );
    s.deal = null;
  }
  function offer(s, d, t) {
    endDeal(s, t);
    if (!d) return;
    const until = t + s.c.duration * minute;
    s.deal = { since: t, id: d.id, price: d.offer, until };
    db.prepare("INSERT INTO offers VALUES(?,?,?,?,?)").run(
      s.event,
      t,
      d.id,
      d.name,
      until,
    );
  }
  function round(s, t) {
    const { counts, qty } = totals(s, s.start, t);
    const list = candidates(s, counts);
    if (qty && list.length && canEvaluate(s, t)) {
      const last = new Map(
        db
          .prepare(
            "SELECT drink,MAX(t) t FROM offers WHERE event=? GROUP BY drink",
          )
          .all(s.event)
          .map((r) => [r.drink, r.t]),
      );
      const tied = list.filter((d) => d.n === list[0].n);
      const oldest = Math.min(...tied.map((d) => last.get(d.id) || 0));
      const pool = tied.filter((d) => (last.get(d.id) || 0) === oldest);
      offer(s, pool[randomInt(pool.length)], t);
    }
    s.start = t;
  }
  function run(
    role,
    body = {},
    now = Date.now(),
    actor = "local",
    requestedBar = "",
  ) {
    return db
      .transaction(() => {
        let s = JSON.parse(db.prepare("SELECT data FROM state").get().data);
        // The scheduled boundary takes priority even when the previous event was paused.
        if (s.plan && now >= s.plan.at) {
          const { at, title } = s.plan;
          if (!s.setup)
            db.prepare("INSERT INTO archive VALUES(?,?)").run(
              s.event,
              JSON.stringify(s),
            );
          s = reset({ ...s.c, title }, at, false, null, s.plan.hours);
        }
        const finished = !!s.hours?.end && now >= s.hours.end;
        const closed = finished || (!!s.hours?.close && now >= s.hours.close);
        const bars = s.c.bars || ["Haupttheke"];
        const bar = requestedBar || bars[0];
        if (role === "seller") {
          db.prepare(
            "INSERT INTO devices VALUES(?,?,?) ON CONFLICT(actor) DO UPDATE SET bar=excluded.bar,seen=excluded.seen WHERE seen<excluded.seen-4000 OR bar<>excluded.bar",
          ).run(actor, bar, now);
        }
        let t = s.paused || now;
        let span = s.c.interval * minute;
        let changed = false;
        while (!s.setup && !closed && s.start + span + s.freeze <= t) {
          round(s, s.start + span + s.freeze);
          s.freeze = 0;
          changed = true;
          // Skip empty intervals after long downtime.
          if (s.start + span <= t && !rows(s, s.start, t + 1).length)
            s.start += Math.floor((t - s.start) / span) * span;
        }
        if (s.deal && (closed || s.deal.until <= t)) {
          endDeal(s, Math.min(now, s.hours?.end || now, s.hours?.close || now));
          changed = true;
        }
        const { action, id } = body;
        if (action) {
          check(
            role === "admin" ||
              (role === "seller" &&
                ["buy", "undo", "correct"].includes(action)),
            "Bitte anmelden.",
          );
          if (
            finished &&
            !(role === "admin" && ["undo", "correct"].includes(action)) &&
            ["buy", "undo", "correct", "round", "pause", "offer"].includes(
              action,
            )
          )
            check(false, "Veranstaltung beendet.");
          if (closed && ["offer", "round"].includes(action))
            check(false, "Börse geschlossen.");
          check(body.event === s.event, "Die Veranstaltung hat gewechselt.");
          if (s.setup && ["buy", "offer", "round", "pause"].includes(action))
            throw Error("Bitte zuerst die Veranstaltung starten.");
          if (
            ["reset", "schedule"].includes(action) &&
            !(action === "reset" && body.demo) &&
            !s.c.drinks.some((d) => d.active)
          )
            throw Error("Bitte zuerst ein Getränk anlegen.");
          if (action === "buy") {
            check(typeof id === "string" && /^[a-f0-9-]{32,40}$/.test(id));
            if (!db.prepare("SELECT id FROM sales WHERE id=?").get(id)) {
              check(!s.paused, "Verkauf pausiert.");
              check(
                body.rev === s.rev && body.deal === (s.deal?.id || null),
                "Preise geändert. Bitte nochmals prüfen.",
              );
              check(
                Array.isArray(body.items) &&
                  body.items.length &&
                  body.items.length <= 60,
              );
              const items = body.items.map((x) => {
                const d = s.c.drinks.find((d) => d.active && d.id === x.id);
                check(d && integer(x.n, 1, 999));
                check(
                  !s.soldOut?.includes(d.id),
                  "Getränk ausverkauft. Bitte Bestellung anpassen.",
                );
                return {
                  id: d.id,
                  name: d.name,
                  n: x.n,
                  price: s.deal?.id === d.id ? s.deal.price : d.price,
                };
              });
              check(
                !body.bar || body.bar === bar,
                "Bitte Theke neu auswählen.",
              );
              insert(id, s, now, items);
              db.prepare("INSERT INTO assignments VALUES(?,?,?)").run(
                id,
                actor,
                bar,
              );
            }
          } else if (action === "correct") {
            const row = db
              .prepare(
                "SELECT items FROM sales JOIN assignments USING(id) WHERE id=? AND (actor=? OR ?=1) AND event=? AND t>=? AND void=0",
              )
              .get(
                id,
                actor,
                Number(role === "admin"),
                s.event,
                role === "admin" ? 0 : s.start,
              );
            check(
              row,
              "Nur eigene Buchungen der aktuellen Runde lassen sich korrigieren.",
            );
            const previous = JSON.parse(row.items);
            if (body.previous)
              check(
                JSON.stringify(body.previous) ===
                  JSON.stringify(previous.map((item) => item.n)),
                "Buchung wurde bereits geändert. Bitte neu öffnen.",
              );
            check(
              Array.isArray(body.counts) &&
                body.counts.length === previous.length &&
                body.counts.every((n) => integer(n, 0, 999)) &&
                body.counts.some((n) => n > 0),
              "Mengen prüfen oder komplett stornieren.",
            );
            if (role === "seller")
              check(
                previous.every(
                  (item, i) =>
                    !s.soldOut?.includes(item.id) || body.counts[i] <= item.n,
                ),
                "Getränk ausverkauft. Bitte Bestellung anpassen.",
              );
            const items = previous
              .map((item, i) => ({ ...item, n: body.counts[i] }))
              .filter((x) => x.n);
            db.prepare("UPDATE sales SET items=? WHERE id=?").run(
              JSON.stringify(items),
              id,
            );
          } else if (action === "undo") {
            check(
              db
                .prepare(
                  "UPDATE sales SET void=1 WHERE event=? AND id=? AND t>=? AND void=0 AND id IN (SELECT id FROM assignments WHERE actor=? OR ?=1)",
                )
                .run(
                  s.event,
                  id,
                  role === "admin" ? 0 : s.start,
                  actor,
                  Number(role === "admin"),
                ).changes,
              "Storno nur innerhalb der Runde möglich.",
            );
          } else {
            changed = true;
            if (action === "language") {
              check(["de", "en"].includes(body.language));
              s.c.language = body.language;
            } else if (action === "stock") {
              check(
                !s.setup &&
                  !finished &&
                  s.c.drinks.some((d) => d.active && d.id === id),
              );
              check(
                typeof body.soldOut === "boolean" && body.rev === s.rev,
                "Einstellungen wurden inzwischen geändert. Bitte neu laden.",
              );
              const soldOut = new Set(s.soldOut);
              if (body.soldOut) {
                soldOut.add(id);
                if (s.deal?.id === id) endDeal(s, t);
              } else soldOut.delete(id);
              s.soldOut = [...soldOut];
            } else if (action === "clearMarket") {
              check(
                body.rev === s.rev && body.confirm === "LEEREN",
                "Bitte Zurücksetzen bestätigen.",
              );
              db.exec(
                "DELETE FROM assignments; DELETE FROM sales; DELETE FROM offers; DELETE FROM archive; DELETE FROM logos; DELETE FROM devices; DELETE FROM sessions WHERE role<>'admin';",
              );
              if (
                db
                  .prepare("SELECT 1 FROM sqlite_master WHERE name='counters'")
                  .get()
              )
                db.exec("DELETE FROM counters");
              s = blank(now);
              t = now;
            } else if (action === "deleteArchive") {
              check(
                typeof id === "string" &&
                  id !== s.event &&
                  db.prepare("DELETE FROM archive WHERE event=?").run(id)
                    .changes,
                "Archiv nicht gefunden.",
              );
              db.prepare(
                "DELETE FROM assignments WHERE id IN (SELECT id FROM sales WHERE event=?)",
              ).run(id);
              for (const table of ["sales", "offers"])
                db.prepare("DELETE FROM " + table + " WHERE event=?").run(id);
            } else if (action === "appearance") {
              s.c.display = appearance(body.display);
              if (body.image !== undefined) {
                check(
                  typeof body.image === "string" &&
                    body.image.length <= 360000 &&
                    (!body.image ||
                      /^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(
                        body.image,
                      )),
                  "Logo ungültig oder zu groß.",
                );
                db.prepare("INSERT OR REPLACE INTO logos VALUES(1,?)").run(
                  body.image,
                );
                s.c.logo = body.image ? randomUUID() : "";
              }
            } else if (action === "bars") {
              check(
                Array.isArray(body.bars) &&
                  body.bars.length > 0 &&
                  body.bars.length <= 30 &&
                  body.bars.every(
                    (b) => typeof b === "string" && b.trim() && b.length <= 40,
                  ),
                "Bitte 1 bis 30 Theken mit je maximal 40 Zeichen eingeben.",
              );
              s.c.bars = [...new Set(body.bars.map((b) => b.trim()))];
            } else if (action === "hours") {
              s.hours = schedule(body.hours, s.opened ?? s.start);
            } else if (action === "schedule") {
              check(
                typeof body.title === "string" &&
                  body.title.trim() &&
                  body.title.trim().length <= 32,
                "Bitte einen Veranstaltungsnamen eingeben.",
              );
              check(
                Number.isSafeInteger(body.at) &&
                  body.at > now &&
                  body.at <= 8640000000000000,
                "Bitte einen zukünftigen Startzeitpunkt wählen.",
              );
              s.plan = {
                title: body.title.trim(),
                at: body.at,
                ...(body.hours ? { hours: schedule(body.hours, body.at) } : {}),
              };
            } else if (action === "cancelSchedule") {
              s.plan = null;
            } else if (action === "theme") {
              check(
                ["standard", "brome", "street", "neon", "gold", "ice"].includes(
                  body.theme,
                ),
              );
              s.c.theme = body.theme;
            } else if (action === "indicator") {
              check(
                ["bar", "led", "dial", "curve", "trend"].includes(
                  body.indicator,
                ),
              );
              s.c.indicator = body.indicator;
            } else if (action === "reset") {
              const title = body.title ?? s.c.title;
              check(
                typeof title === "string" &&
                  title.trim() &&
                  title.trim().length <= 32,
                "Bitte einen Veranstaltungsnamen eingeben.",
              );
              if (!s.setup)
                db.prepare("INSERT INTO archive VALUES(?,?)").run(
                  s.event,
                  JSON.stringify(s),
                );
              s = reset(
                {
                  ...s.c,
                  drinks:
                    body.demo && !s.c.drinks.length
                      ? initial.drinks.map((d) => ({
                          ...d,
                          price: d.price * 10 ** s.c.digits,
                          offer: d.offer * 10 ** s.c.digits,
                        }))
                      : s.c.drinks,
                  title: title.trim(),
                },
                now,
                !!body.demo,
                body.demo ? s.plan : null,
                body.demo ? {} : schedule(body.hours, now),
              );
              t = now;
            } else if (action === "banner") {
              check(
                typeof body.text === "string" && body.text.length <= 64,
                "Maximal 64 Zeichen für den Schriftzug.",
              );
              s.c.banner = body.text.trim();
            } else if (action === "pause") {
              if (s.paused) {
                s.freeze += now - s.paused;
                if (s.deal) {
                  db.prepare(
                    "UPDATE offers SET until=until+? WHERE event=? AND until=?",
                  ).run(now - s.paused, s.event, s.deal.until);
                  s.deal.until += now - s.paused;
                }
                s.paused = 0;
                t = now;
              } else s.paused = now;
            } else if (action === "config") {
              validate(body.c, s.setup && !s.plan);
              for (const key of ["display", "bars", "logo"])
                body.c[key] = s.c[key];
              body.c.banner = s.c.banner || "";
              body.c.theme = s.c.theme || "standard";
              body.c.language = s.c.language || "de";
              body.c.indicator = s.c.indicator || "bar";
              check(
                body.rev === s.rev,
                "Einstellungen wurden inzwischen geändert. Bitte neu laden.",
              );
              check(
                body.c.digits === s.c.digits ||
                  s.demo ||
                  !rows(s, 0, t + 1).length,
                "Nachkommastellen vor dem ersten Verkauf einstellen.",
              );
              if (
                !s.setup &&
                s.c.drinks.some(
                  (d) => !body.c.drinks.some((x) => x.id === d.id),
                )
              ) {
                const sold = new Set(
                  rows(s, 0, t + 1).flatMap((r) =>
                    JSON.parse(r.items).map((i) => i.id),
                  ),
                );
                check(
                  !s.c.drinks.some(
                    (d) =>
                      sold.has(d.id) &&
                      !body.c.drinks.some((x) => x.id === d.id),
                  ),
                  "Bereits verkaufte Getränke bitte deaktivieren. So bleibt die Statistik vollständig.",
                );
              }
              if (s.c.interval !== body.c.interval) {
                s.start = t;
                s.freeze = 0;
              }
              endDeal(s, t);
              if (s.demo && s.c.digits !== body.c.digits)
                s = reset(body.c, t, true, s.plan);
              s.c = body.c;
              if (s.soldOut)
                s.soldOut = s.soldOut.filter((id) =>
                  s.c.drinks.some((d) => d.id === id),
                );
              s.rev = randomUUID();
            } else if (action === "round") {
              round(s, t);
              s.freeze = 0;
            } else if (action === "stop") endDeal(s, t);
            else if (action === "offer") {
              const d = eligible(s).find((d) => d.id === id);
              check(d);
              offer(s, d, t);
            } else check(false);
          }
        }
        const ended = !!s.hours?.end && now >= s.hours.end;
        const normalOnly = ended || (!!s.hours?.close && now >= s.hours.close);
        if (normalOnly && s.deal) {
          endDeal(s, now);
          changed = true;
        }
        if (changed) put(s);
        const display = appearance(s.c.display);
        const next = s.start + s.c.interval * minute + s.freeze;
        const noMore = normalOnly || !canEvaluate(s, next);
        const waiting = !!(
          s.plan &&
          (s.plan.hours?.doors || display.entry) &&
          (s.setup || s.demo || ended || s.plan.hours?.doors) &&
          now >= (s.plan.hours?.doors || 0)
        );
        const secret =
          !noMore && display.secret > 0 && next - t <= display.secret * minute;
        const hidden = secret || noMore || waiting;
        const { activity, traces, current } = graph(
          db,
          s,
          t,
          !hidden && ["curve", "trend"].includes(s.c.indicator)
            ? eligible(s)
            : [],
        );
        const list = candidates(s, current.counts);
        const ranks = [...new Set(list.map((d) => d.n))];
        const { drinks, title, interval, duration, unit, plural, digits } = s.c;
        const settings = { title, interval, duration, unit, plural, digits };
        const visible = drinks
          .filter((d) => d.active)
          .map((d) => {
            const soldOut = s.soldOut?.includes(d.id);
            const level =
              hidden || !d.eligible || soldOut
                ? null
                : levelFor(current.counts.get(d.id) || 0, ranks);
            return {
              id: d.id,
              name: d.name,
              price: d.price,
              icon: d.icon,
              ...(soldOut ? { soldOut: true } : {}),
              level,
              ...(!hidden && ["curve", "trend"].includes(s.c.indicator)
                ? { trace: traces.get(d.id) }
                : {}),
            };
          });
        const result = {
          ...settings,
          language: s.c.language || "de",
          setup: !!s.setup,
          upcoming: !noMore && current.qty > 0 && list.length > 0,
          display,
          logo: s.c.logo || "",
          activity,
          secret,
          waiting,
          ended,
          normalOnly,
          noMore,
          hours: s.hours || {},

          banner: s.c.banner || "",
          theme: s.c.theme || "standard",
          indicator: s.c.indicator || "bar",
          plan: role === "admin" || waiting ? s.plan || null : null,
          serverTime: now,
          drinks: visible,
          now: t,
          paused: !!s.paused,
          next: s.start + s.c.interval * minute + s.freeze,
          deal: s.deal
            ? {
                ...s.deal,
                until: Math.min(
                  s.deal.until,
                  s.hours?.end || Infinity,
                  s.hours?.close || Infinity,
                ),
              }
            : null,
          demo: s.demo,
          event: s.event,
          rev: s.rev,
          role,
        };
        if (role === "seller") {
          result.bar = bar;
          result.recent = db
            .prepare(
              "SELECT sales.id,t,items,bar FROM sales JOIN assignments USING(id) WHERE actor=? AND event=? AND void=0 ORDER BY t DESC LIMIT 5",
            )
            .all(actor, s.event)
            .map((r) => ({
              ...r,
              items: JSON.parse(r.items),
              allowed: r.t >= s.start && !ended,
            }));
        }
        if (role === "admin") {
          const total = totals(s, 0, t + 1);
          result.admin = {
            c: s.c,
            archive: db
              .prepare(
                "SELECT event id,json_extract(data,'$.c.title') title,coalesce(json_extract(data,'$.opened'),json_extract(data,'$.start')) started FROM archive ORDER BY rowid DESC",
              )
              .all(),
            devices: db
              .prepare(
                "SELECT substr(actor,1,6) tag,bar,seen FROM devices WHERE seen>? ORDER BY seen DESC",
              )
              .all(now - 43200000),
            byBar: db
              .prepare(
                "SELECT bar,SUM(json_extract(j.value,'$.n')) qty,SUM(json_extract(j.value,'$.n')*json_extract(j.value,'$.price')) income FROM sales JOIN assignments USING(id),json_each(items) j WHERE event=? AND void=0 GROUP BY bar",
              )
              .all(s.event),
            qty: total.qty,
            income: total.income,
            round: current.qty,
            stats: drinks.map((d) => ({
              name: d.name,
              current: current.counts.get(d.id) || 0,
              total: total.counts.get(d.id) || 0,
            })),
            history: db
              .prepare(
                "SELECT name,t,until FROM offers WHERE event=? ORDER BY t DESC",
              )
              .all(s.event),
          };
        }
        return result;
      })
      .immediate();
  }
  return { run, db };
}
module.exports = { create, validate };
