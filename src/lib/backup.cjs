const fs = require("node:fs"),
  path = require("node:path");
const tables = ["state", "sales", "assignments", "offers", "logos", "archive"];
function backups(db, root) {
  const folder = path.join(root, "backups");
  fs.mkdirSync(folder, { recursive: true });
  const list = () =>
    fs
      .readdirSync(folder)
      .filter((n) => /^\d{13}-(auto|manual|restore)\.sqlite$/.test(n))
      .sort()
      .reverse();
  function save(kind = "manual") {
    const name = Date.now() + "-" + kind + ".sqlite";
    const dest = path.join(folder, name);
    db.prepare("ATTACH DATABASE ? AS snapshot").run(dest + ".part");
    try {
      db.transaction(() => {
        for (const table of tables)
          db.exec(
            "CREATE TABLE snapshot." +
              table +
              " AS SELECT * FROM main." +
              table,
          );
        db.exec("CREATE TABLE snapshot.format AS SELECT 1 AS version");
      }).immediate();
    } finally {
      db.exec("DETACH DATABASE snapshot");
    }
    fs.renameSync(dest + ".part", dest);
    // Only rotate snapshots created by the automatic backup task.
    for (const old of list()
      .filter((n) => n.endsWith("-auto.sqlite"))
      .slice(96))
      fs.unlinkSync(path.join(folder, old));
    return name;
  }
  function restore(name) {
    if (!list().includes(name)) throw Error("Sicherung nicht gefunden.");
    save("restore");
    db.prepare("ATTACH DATABASE ? AS snapshot").run(path.join(folder, name));
    try {
      db.transaction(() => {
        if (
          db.prepare("SELECT version FROM snapshot.format").get()?.version !==
            1 ||
          db.prepare("SELECT COUNT(*) n FROM snapshot.state").get().n !== 1
        )
          throw Error("Sicherung ungültig.");
        for (const table of tables)
          db.exec(
            "DELETE FROM main." +
              table +
              "; INSERT INTO main." +
              table +
              " SELECT * FROM snapshot." +
              table,
          );
        const s = JSON.parse(
          db.prepare("SELECT data FROM state WHERE id=1").get().data,
        );
        s.rev = require("node:crypto").randomUUID();
        db.prepare("UPDATE state SET data=? WHERE id=1").run(JSON.stringify(s));
      }).immediate();
    } finally {
      db.exec("DETACH DATABASE snapshot");
    }
  }
  return {
    save,
    restore,
    remove(name) {
      if (!list().includes(name)) throw Error("Sicherung nicht gefunden.");
      fs.unlinkSync(path.join(folder, name));
    },
    list,
    file: (name) => (list().includes(name) ? path.join(folder, name) : null),
  };
}
module.exports = { backups };
