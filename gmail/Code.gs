// Pera Gmail reader (Google Apps Script, runs in your own Google account).
// Reads bank alert emails and returns them as JSON for Pera's Review list. Read-only: it never sends, labels or deletes mail.
// The secret key lives in Key.gs (not in the public repo): const PERA_KEY = "...";
// Deploy as a web app: Execute as "Me", access "Anyone" — the key is what keeps others out.

const SENDERS = [
  "alerts@maribank.com.ph", "onlinebanking@bpi.com.ph", "bpiinstapay@bpi.com.ph", "edpo-local-payments@bpi.com.ph",
  "no-reply.ph@cimb.com", "ebanking@metrobank.com.ph", "noreply@mayabank.ph"
];

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!p.key || p.key !== PERA_KEY) return json({ error: "bad key" });
  const since = Math.max(+p.since || 0, Date.now() - 60 * 864e5);
  return json({ items: readSince(since) });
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

if (typeof module !== "undefined") module.exports = { parseMessage, toText };
