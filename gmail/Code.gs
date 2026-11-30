// Pera Gmail reader (Google Apps Script, runs in your own Google account).
// Reads bank alert emails and returns them as JSON for Pera's Review list. Read-only: it never sends, labels or deletes mail.
// The key: Pera makes one and sends it once with ?claim=KEY; the first claim is kept in this script's own storage.
// (Older setup: a Key.gs file with const PERA_KEY = "..."; still works and wins.)
// Deploy as a web app: Execute as "Me", access "Anyone" — the key is what keeps others out.

const SENDERS = [
  "alerts@maribank.com.ph", "onlinebanking@bpi.com.ph", "bpiinstapay@bpi.com.ph", "edpo-local-payments@bpi.com.ph",
  "no-reply.ph@cimb.com", "ebanking@metrobank.com.ph", "noreply@mayabank.ph"
];

function savedKey() {
  if (typeof PERA_KEY !== "undefined" && PERA_KEY) return PERA_KEY;
  return PropertiesService.getScriptProperties().getProperty("key") || "";
}
function keyOk(k) { const s = savedKey(); return !!k && !!s && String(k) === s; }

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.claim) { // first connect from Pera: keep this key if none is set yet
    const k = String(p.claim);
    if (k.length < 24) return json({ error: "short key" });
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const s = savedKey();
      if (!s) { PropertiesService.getScriptProperties().setProperty("key", k); return json({ ok: true, claimed: true }); }
      return s === k ? json({ ok: true }) : json({ error: "already connected to another Pera account" });
    } finally { lock.releaseLock(); }
  }
  if (!keyOk(p.key)) return json({ error: "bad key" });
  const since = Math.max(+p.since || 0, Date.now() - 60 * 864e5);
  return json({ items: readSince(since).concat(smsSince(since)) });
}

