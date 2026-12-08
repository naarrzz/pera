// Pera mail inbox (Cloudflare Worker).
// Each Pera user gets an address like k3x9q2m7ab@in.narzangelo.com and a secret key. They forward only their bank
// alert emails to it with one Gmail filter. This Worker reads each email in memory, keeps only what Pera needs
// (amount, merchant or person, bank, time) and drops the email itself. Pera pulls the items into Review with the key,
// then deletes them here. Same API as gmail/Code.gs, so Pera's sync works with either.
//   POST /new                     → { address, key, url }        make an inbox
//   GET  /?key=&since=            → { items }                    what arrived since `since` (ms)
//   POST / {key, del:[ids]}       → { ok, removed }              delete pulled items
//   POST / {key, drop:true}       → { ok }                       delete the inbox and everything in it
//   POST / {key, from, text}      → { ok, id } | { ok, skipped }  a text from the iPhone Shortcut (codes refused)
import PostalMime from "postal-mime";
import { parseMessage, toText, parseSms, isCode, skipReason, SENDERS } from "./code.gen.js";

const DAY = 864e5, KEEP_ITEMS = 14 * DAY, KEEP_INBOX = 90 * DAY, MAX_ITEMS = 500, MAX_RAW = 3e6;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...CORS } });

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
export const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function newId() { // 10 letters/digits, no look-alikes
  const abc = "abcdefghjkmnpqrstuvwxyz23456789", b = crypto.getRandomValues(new Uint8Array(10));
  return [...b].map(x => abc[x % abc.length]).join("");
}
export const newKey = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

async function inboxFor(db, key) {
  if (!key || String(key).length < 24) return null;
  return db.prepare("SELECT id FROM inboxes WHERE keyhash = ?").bind(await sha(String(key))).first();
}
async function save(db, inbox, item) {
  const n = await db.prepare("SELECT COUNT(*) AS n FROM items WHERE inbox = ?").bind(inbox).first();
  if (n && n.n >= MAX_ITEMS) return false;
  await db.prepare("INSERT OR IGNORE INTO items (inbox, id, t, json) VALUES (?, ?, ?, ?)").bind(inbox, item.id, item.t, JSON.stringify(item)).run();
  return true;
}

