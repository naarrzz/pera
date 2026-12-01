// Pera quick-add parser: one line of text → a transaction. Shared by the app and the tests (node test.mjs).
(function (root) {
  "use strict";
  const DAY = 864e5;
  // x: true = doesn't count as income or spending (money moving between my own pockets, opening balances, loan money)
  const DEFAULT_CATS = [
    { name: "Food & coffee", icon: "🍔", type: "exp", kw: "food coffee kape lunch dinner breakfast meal kain snack starbucks dunkin jollibee mcdo 7-eleven 7eleven seven chagee pickup rice water tubig siomai pares zus samgyup lawson ministop alfamart" },
    { name: "Transport", icon: "🚗", type: "exp", kw: "jeep tric tricycle bus grab moveit move angkas joyride indrive lrt mrt taxi gas transpo pamasahe beep van ejeep pitx parking toll lalamove" },
    { name: "Bills & subs", icon: "💡", type: "exp", kw: "load wifi meralco kuryente electric water-bill icloud spotify netflix youtube claude anthropic chatgpt openai capcut subscription bill dito globe smart tnt pldt converge haircut" },
    { name: "Gym & supps", icon: "🏋️", type: "exp", kw: "gym creatine whey protein pocari gatorade supps supplements preworkout session locker" },
    { name: "Dates", icon: "👫", type: "exp", kw: "date dates" },
    { name: "Family", icon: "👪", type: "exp", kw: "nanay tatay family lola lolo pamilya mama papa" },
    { name: "School & license", icon: "🎓", type: "exp", kw: "school tuition enroll xerox print exam license review thesis pearson" },
    { name: "Shopping", icon: "🛍️", type: "exp", kw: "shopee lazada parcel shopping clothes shoes tiktokshop landmark armynavy" },
    { name: "Vape", icon: "🚬", type: "exp", kw: "vape pod juice cartridge" },
    { name: "Gifts & lent", icon: "🎁", type: "exp", kw: "gift regalo lent utang pautang" },
    { name: "Fees", icon: "🧾", type: "exp", kw: "fee fees charge tax" },
    { name: "Other", icon: "•", type: "exp", kw: "other misc random" },
    { name: "Salary", icon: "💼", type: "inc", kw: "salary sahod sweldo payroll payout" },
    { name: "Clients & business", icon: "💪", type: "inc", kw: "client clients coaching smm freelance edit business" },
    { name: "Content", icon: "📱", type: "inc", kw: "content tiktok fb facebook affiliate monetization brand collab" },
    { name: "Baon", icon: "💰", type: "inc", kw: "baon allowance" },
    { name: "Reimburse", icon: "↩️", type: "inc", kw: "bayad reimburse refund sukli ambag" },
    { name: "Interest & cashback", icon: "🌱", type: "inc", kw: "interest cashback cash-back" },
    { name: "Other income", icon: "➕", type: "inc", kw: "income" },
    { name: "Transfer", icon: "⇄", type: "inc", x: true, kw: "" },
    { name: "Loan money", icon: "💳", type: "inc", x: true, kw: "" },
    { name: "Debt payments", icon: "🏦", type: "exp", kw: "paylater spaylater installment hulog" }
  ];
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MOS = /^(mos?|months?|buwan)$/i;
  const STOP = new Set(["from", "sa", "to", "using", "via", "gamit", "with", "for", "ng", "at", "today", "ngayon", "php", "p"]);

  // "1,234.50" "1.5k" "₱300" → number; anything else → null
  function num(s) {
    if (s == null) return null;
    const m = String(s).trim().replace(/^[₱p]/i, "").match(/^(-?[\d,]*\.?\d+)(k)?$/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
    return isFinite(v) ? Math.round(v * 100) / 100 : null;
  }
  const norm = s => String(s || "").toLowerCase().replace(/[^a-z0-9#]+/g, "");
  function aliasesOf(a) {
    const out = (a.alias || []).slice();
    const n = norm(a.name); if (n) out.push(n);
    const first = norm(String(a.name || "").split(/[\s–-]+/)[0]); if (first && !out.includes(first)) out.push(first);
    return out;
  }
  function findAcc(w, accs) {
    const x = norm(w); if (x.length < 2) return null;
    const exact = accs.filter(a => aliasesOf(a).includes(x));
    if (exact.length === 1) return exact[0].id;
    if (exact.length > 1) return (exact.find(a => a.type !== "archive" && !a.hidden) || exact[0]).id;
    return null; // no guessing from the first letters: "shopee" the store must not become ShopeePay
  }
  function catByWord(w, cats, kind) {
    const x = String(w).toLowerCase();
    if (x.startsWith("#")) { const q = norm(x.slice(1)); return cats.find(c => norm(c.name).startsWith(q)) || null; }
    return cats.find(c => (!kind || c.type === kind) && c.kw && c.kw.split(" ").some(k => k && (x === k || (k.length > 3 && x.startsWith(k))))) || null;
  }
  function mkDate(m, d, now) {
    const y = now.getFullYear(); let t = new Date(y, m, d).getTime();
    if (t > now.getTime() + 2 * DAY) t = new Date(y - 1, m, d).getTime(); // "dec 30" typed in January means last year
    return t;
  }

  // ctx: { accs:[{id,name,type,alias}], cats, lastAcc, history:[tx], now }
  function parse(text, ctx) {
    const now = ctx.now ? new Date(ctx.now) : new Date();
    const accs = ctx.accs || [], cats = ctx.cats || DEFAULT_CATS;
    let s = String(text || "").trim();
    const r = { kind: null, amt: null, fee: 0, acc: null, to: null, cat: null, t: null, note: "" };
    if (s.startsWith("+")) { r.kind = "inc"; s = s.slice(1); }
    // "mari > gcash" or "mari>gcash": transfer with an explicit direction
    const arrow = s.match(/(\S+)\s*(?:>|→|->)\s*(\S+)/);
    if (arrow) {
      const a = findAcc(arrow[1], accs), b = findAcc(arrow[2], accs);
      if (a && b) { r.kind = "xfer"; r.acc = a; r.to = b; s = s.replace(arrow[0], " "); }
    }
    const toks = s.split(/\s+/).filter(Boolean), words = [], found = [];
    let pay = false, forced = null;
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i], lw = w.toLowerCase();
      if (lw === "fee" && num(toks[i + 1]) != null) { r.fee = num(toks[++i]); continue; }
      // months to pay (PayLater items): "3mos" "12months" "6 mos" "3 buwan"
      const mo = lw.match(/^(\d{1,2})(mos?|months?|buwan)$/);
      if (mo && +mo[1] >= 1) { r.mos = +mo[1]; continue; }
      if (r.amt != null && /^\d{1,2}$/.test(lw) && +lw >= 1 && MOS.test(toks[i + 1] || "")) { r.mos = +lw; i++; continue; }
      if (r.amt == null && num(w) != null) { r.amt = Math.abs(num(w)); continue; } // month days are taken by the "nov 20" rule below first
      if (["in", "income", "kita", "received", "natanggap"].includes(lw)) { r.kind = r.kind || "inc"; continue; }
      if (["pay", "bayad", "paid", "payment", "hulog"].includes(lw)) { pay = true; if (lw === "bayad" || lw === "hulog") words.push(w); continue; }
      if (["yesterday", "kahapon"].includes(lw)) { r.t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime(); continue; }
      const md = lw.match(/^(\d{1,2})\/(\d{1,2})$/); if (md) { r.t = mkDate(+md[1] - 1, +md[2], now); continue; }
      const mi = MONTHS.indexOf(lw.slice(0, 3));
      if (mi >= 0 && /^[a-z]+$/.test(lw) && lw.length <= 9 && /^\d{1,2},?$/.test(toks[i + 1] || "")) { r.t = mkDate(mi, parseInt(toks[++i]), now); if (/^\d{4}$/.test(toks[i + 1] || "")) { const y = +toks[++i]; const d = new Date(r.t); d.setFullYear(y); r.t = d.getTime(); } continue; }
      if (lw.startsWith("#")) { forced = catByWord(lw, cats); continue; }
      if (STOP.has(lw)) continue;
      const a = findAcc(lw, accs);
      if (a && !(r.kind === "xfer" && (a === r.acc || a === r.to))) { found.push(a); continue; }
      words.push(w);
    }
    r.note = words.join(" ");
    const loanOf = id => (accs.find(a => a.id === id) || {}).type === "loan";
    if (r.kind !== "xfer") {
      if (found.length >= 2 && r.kind !== "inc") {
        r.kind = "xfer";
        const loan = found.find(loanOf);
        if (pay && loan) { r.to = loan; r.acc = found.find(f => f !== loan); }
        else { r.acc = found[0]; r.to = found[1]; }
      } else if (pay && found.length === 1 && loanOf(found[0])) {
        r.kind = "xfer"; r.to = found[0]; r.acc = ctx.lastAcc && !loanOf(ctx.lastAcc) ? ctx.lastAcc : null;
      } else r.acc = found[0] || null;
    }
    if (r.kind !== "xfer") {
      // category: #tag, then a keyword in the words, then what this note was filed under last time
      let cat = forced;
      if (!cat && !r.kind) { // no + and no "in": a clear income word makes it income
        const ci = words.map(w => catByWord(w, cats, "inc")).find(Boolean), ce = words.map(w => catByWord(w, cats, "exp")).find(Boolean);
        if (ci && !ce) { r.kind = "inc"; cat = ci; }
      }
      r.kind = r.kind || (cat && cat.type === "inc" ? "inc" : "exp");
      if (!cat) cat = words.map(w => catByWord(w, cats, r.kind)).find(Boolean) || null;
      if (!cat && r.note) {
        const hit = (ctx.history || []).find(t => t.kind === r.kind && t.note && t.note.toLowerCase() === r.note.toLowerCase() && t.cat);
        if (hit) cat = cats.find(c => c.name === hit.cat) || null;
      }
      if (cat && cat.type !== r.kind && !forced) cat = null;
      r.cat = cat ? cat.name : (r.kind === "inc" ? "Other income" : "Other");
      if (!r.acc) r.acc = ctx.lastAcc || null;
    }
    return r;
  }

  // A pasted list (e.g. from Notes): one entry per line. A line that is only a date ("nov 28")
  // sets the day for the lines under it. Bullets and checkboxes are ignored.
  function parseList(text, ctx) {
    const out = []; let day = null;
    String(text || "").split(/\r?\n/).forEach(raw => {
      const line = raw.replace(/^\s*(?:[-*•–]\s*)?(?:\[[ xX]\]\s*)?/, "").trim();
      if (!line) return;
      const r = parse(line, ctx);
      if (r.amt == null && r.t != null && !r.note) { day = r.t; return; }
      if (r.t == null && day != null) r.t = day;
      out.push({ line, r });
    });
    return out;
  }

  // "GRAB MOVEIT" → "Grab", "7-Eleven-ST6299" → "7-Eleven"
  function cleanMerchant(m) {
    let s = String(m || "").replace(/[-\s]*(ST)?\d{3,}\b.*$/i, "").replace(/\s+-\s*$/, "").trim();
    if (/grab/i.test(s)) return "Grab";
    if (/move ?it/i.test(s)) return "MoveIt";
    return s.toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase());
  }
  function iconFor(a) { return { cash: "💵", wallet: "👛", savings: "🏦", invest: "📈", loan: "💳", asset: "💻", archive: "🗄" }[a.type] || "•"; }
  function toCSV(list, accName) {
    const q = v => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const rows = [["Date", "Kind", "Amount", "Fee", "Account", "To", "Category", "Note", "Source"]];
    list.forEach(t => { const d = new Date(t.t); rows.push([d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"),
      t.kind, t.amt, t.fee || 0, accName(t.acc), t.to ? accName(t.to) : "", t.cat || "", t.note || "", t.src || ""]); });
    return rows.map(r => r.map(q).join(",")).join("\n");
  }
  const api = { DEFAULT_CATS, parse, parseList, num, aliasesOf, findAcc, cleanMerchant, iconFor, toCSV };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PeraParse = api;
})(typeof window !== "undefined" ? window : globalThis);