// ---------- SMS from the iPhone Shortcut ----------
// The Shortcut (Message automation) POSTs {"key","from","text"}. Texts are kept in this script's own storage for 60 days.
// One-time codes are refused and never stored.
function doPost(e) {
  let b = {};
  try { b = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return json({ error: "bad json" }); }
  if (!keyOk(b.key)) return json({ error: "bad key" });
  if (Array.isArray(b.del)) { // remove saved texts by id
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try { const props = PropertiesService.getScriptProperties(), list = JSON.parse(props.getProperty("sms") || "[]");
      const left = list.filter(x => !b.del.includes(x.id)); props.setProperty("sms", JSON.stringify(left)); return json({ ok: true, removed: list.length - left.length }); }
    finally { lock.releaseLock(); }
  }
  const text = String(b.text || "").slice(0, 1000), from = String(b.from || "").slice(0, 80);
  if (!text) return json({ error: "no text" });
  const why = skipReason(text);
  if (why) return json({ ok: true, skipped: why });
  if (b.test) return json({ ok: true, test: true, parsed: parseSms(from, text) }); // try a text without saving it
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const props = PropertiesService.getScriptProperties();
    const list = JSON.parse(props.getProperty("sms") || "[]").filter(x => x.t > Date.now() - 60 * 864e5).slice(-300);
    const t = Date.now(), id = "sms-" + t.toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    list.push({ id, t, from, text });
    props.setProperty("sms", JSON.stringify(list));
    return json({ ok: true, id });
  } finally { lock.releaseLock(); }
}
const isCode = s => /\b(OTP|one[- ]time|verification code|authentication code|PIN|code mo)\b/i.test(s) && !/(received|sent|paid)\s+(PHP|P|₱)/i.test(s);
// texts that move no money: failed payments, promos, notices without an amount
function skipReason(text) {
  if (isCode(text)) return "code";
  if (/(don'?t|do not) have enough|insufficient|unsuccessful|failed|declined|could not be (processed|completed)/i.test(text)) return "failed";
  if (/\b(rewards?|promo|T&Cs? apply|Fair Trade Permit|offer|congrats|pwede ka nang)\b/i.test(text)) return "promo";
  if (!AMT_RE.test(text)) return "no amount";
  return null;
}
const AMT_RE = /(?:^|[^A-Za-z])(?:PHP|Php|P|₱)\s?(\d[\d,]*(?:\.\d{1,2})?)/;
function smsSince(since) {
  const list = JSON.parse(PropertiesService.getScriptProperties().getProperty("sms") || "[]");
  return list.filter(x => x.t >= since).map(x => Object.assign({ id: x.id, t: x.t, subj: "SMS · " + x.from, raw: x.text }, parseSms(x.from, x.text)));
}
const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
// GCash / Metrobank / TikTok / Maya / bank texts. Anything it can't read still shows in Review with the raw text.
function parseSms(from, text) {
  const s = String(text).replace(/\s+/g, " "), f = String(from).toLowerCase() + " " + s.toLowerCase().slice(0, 40);
  const bank = /gcash/.test(f) ? "gcash" : /tiktok/.test(f) ? "tiktok" : /maya/.test(f) ? "maya" : /maribank|seabank/.test(f) ? "maribank" : /\bbpi\b/.test(f) ? "bpi" :
    /metrobank/.test(f) ? "metrobank" : /cimb/.test(f) ? "cimb" : /shopee/.test(f) ? "spay" : "unknown";
  const m = s.match(AMT_RE), amt = m ? num(m[1]) : null;
  // a bill / statement: "Your current bill of PHP1,234.56 is due on Jan 16, 2026"
  if (/\bbill of\b|amount due|total due/i.test(s) && amt) {
    const d = s.match(/(?:due on|paid by|due date:?)\s+([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/i);
    const due = d && MON[d[1].toLowerCase()] != null ? new Date(+d[3], MON[d[1].toLowerCase()], +d[2], 12).getTime() : null;
    return { dir: "stmt", bank, amt, due };
  }
  const balM = s.match(/balance(?: is| of|:)?\s*(?:PHP|Php|P|₱)\s?(\d[\d,]*(?:\.\d{1,2})?)/i);
  // whichever comes first decides: "You received ... " is money in, "Your payment of ..." is money out
  const iIn = s.search(/\b(received|natanggap|cash[- ]?in|credited|deposited|refunded)\b/i);
  const iOut = s.search(/\b(sent|paid|payment of|transaction of|purchase[ds]?|debited|cash[- ]?out|withdrawn?|transferred|spent)\b/i);
  const dir = iIn < 0 && iOut < 0 ? null : iIn < 0 ? "out" : iOut < 0 ? "in" : iIn < iOut ? "in" : "out";
  const party = pick(/\b(?:from|to|at)\s+(?:a\s+)?([A-Za-z0-9][A-Za-z0-9 .&'*-]{0,40}?)(?=\s+(?:with|on|w\/|via|using|ref|reference|has|have|was|is|account|ending|\d{1,2}[-/])\b|[.,]|$)/i, s);
  if (!amt || !dir) return { dir: dir || "out", bank, amt: null, party: party || null };
  return { dir, bank, amt, party: party || null, bal: balM ? num(balM[1]) : null };
}

function readSince(since) {
  const q = "from:(" + SENDERS.join(" OR ") + ") after:" + Math.floor(since / 1000);
  const out = [];
  GmailApp.search(q, 0, 150).forEach(th => th.getMessages().forEach(m => {
    if (m.getDate().getTime() < since) return;
    try { const it = parseMessage(m.getFrom(), m.getSubject(), toText(m.getBody())); if (it) out.push(Object.assign({ id: m.getId(), t: m.getDate().getTime(), subj: m.getSubject() }, it)); }
    catch (err) { /* one odd email shouldn't stop the rest */ }
  }));
  return out;
}

function toText(html) {
  return String(html).replace(/<(br|\/p|\/tr|\/div|\/blockquote)[^>]*>/gi, "\n").replace(/<\/td>/gi, " ").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#x2022;/g, "•").replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n");
}
const num = s => s == null ? null : parseFloat(String(s).replace(/,/g, ""));
const pick = (re, s) => { const m = s.match(re); return m ? m[1].trim() : null; };
const AMT = "PHP\\s*([\\d,]+(?:\\.\\d+)?)";
const noDigits = s => s ? s.replace(/\s*-\s*\d{3,}\s*$/, "").replace(/\s*\*{2,}\d+.*$/, "").trim() : s;

// Exported for tests (node gmail/test.mjs): sender, subject, plain text → { dir, bank, amt, fee?, merchant?, party? } or null
function parseMessage(from, subj, s) {
  from = String(from).toLowerCase();
  if (from.includes("maribank")) {
    if (/MariCard Debit transaction was successful/i.test(s)) {
      const m = s.match(/Transaction Amount:\s*([A-Z]{3})\s*([\d,]+(?:\.\d+)?)/i), merchant = pick(/Merchant:\s*(.+?)(?:\s+Please save|\n|$)/i, s);
      if (m && m[1].toUpperCase() !== "PHP") return { dir: "out", bank: "maribank", amt: null, fx: m[1].toUpperCase() + " " + m[2], merchant }; // foreign charge: peso amount comes later
      return { dir: "out", bank: "maribank", amt: m ? num(m[2]) : null, merchant };
    }
    if (/received a funds? transfer/i.test(s))
      return { dir: "in", bank: "maribank", amt: num(pick(new RegExp("Transfer amount:\\s*" + AMT, "i"), s)), party: noDigits(pick(/Transfer from:\s*([^\n]+)/i, s)) };
    if (/Your transfer of PHP/i.test(s))
      return { dir: "out", bank: "maribank", amt: num(pick(new RegExp("Transfer amount:\\s*" + AMT, "i"), s)), party: noDigits(pick(/Transfer to:\s*([^\n]+)/i, s)) };
    return null;
  }
  if (from.includes("bpi.com.ph")) {
    const amt = num(pick(new RegExp("Transfer Amount\\s*:?\\s*" + AMT, "i"), s) || pick(new RegExp("Amount\\s*:?\\s*" + AMT, "i"), s));
    const bank = pick(/Bank Name\s*:?\s*(.+?)\s*(?:\n|Transfer Amount)/i, s);
    if (!amt) return null;
    if (/incoming/i.test(subj) || /incoming/i.test(s)) return { dir: "in", bank: "bpi", amt, party: bank };
    if (/confirmation|successful/i.test(subj)) return { dir: "out", bank: "bpi", amt, fee: num(pick(new RegExp("Service Fee\\s*:?\\s*" + AMT, "i"), s)) || 0, party: bank };
    return null;
  }
  if (from.includes("cimb.com")) {
    if (!/successfully processed|successful/i.test(subj + " " + s)) return null;
    const amt = num(pick(new RegExp("(?:^|\\n)\\s*Amount:\\s*" + AMT, "i"), s));
    if (!amt) return null;
    if (/received|incoming/i.test(subj)) return { dir: "in", bank: "cimb", amt, party: noDigits(pick(/(?:from|Sender):\s*([^\n]+)/i, s)) };
    return { dir: "out", bank: "cimb", amt, fee: num(pick(new RegExp("Fee:\\s*" + AMT, "i"), s)) || 0, party: noDigits(pick(/Transferred to:\s*([^\n]+?)(?:\s*via|\n|$)/i, s)) };
  }
  if (from.includes("metrobank")) {
    if (!/is successful/i.test(subj)) return null; // skip "being processed", promos and security notices
    const amt = num(pick(new RegExp("Amount:\\s*" + AMT, "i"), s));
    return amt ? { dir: "out", bank: "metrobank", amt, party: pick(/(?:Recipient Account|Biller):\s*([^\n]+)/i, s) } : null;
  }
  if (from.includes("mayabank")) {
    const due = pick(/total amount due is\s*([\d,]+(?:\.\d+)?)/i, s);
    return due ? { dir: "stmt", bank: "maya", amt: num(due) } : null;
  }
  return null;
}

function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run this once from the editor: it asks for Gmail read permission and shows what it would send to Pera.
function testRun() { Logger.log(JSON.stringify(readSince(Date.now() - 7 * 864e5), null, 1)); }

if (typeof module !== "undefined") module.exports = { parseMessage, toText, parseSms, isCode, skipReason };
