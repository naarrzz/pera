// node mail-worker/test.mjs — runs the Worker against a real SQLite (node:sqlite) shaped like D1. Sample data is made up.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import worker, { readEmail, verifyCode, newId, newKey } from "./worker.js";

// tiny D1 look-alike
function d1() {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));
  const stmt = (sql, args = []) => ({
    sql, args, bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) || null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes) } }; }
  });
  return { prepare: sql => stmt(sql), batch: async list => Promise.all(list.map(s => s.run())), raw: db };
}

let fail = 0;
const check = (name, ok, extra = "") => { if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", name, ok ? "" : extra); };
const mime = (from, subj, html, extra = "") => `From: ${from}\r\nTo: abc@in.narzangelo.com\r\nSubject: ${subj}\r\nMessage-ID: <${Math.random()}@x>\r\nDate: Mon, 7 Dec 2026 10:00:00 +0800\r\n${extra}MIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n${html}\r\n`;

// address and key
const id = newId(), key = newKey();
check("address id is 10 safe characters", /^[a-hjkmnp-z2-9]{10}$/.test(id), id);
check("key is 43 url-safe characters", /^[A-Za-z0-9_-]{43}$/.test(key), key);

// Gmail's forwarding confirmation: only the code
const vf = mime("Gmail Team <forwarding-noreply@google.com>", "(#123456789) Gmail Forwarding Confirmation - Receive Mail from someone@gmail.com",
  "someone@gmail.com has requested to automatically forward mail to your email address<br>Confirmation code: 123456789<br>To allow someone@gmail.com =\r\nto automatically forward mail, click https://mail-settings.google.com/mail/vf-secret");
const v = await readEmail(vf);
check("forwarding confirmation keeps the code and link only", v && v.dir === "verify" && v.code === "123456789" && v.link === "https://mail-settings.google.com/mail/vf-secret" && !JSON.stringify(v).includes("requested"), JSON.stringify(v));
check("code from someone else is ignored", verifyCode("evil@x.com", "(#123456789) Gmail Forwarding Confirmation", "") === null);

// newer Gmail: a link, no code
const vl = await readEmail(mime("Gmail Team <forwarding-noreply@google.com>", "Gmail Forwarding Confirmation - Receive Mail from someone@gmail.com",
  '<p>someone@gmail.com has requested to automatically forward mail to your email address.</p><p>To allow this, <a href="https://mail-settings.google.com/mail/vf-%5BANGjdJ9x%5D-abc&amp;x=1">click here</a></p>'));
check("link-only confirmation keeps the link", vl && vl.dir === "verify" && vl.link === "https://mail-settings.google.com/mail/vf-%5BANGjdJ9x%5D-abc&x=1" && !vl.code, JSON.stringify(vl));

// bank email → same item as Code.gs
const bank = await readEmail(mime("MariBank PH Alerts <alerts@maribank.com.ph>", "Successful Debit Card Transaction",
  "<span>Hi NAME,<br>Your MariCard Debit transaction was successful:<br><br>Transaction Amount: PHP 35.00<br>Merchant: 7-Eleven-ST1234<br><br>Please save</span>"));
check("bank email becomes a parsed item", bank && bank.dir === "out" && bank.bank === "maribank" && bank.amt === 35 && bank.merchant === "7-Eleven-ST1234" && bank.id.startsWith("m-") && bank.t === Date.parse("2026-12-07T02:00:00Z"), JSON.stringify(bank));
check("parsed item has no email body", bank && !("raw" in bank) && !JSON.stringify(bank).includes("Hi NAME"), JSON.stringify(bank));

// forwarded by hand
const fwd = await readEmail(mime("Me <me@gmail.com>", "Fwd: Your Send Money transaction is successful",
  "---------- Forwarded message ---------<br>From: Metrobank &lt;ebanking@metrobank.com.ph&gt;<br>Subject: Your Send Money transaction is successful<br><br><p>Recipient Account: METROBANK</p><p>Amount: PHP 5,000.00</p>"));
check("hand-forwarded bank email still parses", fwd && fwd.bank === "metrobank" && fwd.amt === 5000, JSON.stringify(fwd));

// dropped
check("one-time code email is dropped", (await readEmail(mime("alerts@maribank.com.ph", "Your OTP", "Your OTP is 123456. Transaction Amount: PHP 35.00"))) === null);
check("random email is dropped", (await readEmail(mime("news@shop.com", "Sale!", "<p>50% off PHP 999</p>"))) === null);
check("bank promo with no transaction is dropped", (await readEmail(mime("ebanking@metrobank.com.ph", "Your Send Money transaction is being processed", "<p>Amount: PHP 5,000.00</p>"))) === null);

// HTTP + email handler end to end
const env = { DB: d1(), MAIL_DOMAIN: "in.narzangelo.com" };
const call = async (method, path, body) => {
  const res = await worker.fetch(new Request("https://mail.narzangelo.com" + path, { method, body: body && JSON.stringify(body) }), env);
  return [res.status, await res.json()];
};
const [s1, made] = await call("POST", "/new");
check("POST /new makes an inbox", s1 === 200 && /^[a-z2-9]{10}@in\.narzangelo\.com$/.test(made.address) && made.key.length === 43 && made.url === "https://mail.narzangelo.com/", JSON.stringify(made));
const stored = env.DB.raw.prepare("SELECT keyhash FROM inboxes").get();
check("only a hash of the key is stored", stored.keyhash.length === 64 && stored.keyhash !== made.key);
check("wrong key is refused", (await call("GET", "/?key=" + "x".repeat(43)))[1].error === "bad key");

const deliver = async (to, raw) => { let rejected = null; await worker.email({ to, raw, rawSize: raw.length, setReject: r => { rejected = r; } }, env); return rejected; };
check("unknown address is rejected", (await deliver("nobody00xx@in.narzangelo.com", vf)) === "Unknown address");
await deliver(made.address, vf);
await deliver(made.address.replace("@", "+x@"), mime("alerts@maribank.com.ph", "Successful Debit Card Transaction", "Your MariCard Debit transaction was successful: Transaction Amount: PHP 93.00 Merchant: GRAB MOVEIT Please save"));
await deliver(made.address, mime("news@shop.com", "Sale!", "<p>50% off PHP 999</p>"));
const [, got] = await call("GET", "/?key=" + made.key + "&since=0");
check("GET returns the code and the bank item only", got.items.length === 2 && got.items.some(i => i.code === "123456789") && got.items.some(i => i.amt === 93), JSON.stringify(got));
const rows = env.DB.raw.prepare("SELECT json FROM items").all().map(r => r.json).join(" ");
check("nothing but parsed fields in storage", !/Please save|Hi NAME|requested/.test(rows), rows);

const [, t1] = await call("POST", "/", { key: made.key, from: "GCash", text: "You received P800.00 from Pay and Go. New balance is P800.00 11-02-26 2:27PM. Ref no. 1" });
const [, t2] = await call("POST", "/", { key: made.key, from: "GCash", text: "Your OTP to link your device is 000000." });
check("texts: saved, and codes refused", t1.ok && t1.id && t2.skipped === "code", JSON.stringify([t1, t2]));

const [, del] = await call("POST", "/", { key: made.key, del: got.items.map(i => i.id) });
const [, after] = await call("GET", "/?key=" + made.key + "&since=0");
check("del removes pulled items", del.removed === 2 && after.items.length === 1 && after.items[0].id === t1.id, JSON.stringify([del, after]));

env.DB.raw.prepare("UPDATE items SET t = ?").run(Date.now() - 20 * 864e5);
await worker.scheduled({}, env, { waitUntil: p => p });
await new Promise(r => setTimeout(r, 10));
check("daily clean-up removes old items", env.DB.raw.prepare("SELECT COUNT(*) AS n FROM items").get().n === 0);

await call("POST", "/", { key: made.key, drop: true });
check("drop deletes the inbox", (await call("GET", "/?key=" + made.key))[1].error === "bad key" && (await deliver(made.address, vf)) === "Unknown address");

// Pera's filter search must list the same banks as the parser
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8"), { SENDERS } = await import("./code.gen.js");
check("Pera's Gmail filter matches SENDERS in Code.gs", html.includes("const BANK_SENDERS = " + JSON.stringify(SENDERS).replace(/","/g, '", "')));

console.log(fail ? `\n${fail} failed` : "\nall passed");
process.exit(fail ? 1 : 0);
