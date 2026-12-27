const defaults = {
  show: true,
  countdown: true,
  seconds: 10,
  secret: 0,
  speed: 5,
  rows: 6,
  direction: "up",
  fade: true,
  scroll: true,
  hold: false,
  welcome: "Willkommen zur Getränkebörse",
  bye: "Danke fürs Feiern! Kommt gut nach Hause.",
  ticker: "",
  explain: true,
  logosize: 52,
  position: "left",
  brand: true,
  font: 100,
  titleColor: "",
  entry: true,
};
function appearance(value) {
  const settings = {};
  for (const [key, base] of Object.entries(defaults)) {
    const v = value?.[key] ?? base;
    if (
      typeof v !== typeof base ||
      (typeof v === "string" && v.length > (key === "ticker" ? 1200 : 140))
    )
      throw Error("Anzeige prüfen.");
    settings[key] = key === "bye" && !v.trim() ? base : v;
  }
  const { direction, position, titleColor } = settings;
  if (
    !["up", "down"].includes(direction) ||
    !["left", "right"].includes(position) ||
    (titleColor && !/^#[a-f0-9]{6}$/i.test(titleColor))
  )
    throw Error("Anzeige prüfen.");
  for (const [key, min, max] of [
    ["seconds", 3, 15],
    ["secret", 0, 15],
    ["speed", 2, 20],
    ["rows", 3, 10],
    ["logosize", 28, 100],
    ["font", 70, 150],
  ]) {
    const v = settings[key];
    if (!Number.isInteger(v) || v < min || v > max)
      throw Error("Wert außerhalb des Bereichs.");
  }
  return settings;
}
function schedule(input, at) {
  const out = {};
  let previous = at;
  for (const key of ["last", "close", "end"]) {
    const v = input?.[key];
    if (!v) continue;
    if (
      !Number.isSafeInteger(v) ||
      v <= at ||
      v < previous ||
      v > 8640000000000000
    )
      throw Error("Reihenfolge der Endzeiten prüfen.");
    out[key] = v;
    previous = v;
  }
  if (input?.doors) {
    if (!Number.isSafeInteger(input.doors) || input.doors > at)
      throw Error("Einlass muss vor dem Börsenstart liegen.");
    out.doors = input.doors;
  }
  return out;
}
function levelFor(n, ranks) {
  if (ranks.length < 2) return 0;
  return Math.round(100 - (85 * ranks.indexOf(n)) / (ranks.length - 1));
}
// Keep aggregate activity and rank history coarse. Never expose quantities.
function graph(db, s, now, drinks) {
  const begin = now - 1800000;
  const activity = Array(30).fill(0);
  const counts = new Map();
  const traces = new Map(drinks.map((d) => [d.id, []]));
  const rows = db
    .prepare(
      "SELECT t,items FROM sales WHERE event=? AND t>=? AND t<=? AND void=0 ORDER BY t",
    )
    .all(s.event, Math.min(begin, s.start), now);
  const bucket = Math.max(1000, Math.ceil((now - s.start + 1) / 16));
  let cursor = 0,
    qty = 0;
  for (const r of rows) {
    r.values = JSON.parse(r.items);
    if (r.t >= begin)
      activity[Math.min(29, Math.floor((r.t - begin) / 60000))] +=
        r.values.reduce((a, x) => a + x.n, 0);
  }
  for (let i = drinks.length ? 1 : 16; i <= 16; i++) {
    while (cursor < rows.length && rows[cursor].t < s.start + i * bucket) {
      const r = rows[cursor++];
      if (r.t >= s.start)
        for (const x of r.values) {
          counts.set(x.id, (counts.get(x.id) || 0) + x.n);
          qty += x.n;
        }
    }
    const ranks = [...new Set(drinks.map((d) => counts.get(d.id) || 0))].sort(
      (a, b) => a - b,
    );
    for (const d of drinks)
      traces.get(d.id).push(levelFor(counts.get(d.id) || 0, ranks));
  }
  const peak = Math.max(1, ...activity);
  return {
    activity: activity.map((x) => Math.round((x / peak) * 12)),
    traces,
    current: { counts, qty },
  };
}
module.exports = { appearance, schedule, graph, levelFor };