// ---------- email → item ----------
// Gmail's "confirm forwarding" email: only the code and/or the confirm link are kept, so Pera can show them in the setup steps.
// (Gmail used to send a code; since late 2026 it sends only a link.) The link only confirms forwarding to this same Pera address.
export function verifyCode(from, subj, text) {
  if (!/forwarding-noreply@google\.com/i.test(from)) return null;
  const m = String(subj).match(/\(#(\d{6,12})\)/) || String(text).match(/Confirmation code:\s*(\d{6,12})/i);
  return m ? m[1] : null;
}
export function verifyLink(from, html, text) {
  if (!/forwarding-noreply@google\.com/i.test(from)) return null;
  const urls = (String(html) + " " + String(text)).match(/https:\/\/(?:mail-settings|mail|isolated\.mail)\.google\.com\/[^\s"'<>)]+/gi) || [];
  const u = urls.find(x => /\/vf-|verify|confirm/i.test(x));
  return u ? u.replace(/&amp;/g, "&") : null;
}
const BANK_RE = new RegExp(SENDERS.map(s => s.replace(/[.]/g, "\\.")).join("|"), "i");
// An email forwarded by hand ("Fwd: ...") comes from the user; find the bank sender and subject inside it.
function unwrap(from, subj, text) {
  if (BANK_RE.test(from)) return { from, subj };
  const m = text.match(BANK_RE);
  if (!m) return null;
  const inner = text.match(/Subject:\s*([^\n]+)/i);
  return { from: m[0], subj: inner ? inner[1].trim() : String(subj).replace(/^\s*(fwd?|fw):\s*/i, "") };
}
// One email → one Review item, or null. Never returns or keeps the email body.
export async function readEmail(raw) {
  const e = await PostalMime.parse(raw);
  const from = (e.from && e.from.address) || "", subj = e.subject || "";
  const text = e.html ? toText(e.html) : String(e.text || "");
  const t = Date.parse(e.date) || Date.now();
  const id = "m-" + (await sha(e.messageId || from + subj + t)).slice(0, 20);
  if (/forwarding-noreply@google\.com/i.test(from)) {
    const code = verifyCode(from, subj, text), link = verifyLink(from, e.html || "", e.text || "");
    if (!code && !link) return null;
    return Object.assign({ id: "verify-" + (code || (await sha(link)).slice(0, 12)), t: Date.now(), dir: "verify" }, code ? { code } : {}, link ? { link } : {});
  }
  const src = unwrap(from, subj, text);
  if (!src || isCode(subj + " " + text)) return null;
  const it = parseMessage(src.from, src.subj, text);
  return it ? Object.assign({ id, t, subj: src.subj.slice(0, 140) }, it) : null;
}

async function onEmail(message, env) {
  const local = String(message.to).split("@")[0].toLowerCase().replace(/\+.*$/, "");
  const box = await env.DB.prepare("SELECT id FROM inboxes WHERE id = ?").bind(local).first();
  if (!box) return message.setReject("Unknown address");
  if (message.rawSize > MAX_RAW) return; // too big to be a bank alert
  let item = null;
  try { item = await readEmail(message.raw); } catch (err) { return; } // an odd email is dropped, never logged
  if (item) await save(env.DB, box.id, item);
}

// ---------- HTTP ----------
async function onRequest(req, env) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const url = new URL(req.url), db = env.DB;
  if (req.method === "POST" && url.pathname === "/new") {
    if (env.LIMIT) { const { success } = await env.LIMIT.limit({ key: req.headers.get("CF-Connecting-IP") || "x" }); if (!success) return json({ error: "too many, try again in a minute" }, 429); }
    const key = newKey(), now = Date.now();
    for (let i = 0; i < 5; i++) {
      const id = newId();
      const r = await db.prepare("INSERT OR IGNORE INTO inboxes (id, keyhash, created, last_seen) VALUES (?, ?, ?, ?)").bind(id, await sha(key), now, now).run();
      if (r.meta && r.meta.changes) return json({ address: id + "@" + env.MAIL_DOMAIN, key, url: url.origin + "/" });
    }
    return json({ error: "try again" }, 500);
  }
  if (url.pathname !== "/") return json({ error: "not found" }, 404);
  if (req.method === "GET") {
    const box = await inboxFor(db, url.searchParams.get("key"));
    if (!box) return json({ error: "bad key" }, 401);
    const since = Math.max(+url.searchParams.get("since") || 0, Date.now() - 30 * DAY);
    const { results } = await db.prepare("SELECT json FROM items WHERE inbox = ? AND t >= ? ORDER BY t LIMIT 300").bind(box.id, since).all();
    await db.prepare("UPDATE inboxes SET last_seen = ? WHERE id = ?").bind(Date.now(), box.id).run();
    return json({ items: results.map(r => JSON.parse(r.json)) });
  }
  if (req.method !== "POST") return json({ error: "bad method" }, 405);
  let b = {};
  try { b = JSON.parse(await req.text()); } catch (err) { return json({ error: "bad json" }, 400); }
  const box = await inboxFor(db, b.key);
  if (!box) return json({ error: "bad key" }, 401);
  if (b.drop) {
    await db.batch([db.prepare("DELETE FROM items WHERE inbox = ?").bind(box.id), db.prepare("DELETE FROM inboxes WHERE id = ?").bind(box.id)]);
    return json({ ok: true });
  }
  if (Array.isArray(b.del)) {
    const ids = b.del.map(String).slice(0, 300);
    let removed = 0;
    for (const id of ids) { const r = await db.prepare("DELETE FROM items WHERE inbox = ? AND id = ?").bind(box.id, id).run(); removed += (r.meta && r.meta.changes) || 0; }
    return json({ ok: true, removed });
  }
  const text = String(b.text || "").slice(0, 1000), from = String(b.from || "").slice(0, 80);
  if (!text) return json({ error: "no text" }, 400);
  const why = skipReason(text);
  if (why) return json({ ok: true, skipped: why });
  if (b.test) return json({ ok: true, test: true, parsed: parseSms(from, text) });
  const t = Date.now(), id = "sms-" + t.toString(36) + "-" + Math.random().toString(36).slice(2, 6);
  const ok = await save(db, box.id, Object.assign({ id, t, subj: "SMS · " + from, raw: text }, parseSms(from, text)));
  return ok ? json({ ok: true, id }) : json({ error: "inbox full, open Pera to pull" }, 507);
}

async function cleanUp(env) {
  const now = Date.now(), db = env.DB;
  await db.batch([
    db.prepare("DELETE FROM items WHERE t < ?").bind(now - KEEP_ITEMS),
    db.prepare("DELETE FROM items WHERE inbox IN (SELECT id FROM inboxes WHERE last_seen < ?)").bind(now - KEEP_INBOX),
    db.prepare("DELETE FROM inboxes WHERE last_seen < ?").bind(now - KEEP_INBOX)
  ]);
}

export default {
  fetch: (req, env) => onRequest(req, env).catch(() => json({ error: "server error" }, 500)),
  email: (message, env) => onEmail(message, env),
  scheduled: (event, env, ctx) => ctx.waitUntil(cleanUp(env))
};
