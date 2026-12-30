// npm run letter: puts two letters in a local table, runs the Worker once and shows what became of them. Nothing is printed or charged.
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";

process.env.WRANGLER_HIDE_BANNER = "true";
const port = await new Promise(done => { const probe = createServer().listen(0, "127.0.0.1", () => { const { port } = probe.address(); probe.close(() => done(port)); }); });

const d1 = (...args) => execFileSync("npx", ["wrangler", "d1", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const sql = command => d1("execute", "mail-letters", "--local", "--json", "--command", command);
d1("migrations", "apply", "mail-letters", "--local");
sql(`INSERT OR REPLACE INTO letters (id, name, line1, city, state, zip, text) VALUES
  ('INV-1042', 'Nora Feld', '1600 Pennsylvania Ave NW', 'Washington', 'DC', '20500', 'Dear Nora,' || char(10,10) || 'Your bike is ready.'),
  ('INV-1043', 'Sam Rivera', '700 Poplar St', 'Macon', 'GA', '31201', 'Dear [Name],' || char(10,10) || 'This one still has a blank in it.')`);

const worker = spawn("npx", ["wrangler", "dev", "--test-scheduled", "--port", String(port), "--var", "TRYING:yes"], { stdio: ["ignore", "ignore", "inherit"], detached: true });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { process.kill(-worker.pid); process.exit(1); });
try {
  const run = `http://127.0.0.1:${port}/__scheduled?cron=0+14+*+*+*`;
  for (let i = 0; ; i++) {
    try { if ((await fetch(run)).ok) break; } catch (error) { if (i > 40) throw error; }
    await new Promise(done => setTimeout(done, 1000));
  }
  let rows = [];
  for (let i = 0; i < 20 && (!rows.length || rows.some(row => row.status === "waiting")); i++) {
    await new Promise(done => setTimeout(done, 1000));
    rows = JSON.parse(sql("SELECT id, status, mail_id, note FROM letters ORDER BY id"))[0].results;
  }
  for (const row of rows) console.log(row.id, row.status, row.mail_id ?? row.note);
} finally {
  process.kill(-worker.pid);
}
