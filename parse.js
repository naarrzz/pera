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
    { name: "Reimburse", icon: "↩️", type: "inc", kw: "bayad reimburse refund ambag" },
    // sukli (change): kept = real income; returned = gives back money that came in, so it lowers income instead of counting as spending
    { name: "Change kept", icon: "🪙", type: "inc", kw: "sukli change kept keep-the-change" },
    { name: "Interest & cashback", icon: "🌱", type: "inc", kw: "interest cashback cash-back" },
    { name: "Other income", icon: "➕", type: "inc", kw: "income" },
    { name: "Transfer", icon: "⇄", type: "inc", x: true, kw: "" },
    { name: "Loan money", icon: "💳", type: "inc", x: true, kw: "" },
    { name: "Paid back", icon: "🤝", type: "inc", x: true, kw: "" }, // a friend paying their share of a split bill: back in the account, not income
    { name: "Debt payments", icon: "🏦", type: "exp", kw: "paylater spaylater installment hulog" },
    { name: "Change returned", icon: "↪️", type: "exp", back: true, kw: "sukli change binalik ibinalik returned" },
    // pabili / errand: money someone gave you to buy something for them. Not your income, and what you buy with it isn't your spending.
    { name: "Errand money", icon: "🛒", type: "inc", x: true, kw: "" }
  ];
  const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const MOS = /^(mos?|months?|buwan)$/i;
  const PABILI = /^(pabili|pinabili|ipinabili|errand)$/i;
  // recurring: "199 spotify gcash monthly", "+15000 sahod bpi kada buwan", "500 ipon mari > cimb every 2 weeks"
  const EVERY = { monthly: "month", "buwan-buwan": "month", buwanbuwan: "month", buwanan: "month", weekly: "week", "linggo-linggo": "week", lingguhan: "week", biweekly: "2weeks", "bi-weekly": "2weeks",
    yearly: "year", annually: "year", annual: "year", "taon-taon": "year", taunan: "year", daily: "day", "araw-araw": "day", arawaraw: "day" };
  const EVERY_UNIT = { month: "month", months: "month", buwan: "month", week: "week", weeks: "week", linggo: "week", year: "year", years: "year", taon: "year", day: "day", days: "day", araw: "day" };
  const SPLIT = /^(split|hati|hatian|hatiin|kkb)$/i, LEND = /^(utang|pautang|lent|inutang)$/i;
  const STOP = new Set(["from", "sa", "to", "using", "via", "gamit", "with", "for", "ng", "at", "today", "ngayon", "php", "p"]);

  // "1,234.50" "1.5k" "₱300" → number; anything else → null
  function num(s) {
    if (s == null) return null;
    const m = String(s).trim().replace(/^[₱p]/i, "").match(/^(-?[\d,]*\.?\d+)(k)?$/i);
    if (!m) return null;
    const v = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
    return isFinite(v) ? Math.round(v * 100) / 100 : null;
  }
  // ---------- other currencies ----------
  // "$12" "12usd" "12 usd" "usd 12" "€5". The peso is the main currency: amounts are always saved in pesos, next to the original.
  const CURS = { PHP: "Philippine peso", USD: "US dollar", EUR: "Euro", GBP: "British pound", JPY: "Japanese yen", KRW: "Korean won", SGD: "Singapore dollar", HKD: "Hong Kong dollar",
    AUD: "Australian dollar", CAD: "Canadian dollar", NZD: "New Zealand dollar", CHF: "Swiss franc", CNY: "Chinese yuan", TWD: "Taiwan dollar", THB: "Thai baht", MYR: "Malaysian ringgit",
    IDR: "Indonesian rupiah", VND: "Vietnamese dong", INR: "Indian rupee", AED: "UAE dirham", SAR: "Saudi riyal", QAR: "Qatari riyal", KWD: "Kuwaiti dinar", BHD: "Bahraini dinar", OMR: "Omani rial",
    SEK: "Swedish krona", NOK: "Norwegian krone", DKK: "Danish krone" };
  const CUR_WORDS = { dollar: "USD", dollars: "USD", euro: "EUR", euros: "EUR", yen: "JPY", peso: "PHP", pesos: "PHP", dirham: "AED", dirhams: "AED", riyal: "SAR", riyals: "SAR", baht: "THB" };
  const CUR_SIGNS = { "$": "USD", "us$": "USD", "s$": "SGD", "a$": "AUD", "c$": "CAD", "hk$": "HKD", "nt$": "TWD", "€": "EUR", "£": "GBP", "¥": "JPY", "₩": "KRW", "₱": "PHP" };
  const curOf = w => { const x = String(w || "").toLowerCase(); const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
    return has(CUR_SIGNS, x) ? CUR_SIGNS[x] : has(CUR_WORDS, x) ? CUR_WORDS[x] : has(CURS, x.toUpperCase()) ? x.toUpperCase() : null; };
  // one token with a number and maybe its currency → { v, cur }
  function amount(w) {
    const x = String(w || ""), plain = num(x);
    if (plain != null) return { v: plain, cur: /^[+-]?₱/.test(x) ? "PHP" : null };
    let m = x.match(/^([a-z]{0,3}[$€£¥₩₱]|[a-z]{3})(\d[\d,]*\.?\d*k?|\.\d+)$/i);
    if (m && curOf(m[1]) && num(m[2]) != null) return { v: num(m[2]), cur: curOf(m[1]) };
    m = x.match(/^(\d[\d,]*\.?\d*k?|\.\d+)([a-z]{3,7}|[$€£¥₩₱])$/i);
    if (m && curOf(m[2]) && num(m[1]) != null) return { v: num(m[1]), cur: curOf(m[2]) };
    return null;
  }
  const r2 = v => Math.round(v * 100) / 100;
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

  // ctx: { accs:[{id,name,type,alias,cur}], cats, lastAcc, history:[tx], now, rate: cur => pesos per unit,
  //        pick: { kind, acc, to, cat, t, mos } = what was tapped in the Add form; it wins over the guesses }
  // r.said = the parts that were really written in the text, not guessed
  function parse(text, ctx) {
    const now = ctx.now ? new Date(ctx.now) : new Date();
    const accs = ctx.accs || [], cats = ctx.cats || DEFAULT_CATS, pick = ctx.pick || {};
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
    let pay = false, forced = null, cur = null, feeCur = null, at = null, curTok = null;
    // split bill: "1860 samgyup gcash split bea carl migs" (equal, me included), "split bea 500 carl 400", "500 utang bea" (all of it is theirs)
    let sp = null, spWord = null;
    for (let i = 0; i < toks.length; i++) {
      const w = toks[i], lw = w.toLowerCase();
      if (lw === "fee" && amount(toks[i + 1])) { const f = amount(toks[++i]); r.fee = f.v; r.feeTyped = true; feeCur = f.cur || curOf(toks[i + 1]); if (!f.cur && feeCur) i++; continue; }
      if (/^@\d*\.?\d+$/.test(lw)) { at = parseFloat(lw.slice(1)) || null; continue; } // "@58.5": the exact rate used
      // months to pay (PayLater items): "3mos" "12months" "6 mos" "3 buwan"
      const mo = lw.match(/^(\d{1,2})(mos?|months?|buwan)$/);
      if (mo && +mo[1] >= 1) { r.mos = +mo[1]; continue; }
      if (r.amt != null && /^\d{1,2}$/.test(lw) && +lw >= 1 && MOS.test(toks[i + 1] || "")) { r.mos = +lw; i++; continue; }
      if (r.amt == null && curOf(lw) && num(toks[i + 1]) != null) { cur = curOf(lw); curTok = lw; continue; } // "usd 12"
      const am = r.amt == null && amount(w);
      if (sp && r.amt != null && sp.last && sp.last.amt == null && num(w) != null) { sp.last.amt = num(w); continue; }
      if (am) { r.amt = Math.abs(am.v); cur = am.cur || cur; if (!am.cur && !cur && curOf(toks[i + 1])) { curTok = toks[++i].toLowerCase(); cur = curOf(curTok); } continue; } // month days are taken by the "nov 20" rule below first
      if (["in", "income", "kita", "received", "natanggap"].includes(lw)) { r.kind = r.kind || "inc"; continue; }
      if (["pay", "bayad", "paid", "payment", "hulog"].includes(lw)) { pay = true; if (lw === "bayad" || lw === "hulog") words.push(w); continue; }
      if (["yesterday", "kahapon"].includes(lw)) { r.t = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime(); continue; }
      const md = lw.match(/^(\d{1,2})\/(\d{1,2})$/); if (md) { r.t = mkDate(+md[1] - 1, +md[2], now); continue; }
      const mi = MONTHS.indexOf(lw.slice(0, 3));
      if (mi >= 0 && /^[a-z]+$/.test(lw) && lw.length <= 9 && /^\d{1,2},?$/.test(toks[i + 1] || "")) { r.t = mkDate(mi, parseInt(toks[++i]), now); if (/^\d{4}$/.test(toks[i + 1] || "")) { const y = +toks[++i]; const d = new Date(r.t); d.setFullYear(y); r.t = d.getTime(); } continue; }
      if (lw.startsWith("#")) { forced = catByWord(lw, cats); continue; }
      if (SPLIT.test(lw)) { sp = sp || { lend: false, who: [], me: null }; continue; }
      if (LEND.test(lw) && !sp) { sp = { lend: true, who: [], me: null }; spWord = w; words.push(w); continue; }
      // "+1000 pabili mama gcash", "850 groceries pabili mama": the next word is who the money belongs to
      if (EVERY[lw]) { r.every = EVERY[lw]; continue; }
      if (/^(every|kada|tuwing)$/.test(lw)) { const n = String(toks[i + 1] || "").toLowerCase(), n2 = String(toks[i + 2] || "").toLowerCase();
        if (EVERY_UNIT[n]) { r.every = EVERY_UNIT[n]; i++; continue; }
        if (/^(2|two|dalawang)$/.test(n) && /^(weeks?|linggo)$/.test(n2)) { r.every = "2weeks"; i += 2; continue; } }
      if (PABILI.test(lw) && /^[\p{L}][\p{L}\d.'-]*$/u.test(toks[i + 1] || "") && !findAcc(toks[i + 1], accs) && amount(toks[i + 1]) == null) { const n = toks[++i]; r.for = n[0].toUpperCase() + n.slice(1); continue; }
      if (STOP.has(lw)) continue;
      const a = findAcc(lw, accs);
      if (a && !(r.kind === "xfer" && (a === r.acc || a === r.to))) { found.push(a); continue; }
      if (sp && /^[\p{L}][\p{L}\d.'-]*$/u.test(w)) {
        if (["me", "ako", "ko"].includes(lw)) { sp.me = sp.me || {}; sp.last = sp.me; continue; }
        const who = w[0].toUpperCase() + w.slice(1);
        let p = sp.who.find(x => x.who.toLowerCase() === lw); if (!p) sp.who.push(p = { who });
        sp.last = p; continue;
      }
      words.push(w);
    }
    r.note = words.filter(w => !(sp && sp.who.length && w === spWord)).join(" "); // "utang bea": the word named the lending, it isn't the note
    // "500 usd" when an account is called "USD …" and no other account was written: it names the account too
    if (curTok && cur !== "PHP" && !found.length && r.kind !== "xfer") { const a = findAcc(curTok, accs); if (a) found.push(a); }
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
    if ("for" in pick) r.for = pick.for || undefined;
    if ("every" in pick) r.every = pick.every || undefined;
    r.said = { kind: r.kind, acc: found.length || arrow && r.kind === "xfer" ? r.acc : null, to: r.to, cat: forced && forced.name, t: r.t, mos: r.mos || null };
    if (pick.kind === "xfer" && r.kind !== "xfer") { r.kind = "xfer"; r.acc = r.acc || ctx.lastAcc || null; }
    else if (pick.kind) { if (r.kind === "xfer" && pick.kind !== "xfer") r.to = null; r.kind = pick.kind; if (forced && forced.type !== r.kind) forced = null; }
    if (pick.acc) r.acc = pick.acc;
    if (pick.to && r.kind === "xfer") r.to = pick.to;
    if (pick.t) r.t = pick.t;
    if ("mos" in pick) r.mos = pick.mos || undefined;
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
      if (r.for && r.kind === "inc" && !forced) cat = cats.find(c => c.name === "Errand money") || cat; // money for a pabili isn't income
      if (r.for && cat && cat.back) cat = null; // giving back pabili money is just the errand closing, not "Change returned"
      r.cat = cat ? cat.name : (r.kind === "inc" ? "Other income" : "Other");
      const pc = pick.cat && cats.find(c => c.name === pick.cat); if (pc && pc.type === r.kind) r.cat = pc.name;
      if (!r.acc) r.acc = ctx.lastAcc || null;
    }
    toPeso(r, accs, ctx.rate, cur, feeCur, at, pick.acc || pick.to);
    // cash loan with a fixed plan (TrustLoan 3920 × 2): taking money out of it when nothing is owed yet,
    // the fee is whatever the plan adds on top of what you get ("tl > gcash 6790" → fee 1050). A typed fee wins.
    if (r.kind === "xfer" && !r.feeTyped && r.amt > 0) {
      const la = accs.find(a => a.id === r.acc), owed = la ? Math.max(0, -((ctx.bal || {})[la.id] || 0)) : 0;
      const f = la && la.type === "loan" && la.inst && la.inst.amt && la.inst.n ? r2(la.inst.amt * la.inst.n - r.amt) : 0;
      if (owed < 0.01 && f > 0 && f < r.amt) { r.fee = f; r.autoFee = true; }
    }
    // people tapped in the Add form win over the typed ones; typed amounts for the same name stay
    if (pick.split) { const old = sp ? sp.who : []; sp = pick.split.who.length ? { lend: !!pick.split.lend, me: pick.split.lend ? null : sp && sp.me, who: pick.split.who.map(n => old.find(x => x.who.toLowerCase() === n.toLowerCase()) || { who: n }) } : null; }
    if (sp && sp.who.length && r.kind === "exp" && r.amt != null) {
      r.splitMe = !sp.lend;
      const f = r.rate || 1, T = r.amt, given = sp.who.filter(p => p.amt != null), meSet = sp.me && sp.me.amt != null;
      const fixed = given.reduce((s, p) => s + p.amt * f, 0) + (meSet ? sp.me.amt * f : 0);
      const open = sp.who.length - given.length + (!sp.lend && !meSet ? 1 : 0); // people sharing what's left (me too, unless it's lending)
      const each = open ? Math.max(0, r2((T - fixed) / open)) : 0;
      r.split = sp.who.map(p => ({ who: p.who, amt: Math.min(T, p.amt != null ? r2(p.amt * f) : each) }));
      const others = r2(r.split.reduce((s, p) => s + p.amt, 0));
      if (others > T) r.split = r.split.map(p => ({ who: p.who, amt: r2(p.amt * T / others) }));
      r.mine = Math.max(0, r2(T - r.split.reduce((s, p) => s + p.amt, 0)));
    }
    return r;
  }

  // Turns the typed amount into pesos. With no currency written, the account's own currency is meant.
  // r.cur / r.fa = what was typed; r.cv = the amount in each foreign currency involved (a USD account's balance is a sum of these).
  function toPeso(r, accs, rate, cur, feeCur, at, tapped) {
    const own = id => (accs.find(a => a.id === id) || {}).cur || "PHP", src = own(r.acc), dst = r.kind === "xfer" ? own(r.to) : "PHP";
    cur = cur || src;
    const need = [cur, src, dst].filter((c, i, l) => c !== "PHP" && l.indexOf(c) === i);
    if (!need.length && (!feeCur || feeCur === "PHP")) { if (at && !tapped) r.note = (r.note + " @" + at).trim(); return; } // not a rate after all
    const rateOf = c => c === "PHP" ? 1 : at && c === (cur !== "PHP" ? cur : need[0]) ? at : (rate && rate(c)) || null;
    const fr = rateOf(feeCur || cur);
    if (need.concat(feeCur || []).some(c => !rateOf(c))) { if (r.amt != null) r.noRate = need.concat(feeCur || []).find(c => !rateOf(c)); r.amt = null; return; }
    if (r.fee) r.fee = r2(r.fee * fr);
    if (r.amt == null) return;
    const typed = r.amt; r.amt = r2(typed * rateOf(cur));
    if (cur !== "PHP") { r.cur = cur; r.fa = typed; r.rate = rateOf(cur); }
    if (need.length) { r.cv = {}; need.forEach(c => { r.cv[c] = c === cur ? typed : r2(r.amt / rateOf(c)); }); }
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
    const rows = [["Date", "Kind", "Amount", "Fee", "Account", "To", "Category", "Note", "Source", "Currency", "Original amount"]];
    list.forEach(t => { const d = new Date(t.t); rows.push([d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"),
      t.kind, t.amt, t.fee || 0, accName(t.acc), t.to ? accName(t.to) : "", t.cat || "", t.note || "", t.src || "", t.cur || "PHP", t.cur ? t.fa : t.amt]); });
    return rows.map(r => r.map(q).join(",")).join("\n");
  }
  // Questions and "bea paid" typed in quick add. Returns null for a normal entry.
  // { q: "trip", name } | { q: "tripend" } | { q: "settle", who, amt, acc } | { q: "keep", who } | { q: "spent", kind, cat, prev } | { q: "budget", cat } | { q: "owed", who } | { q: "balance", acc } | { q: "upcoming" }
  const QWORDS = new Set("magkano how much ilan gaano total spent gastos nagastos ginastos gastus ko ba ng sa this last month buwan ngayong nakaraang na ang yung my sino who owes owe owed utang may pa ni si kay budget left natitira balance bal laman upcoming bayarin due babayaran kinita income earned kita sahod ngayon this-month ?".split(" "));
  function ask(text, ctx) {
    const s = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!s || /^[+\d₱$]/.test(s)) return null;
    const accs = ctx.accs || [], cats = ctx.cats || DEFAULT_CATS;
    let m = s.match(/^(?:settle|paid|nagbayad(?: na)?|bayad na(?: si)?)\s+([a-zñ][\w'ñ-]*)(.*)$/) || s.match(/^([a-zñ][\w'ñ-]*)\s+(?:paid|nagbayad|bayad na|settled)(.*)$/);
    if (m && !QWORDS.has(m[1])) {
      let amt = null, acc = null;
      m[2].trim().split(" ").filter(Boolean).forEach(w => { const v = num(w); if (v != null && amt == null) amt = v; else if (!acc) acc = findAcc(w, accs); });
      return { q: "settle", who: m[1].replace(/^\w/, c => c.toUpperCase()), amt, acc };
    }
    // pabili done, the change is mine: "pabili mama done", "keep the change mama", "sukli sa'kin mama"
    m = s.match(/^(?:pabili|pinabili|errand)\s+([a-zñ][\w'ñ-]*)\s+(?:done|tapos(?: na)?|keep|kept|sa'?kin na)$/) || s.match(/^(?:keep(?: the)? (?:change|sukli)|sukli sa'?kin(?: na)?|sa'?kin na(?: ang| yung)? sukli)\s+(?:from |ni |kay |of )?([a-zñ][\w'ñ-]*)$/);
    if (m && !QWORDS.has(m[1])) return { q: "keep", who: m[1].replace(/^\w/, c => c.toUpperCase()) };
    // travel mode: "trip baguio" starts one, "end trip" stops it, "trip" alone shows the one going on
    if (/^(?:end|stop|done|tapos(?: na)?(?: ang)?)\s+(?:the\s+|na\s+)?trip$|^trip\s+(?:end|ended|done|off|tapos(?: na)?)$/.test(s)) return { q: "tripend" };
    if (/^trip\??$/.test(s)) return { q: "trip", name: null };
    m = s.match(/^(?:start\s+|new\s+|bagong\s+)?trip\s+(?:to\s+|sa\s+)?(.{1,40})$/);
    if (m && !m[1].endsWith("?")) return { q: "trip", name: m[1].replace(/\b\w/g, c => c.toUpperCase()) };
    const isQ = s.endsWith("?") || /^(magkano|how much|ilan|gaano|sino|who|budget|balance|bal|upcoming|bayarin|due|utang|owed|total|spent|gastos|nagastos|kinita|income)\b/.test(s);
    if (!isQ) return null;
    const words = s.replace(/\?/g, "").split(" ").filter(Boolean);
    const other = words.filter(w => !QWORDS.has(w));
    const catW = other.map(w => catByWord(w, cats)).find(Boolean), accW = other.map(w => findAcc(w, accs)).find(Boolean);
    if (/\b(sino|who|owes?|owed|utang)\b/.test(s)) { const n = s.match(/\b(?:ni|si|kay)\s+([a-zñ][\w'ñ-]*)/) || (other.length === 1 && !accW ? [0, other[0]] : null); return { q: "owed", who: n ? n[1] : null }; }
    if (/\bbudget\b/.test(s)) return { q: "budget", cat: catW ? catW.name : null };
    if (/\b(upcoming|bayarin|due|babayaran)\b/.test(s)) return { q: "upcoming" };
    if (/\b(balance|bal|laman)\b/.test(s) || (accW && !catW && !/\b(spent|gastos|nagastos|ginastos)\b/.test(s))) return { q: "balance", acc: accW || null };
    const inc = /\b(kinita|income|earned|kita|sahod)\b/.test(s);
    return { q: "spent", kind: inc ? "inc" : "exp", cat: catW ? catW.name : null, prev: /\b(last month|nakaraang buwan|noong isang buwan|last)\b/.test(s) };
  }
  // Receipt text (lines from the phone's text reader) to a quick-add line: the total and the store name.
  function receipt(lines) {
    lines = (lines || []).map(l => String(l).trim()).filter(Boolean);
    const amt = l => { const m = l.replace(/[₱P]\s*(?=\d)/g, "").match(/(\d{1,3}(?:,\d{3})+|\d+)\.\d{2}\b/g); return m ? +m[m.length - 1].replace(/,/g, "") : null; };
    let total = null;
    for (let i = 0; i < lines.length && total == null; i++) {
      if (!/\b(grand\s*total|total\s*(?:amount|due)?|amount\s*due|net\s*amount|kabuuan)\b/i.test(lines[i]) || /\b(sub\s*-?total|vat|items?|qty|savings|discount)\b/i.test(lines[i])) continue;
      total = amt(lines[i]); if (total == null && lines[i + 1]) total = amt(lines[i + 1]);
    }
    if (total == null) { const all = lines.map(amt).filter(v => v != null && v < 1e6); total = all.length ? Math.max(...all) : null; }
    const store = lines.slice(0, 5).find(l => /[a-z]{3}/i.test(l) && !/\d{3,}|\b(receipt|invoice|official|vat\s*reg|tin|tel|address|welcome|thank)\b/i.test(l));
    const name = store ? cleanMerchant(store.replace(/[^\w&'.\- ñÑ]/g, " ").replace(/\s+/g, " ").trim()).toLowerCase() : "";
    return total == null ? name : (Number.isInteger(total) ? total : total.toFixed(2)) + (name ? " " + name : "");
  }
  const api = { DEFAULT_CATS, parse, ask, parseList, num, aliasesOf, findAcc, cleanMerchant, iconFor, toCSV, CURS, curOf, amount, receipt };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PeraParse = api;
})(typeof window !== "undefined" ? window : globalThis);
