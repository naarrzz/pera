// Pera import from other trackers and personal sheets: CSV, pasted rows (Google Sheets, Excel, Notes) and .xlsx.
// Pure functions, shared by the app and the tests (node test.mjs). Nothing here touches the saved data.
(function (root) {
  "use strict";
  const P = root.PeraParse || (typeof require !== "undefined" ? require("./parse.js") : null);
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const r2 = v => Math.round(v * 100) / 100;

  // ---------- reading the table ----------
  // CSV or tab-separated text → rows of cells. Quotes, "" inside quotes and line breaks inside quotes work.
  function readTable(text) {
    text = String(text || "").replace(/^﻿/, "").replace(/\r\n?/g, "\n");
    const first = text.split("\n").find(l => l.trim()) || "";
    const sep = (first.match(/\t/g) || []).length >= 1 ? "\t" : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : ",";
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
      if (c === '"' && cell === "") q = true;
      else if (c === sep) { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
  }

  // .xlsx is a zip of XML files. Reads every sheet with the browser's own unzip (DecompressionStream), no library.
  async function readXlsx(buf) {
    const b = new Uint8Array(buf), dv = new DataView(b.buffer, b.byteOffset, b.byteLength), files = {};
    let eocd = -1; for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error("Not an .xlsx file");
    let p = dv.getUint32(eocd + 16, true); const n = dv.getUint16(eocd + 10, true), dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      if (!/^xl\/(sharedStrings|workbook|worksheets\/sheet\d+)\.xml$|^xl\/_rels\/workbook\.xml\.rels$/.test(name)) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = b.subarray(start, start + size);
      files[name] = method === 0 ? dec.decode(raw) : await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    const xml = s => new DOMParser().parseFromString(s, "application/xml");
    const shared = files["xl/sharedStrings.xml"] ? [...xml(files["xl/sharedStrings.xml"]).getElementsByTagName("si")].map(si => [...si.getElementsByTagName("t")].map(t => t.textContent).join("")) : [];
    const rels = {}; if (files["xl/_rels/workbook.xml.rels"]) [...xml(files["xl/_rels/workbook.xml.rels"]).getElementsByTagName("Relationship")].forEach(r => { rels[r.getAttribute("Id")] = r.getAttribute("Target").replace(/^\/?(xl\/)?/, "xl/"); });
    const wb = files["xl/workbook.xml"] ? [...xml(files["xl/workbook.xml"]).getElementsByTagName("sheet")] : [];
    const list = wb.length ? wb.map(s => ({ name: s.getAttribute("name"), file: rels[s.getAttribute("r:id")] || rels[s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id")] }))
      : Object.keys(files).filter(f => f.includes("worksheets/")).map((f, i) => ({ name: "Sheet" + (i + 1), file: f }));
    const col = ref => { let v = 0; for (const ch of ref.replace(/\d+/g, "")) v = v * 26 + ch.charCodeAt(0) - 64; return v - 1; };
    return list.filter(s => files[s.file]).map(s => {
      const rows = [];
      [...xml(files[s.file]).getElementsByTagName("row")].forEach(r => {
        const out = [];
        [...r.getElementsByTagName("c")].forEach(c => {
          const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0], is = c.getElementsByTagName("is")[0];
          let val = t === "s" && v ? shared[+v.textContent] || "" : t === "inlineStr" && is ? is.textContent : v ? v.textContent : "";
          // dates are numbers in Excel; a style says so, but reading styles is overkill: the date column guess turns serials into dates
          out[col(c.getAttribute("r") || "A")] = String(val).trim();
        });
        if (out.some(Boolean)) rows.push(Array.from(out, x => x || ""));
      });
      return { name: s.name, rows };
    });
  }

  // ---------- understanding cells ----------
  // "₱1,234.50" "-500" "(500)" "1.234,50" "PHP 99" → number (sign kept); null if not a number
  function amt(s) {
    let x = String(s == null ? "" : s).trim(); if (!x) return null;
    let neg = /^\(.*\)$/.test(x) || /^-|-$|^−/.test(x) || /\bdr\b/i.test(x); x = x.replace(/[()−]/g, "").replace(/\b(php|dr|cr)\b/ig, "").replace(/[₱$€£¥\s]|^[a-z]{1,3}(?=\d)/ig, "").replace(/^-|-$/g, "");
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(x)) x = x.replace(/\./g, "").replace(",", "."); // 1.234,50
    else if (/^\d+,\d{1,2}$/.test(x)) x = x.replace(",", ".");
    else x = x.replace(/,/g, "");
    if (!/^\d*\.?\d+$/.test(x)) return null;
    const v = parseFloat(x); return isFinite(v) ? r2(neg ? -v : v) : null;
  }
  // A date cell → ms (local time). order: "mdy" | "dmy" for 3/4/2026. Excel serial numbers work too.
  // A month alone ("Feb 2026", "2026-02") lands on the 28th: monthly totals from a summary sheet.
  function date(s, order) {
    const x = String(s == null ? "" : s).trim().toLowerCase(); if (!x) return null;
    let m, y, mo, d, h = 12, mi = 0;
    const tm = x.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/);
    if (tm) { h = +tm[1] % 12 + (tm[3] === "pm" ? 12 : tm[3] === "am" ? 0 : +tm[1] >= 12 ? 12 : 0); if (!tm[3]) h = +tm[1]; mi = +tm[2]; }
    if (/^\d{5}(\.\d+)?$/.test(x)) { const v = +x; if (v > 20000 && v < 80000) { const t = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 864e5)); return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours() || 12, t.getUTCMinutes()).getTime(); } return null; }
    if ((m = x.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) { y = +m[1]; mo = +m[2] - 1; d = +m[3]; }
    else if ((m = x.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; const a = +m[1], b = +m[2]; if (order === "dmy" || (order !== "mdy" && a > 12)) { d = a; mo = b - 1; } else { mo = a - 1; d = b; } }
    else if ((m = x.match(/^(?:[a-z]+,?\s+)?([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/)) && MONTHS.includes(m[1].slice(0, 3))) { mo = MONTHS.indexOf(m[1].slice(0, 3)); d = +m[2]; y = +m[3]; }
    else if ((m = x.match(/^(?:[a-z]+,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})/)) && MONTHS.includes(m[2].slice(0, 3))) { d = +m[1]; mo = MONTHS.indexOf(m[2].slice(0, 3)); y = +m[3]; }
    else if ((m = x.match(/^([a-z]{3,9})\.?\s+(\d{4})$/)) && MONTHS.includes(m[1].slice(0, 3))) { mo = MONTHS.indexOf(m[1].slice(0, 3)); y = +m[2]; d = 28; }
    else if ((m = x.match(/^(\d{4})[-/](\d{1,2})$/))) { y = +m[1]; mo = +m[2] - 1; d = 28; }
    else return null;
    if (mo < 0 || mo > 11 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
    const t = new Date(y, mo, d, h, mi); return t.getMonth() === mo ? t.getTime() : null;
  }
  // 3/4/2026: is it March 4 or April 3? Any first number over 12 means day first.
  function dateOrder(cells) {
    let dmy = 0, mdy = 0; cells.forEach(c => { const m = String(c || "").match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); if (m) { if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; } });
    return dmy > mdy ? "dmy" : "mdy";
  }

  // ---------- which column is which ----------
  const FIELDS = ["date", "time", "amount", "out", "in", "type", "category", "account", "to", "note", "fee"];
  const HEAD = {
    date: /^(date|day|petsa|araw|transaction date|posting date|month|buwan|period)\b/,
    time: /^(time|oras)$/,
    amount: /^(amount|amt|value|halaga|magkano|total|price|presyo|sum)\b/,
    out: /^(expense|expenses|out|outflow|debit|withdrawal|spent|gastos|gastusin|money out|labas|paid out)\b/,
    in: /^(income|in|inflow|credit|deposit|received|kita|pasok|money in)\b/,
    type: /^(type|kind|uri|transaction type|in\/out|direction|flow)\b/,
    category: /^(category|categories|kategorya|cat|tag|tags|label|class)\b/,
    account: /^(account|accounts|wallet|from account|source|bank|payment method|paid with|mode|from)\b/,
    to: /^(to account|to|destination|target account|transfer to)\b/,
    note: /^(note|notes|description|desc|details|memo|remarks|item|name|title|payee|merchant|particulars|para saan|detalye)\b/,
    fee: /^(fee|fees|charge|charges|bayad sa transfer)\b/
  };
  // header row → { field: column index }; looks at the values too when the header says nothing
  function guess(rows) {
    const head = (rows[0] || []).map(h => String(h).toLowerCase().replace(/[^\p{L}\d/ ]+/gu, " ").replace(/\s+/g, " ").trim());
    const body = rows.slice(1, 60), map = {}, used = new Set();
    const take = (f, i) => { if (i >= 0 && !used.has(i) && map[f] == null) { map[f] = i; used.add(i); } };
    ["to", "date", "time", "type", "category", "account", "note", "fee", "out", "in", "amount"].forEach(f => take(f, head.findIndex((h, i) => !used.has(i) && HEAD[f].test(h))));
    const share = (i, ok) => { const v = body.map(r => r[i]).filter(x => x != null && x !== ""); return v.length ? v.filter(ok).length / v.length : 0; };
    const cols = (rows[0] || []).map((_, i) => i).filter(i => !used.has(i));
    if (map.date == null) take("date", cols.find(i => share(i, x => date(x) != null) > 0.8));
    if (map.amount == null && map.out == null && map.in == null) take("amount", cols.filter(i => !used.has(i)).find(i => share(i, x => amt(x) != null) > 0.8));
    if (map.note == null) take("note", cols.filter(i => !used.has(i)).find(i => share(i, x => /[a-z]{3}/i.test(x) && amt(x) == null && date(x) == null) > 0.6));
    const hasHead = head.some(h => FIELDS.some(f => HEAD[f].test(h))) || !(rows[0] || []).some(x => amt(x) != null || date(x) != null);
    return { map, hasHead };
  }

  // ---------- rows → entries ----------
  const TYPE_OUT = /^(exp|expense|expenses|out|outflow|debit|dr|spend|spent|gastos|labas|payment|withdrawal|bayad|−|-)\b/i;
  const TYPE_IN = /^(inc|income|in|inflow|credit|cr|deposit|received|kita|pasok|refund|\+)\b/i;
  const TYPE_X = /^(transfer|xfer|lipat|move|internal)\b/i;
  // opts: { map, hasHead, order, flip } flip = positive amounts are spending (a sheet of expenses with no signs)
  // → [{ row, kind, amt, t, cat, acc, to, note, fee, err }] with the sheet's own words for cat/acc/to
  function entries(rows, opts) {
    const m = opts.map || {}, body = opts.hasHead ? rows.slice(1) : rows;
    const order = opts.order || (m.date != null ? dateOrder(body.map(r => r[m.date])) : "mdy");
    const cell = (r, f) => m[f] == null ? "" : String(r[m[f]] == null ? "" : r[m[f]]).trim();
    return body.map((r, n) => {
      const e = { row: n + (opts.hasHead ? 2 : 1), kind: null, amt: null, t: null, cat: cell(r, "category"), acc: cell(r, "account"), to: cell(r, "to"), note: cell(r, "note"), fee: Math.abs(amt(cell(r, "fee")) || 0) };
      const ty = cell(r, "type");
      let v = null;
      if (m.out != null || m.in != null) { const o = amt(cell(r, "out")), i = amt(cell(r, "in")); if (o) { v = Math.abs(o); e.kind = "exp"; } else if (i) { v = Math.abs(i); e.kind = "inc"; } else if (m.amount != null) v = amt(cell(r, "amount")); }
      else v = amt(cell(r, "amount"));
      if (!e.kind) {
        if (TYPE_X.test(ty)) e.kind = "xfer"; else if (TYPE_IN.test(ty)) e.kind = "inc"; else if (TYPE_OUT.test(ty)) e.kind = "exp";
        else if (v != null) e.kind = v < 0 ? "exp" : opts.flip ? "exp" : m.type != null || opts.signed ? "inc" : "exp";
      }
      if (v == null || v === 0) e.err = "amount"; else e.amt = Math.abs(v);
      let t = date(cell(r, "date"), order); const tm = cell(r, "time").match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
      if (t != null && tm) { const d = new Date(t); d.setHours(+tm[1] % 12 + (/pm/i.test(tm[3] || "") ? 12 : /am/i.test(tm[3] || "") ? 0 : +tm[1] >= 12 ? 12 : 0), +tm[2]); if (!tm[3]) d.setHours(+tm[1]); t = d.getTime(); }
      if (t == null && !e.err) e.err = "date"; e.t = t;
      if (e.kind === "xfer" && !e.to) e.err = e.err || "to";
      if (/^(total|subtotal|kabuuan|grand total|balance)\b/i.test(e.note || e.cat) && !e.acc) e.err = e.err || "total"; // a sum row at the bottom of a sheet
      return e;
    });
  }
  // Are amounts in this sheet signed (+ income / − spending)? If none are negative, it's probably a list of expenses.
  const signed = (rows, m, hasHead) => m.amount != null && (hasHead ? rows.slice(1) : rows).some(r => (amt(r[m.amount]) || 0) < 0);

  // The sheet's category → a Pera category: same name, then a keyword in its words ("🍔 Food & Drinks" → Food & coffee)
  function catFor(raw, kind, cats) {
    cats = cats || P.DEFAULT_CATS; const want = kind === "inc" ? "inc" : "exp";
    const clean = String(raw || "").toLowerCase().replace(/[^\p{L}\d&' -]+/gu, " ").replace(/\s+/g, " ").trim();
    if (!clean) return null;
    const same = cats.find(c => c.type === want && !c.x && c.name.toLowerCase() === clean); if (same) return same.name;
    const words = clean.split(/[ &/-]+/).filter(Boolean);
    for (const w of words) { const c = cats.find(c => c.type === want && !c.x && c.kw && c.kw.split(" ").some(k => k && (w === k || (k.length > 3 && w.startsWith(k)) || (w.length > 3 && k.startsWith(w))))); if (c) return c.name; }
    const MORE = { exp: { utilities: "Bills & subs", subscriptions: "Bills & subs", subscription: "Bills & subs", bills: "Bills & subs", groceries: "Food & coffee", grocery: "Food & coffee", drinks: "Food & coffee", dining: "Food & coffee", restaurant: "Food & coffee", eating: "Food & coffee", fare: "Transport", commute: "Transport", travel: "Transport", fuel: "Transport", health: "Gym & supps", fitness: "Gym & supps", education: "School & license", tuition: "School & license", clothing: "Shopping", personal: "Shopping", gifts: "Gifts & lent", gift: "Gifts & lent", charity: "Gifts & lent", donation: "Gifts & lent", fees: "Fees", charges: "Fees", loan: "Debt payments", loans: "Debt payments", debt: "Debt payments", credit: "Debt payments", family: "Family", household: "Family", date: "Dates", dates: "Dates" },
      inc: { salary: "Salary", wage: "Salary", wages: "Salary", allowance: "Baon", freelance: "Clients & business", business: "Clients & business", sales: "Clients & business", interest: "Interest & cashback", cashback: "Interest & cashback", rewards: "Interest & cashback", refund: "Reimburse", reimbursement: "Reimburse", gift: "Other income", gifts: "Other income", bonus: "Salary" } }[want];
    for (const w of words) if (MORE[w] && cats.some(c => c.name === MORE[w])) return MORE[w];
    return null;
  }
  // Same money already in Pera? Same account, kind and amount within a day.
  function isDup(e, accId, list) {
    return (list || []).some(t => t.kind === e.kind && Math.abs(+t.amt - e.amt) < 0.01 && Math.abs(t.t - e.t) < 864e5 * 1.01 && (t.acc === accId || t.to === accId));
  }

  const api = { readTable, readXlsx, amt, date, dateOrder, guess, entries, signed, catFor, isDup, FIELDS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PeraImport = api;
})(typeof window !== "undefined" ? window : globalThis);
