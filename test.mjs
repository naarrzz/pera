// node test.mjs — checks the quick-add parser on real-style entries
import { createRequire } from "module";
const P = createRequire(import.meta.url)("./parse.js");
const accs = [
  { id: "gc", name: "GCash", type: "wallet", alias: ["gcash", "gc"] }, { id: "mb", name: "MariBank", type: "savings", alias: ["mari"] },
  { id: "cash", name: "Cash on Hand", type: "cash", alias: ["cash"] }, { id: "bpi", name: "BPI", type: "savings" },
  { id: "bpii", name: "BPI Investments", type: "invest", alias: ["uitf"] }, { id: "maya", name: "Maya EasyCredit", type: "loan", alias: ["maya"] },
  { id: "tpl", name: "TikTok PayLater", type: "loan", alias: ["tpl", "paylater"] }, { id: "tta", name: "TikTok Affiliate", type: "wallet", alias: ["affiliate"] },
  { id: "mac", name: "MacBook Air M5 loan", type: "loan", alias: ["macbook"] }, { id: "spay", name: "ShopeePay", type: "wallet", alias: ["spay"] }];
const now = new Date(2026, 10, 29, 20, 0).getTime();
const ctx = { accs, lastAcc: "cash", now, history: [{ kind: "exp", note: "sushiko", cat: "Dates" }] };
let fail = 0;
const t = (s, want) => { const r = P.parse(s, ctx); const bad = Object.keys(want).filter(k => JSON.stringify(r[k]) !== JSON.stringify(want[k]));
  if (bad.length) { fail++; console.log("FAIL", s, bad.map(k => `${k}: got ${JSON.stringify(r[k])} want ${JSON.stringify(want[k])}`).join("; ")); } else console.log("ok  ", s); };
t("150 coffee gcash", { kind: "exp", amt: 150, cat: "Food & coffee", acc: "gc", note: "coffee" });
t("+2000 coaching gcash", { kind: "inc", amt: 2000, cat: "Clients & business", acc: "gc" });
t("15000 salary mari", { kind: "inc", cat: "Salary", acc: "mb" });
t("mari > gcash 500", { kind: "xfer", acc: "mb", to: "gc", amt: 500 });
t("bpi>mari 1,250.00", { kind: "xfer", acc: "bpi", to: "mb", amt: 1250 });
t("pay maya 2000 from mari", { kind: "xfer", acc: "mb", to: "maya", amt: 2000 });
t("pay macbook 5000", { kind: "xfer", acc: "cash", to: "mac", amt: 5000 });
t("14 jeep pa uwi", { kind: "exp", cat: "Transport", acc: "cash", note: "jeep pa uwi" });
t("89 grab kahapon", { cat: "Transport", t: new Date(2026, 10, 28).getTime() });
t("500 #dates cash nov 20", { cat: "Dates", acc: "cash", t: new Date(2026, 10, 20).getTime(), note: "" });
t("2.5k vape gcash fee 10", { amt: 2500, fee: 10, cat: "Vape" });
t("700 sushiko gcash", { cat: "Dates" });
t("+0.42 interest mari", { kind: "inc", amt: 0.42, cat: "Interest & cashback" });
t("320 shopee order tpl", { kind: "exp", acc: "tpl", cat: "Shopping" });
t("dec 30 120 kape", { amt: 120, t: new Date(2025, 11, 30).getTime() });
t("₱99 load gc", { amt: 99, cat: "Bills & subs", acc: "gc" });
t("+4500 clinic client gcash", { kind: "inc", cat: "Clients & business" });
t("3300 shoes tpl 3mos", { kind: "exp", amt: 3300, acc: "tpl", mos: 3, note: "shoes", cat: "Shopping" });
t("1200 headset tpl 12 months", { amt: 1200, acc: "tpl", mos: 12, note: "headset" });
t("500 6 buwan tpl", { amt: 500, mos: 6 });
t("250 lunch gcash", { mos: undefined });
// sukli: returned (out, lowers income), kept (+, real income); "sukli" alone is never Reimburse income
t("120 sukli carl mari", { kind: "exp", amt: 120, cat: "Change returned", acc: "mb", note: "sukli carl" });
t("sukli migs 80 mari", { kind: "exp", cat: "Change returned" });
t("+35 sukli gcash", { kind: "inc", amt: 35, cat: "Change kept", acc: "gc" });
t("+20 keep the change cash", { kind: "inc", cat: "Change kept" });
t("+900 bayad carl mari", { kind: "inc", cat: "Reimburse" });
// pabili: money for someone else's errand isn't income, what it buys isn't spending
t("+1000 pabili mama gcash", { kind: "inc", amt: 1000, for: "Mama", cat: "Errand money", acc: "gc", note: "" });
t("850 groceries pabili mama gcash", { kind: "exp", amt: 850, for: "Mama", acc: "gc", note: "groceries" });
t("150 sukli pabili mama gcash", { kind: "exp", for: "Mama", cat: "Other" });
t("120 errand carl kape", { for: "Carl", cat: "Food & coffee", note: "kape" });
t("150 coffee gcash", { for: undefined });
// recurring
t("199 spotify gcash monthly", { kind: "exp", amt: 199, every: "month", cat: "Bills & subs", note: "spotify", acc: "gc" });
t("+15000 sahod mari kada buwan", { kind: "inc", every: "month", cat: "Salary", note: "sahod" });
t("mari > gcash 500 every 2 weeks", { kind: "xfer", every: "2weeks", acc: "mb", to: "gc" });
t("50 jeep araw-araw cash", { every: "day", cat: "Transport" });
t("3 buwan 500 tpl", { every: undefined });
// split bill: equal (me included), custom amounts, lending (all theirs)
t("1860 samgyup gcash split bea carl migs", { kind: "exp", amt: 1860, acc: "gc", note: "samgyup", cat: "Food & coffee", mine: 465, split: [{ who: "Bea", amt: 465 }, { who: "Carl", amt: 465 }, { who: "Migs", amt: 465 }] });
t("1000 pizza cash hati bea 300 carl", { mine: 350, split: [{ who: "Bea", amt: 300 }, { who: "Carl", amt: 350 }] });
t("900 dinner gcash split bea carl me 500", { mine: 500, split: [{ who: "Bea", amt: 200 }, { who: "Carl", amt: 200 }] });
t("500 utang bea gcash", { kind: "exp", note: "", cat: "Gifts & lent", mine: 0, split: [{ who: "Bea", amt: 500 }] });
t("100 split a b c cash", { mine: 25, split: [{ who: "A", amt: 25 }, { who: "B", amt: 25 }, { who: "C", amt: 25 }] });
t("10 split bea carl", { mine: 3.34, split: [{ who: "Bea", amt: 3.33 }, { who: "Carl", amt: 3.33 }] });
t("500 utang gcash", { note: "utang", cat: "Gifts & lent", split: undefined });
console.log(P.cleanMerchant("7-Eleven-ST6299"), "|", P.cleanMerchant("GRAB MOVEIT"), "|", P.cleanMerchant("DITO TELECOMMUNITY COR"), "|", P.cleanMerchant("LANDMARK ALABANG SUPER"));
// pasted list from Notes: date header applies to the lines under it, no account = lastAcc
{
  const L = P.parseList("nov 28\n195 baon\n15 tric pa vape shop\n350 vape juice\n- 37 coffee 7-eleven maribank\n\n- [ ] 15 jeep pa lumina\nwalang amount", { ...ctx, accs: [...accs, { id: "mari2", name: "MariBank", type: "savings", alias: ["maribank"] }] });
  const day = new Date(2026, 10, 28).getTime();
  const want = [["inc", 195, "Baon", "cash"], ["exp", 15, "Transport", "cash"], ["exp", 350, "Vape", "cash"], ["exp", 37, "Food & coffee", null], ["exp", 15, "Transport", "cash"], ["exp", null, "Other", "cash"]];
  const ok = L.length === 6 && L.every((x, i) => x.r.kind === want[i][0] && x.r.amt === want[i][1] && x.r.cat === want[i][2] && (want[i][3] == null || x.r.acc === want[i][3]) && x.r.t === day);
  if (!ok) { fail++; console.log("FAIL parseList", JSON.stringify(L.map(x => [x.r.kind, x.r.amt, x.r.cat, x.r.acc, x.r.t === day]))); } else console.log("ok   parseList");
}
// other currencies: saved in pesos, next to what was typed
{
  const c2 = { ...ctx, accs: [...accs, { id: "wise", name: "Wise", type: "savings", cur: "USD" }], rate: c => ({ USD: 60, EUR: 70, JPY: 0.4 })[c] };
  const t2 = (s, want) => { const r = P.parse(s, c2); const bad = Object.keys(want).filter(k => JSON.stringify(r[k]) !== JSON.stringify(want[k]));
    if (bad.length) { fail++; console.log("FAIL", s, bad.map(k => `${k}: got ${JSON.stringify(r[k])} want ${JSON.stringify(want[k])}`).join("; ")); } else console.log("ok  ", s); };
  t2("12 usd spotify gcash", { amt: 720, cur: "USD", fa: 12, cv: { USD: 12 }, acc: "gc", note: "spotify" });
  t2("$12 spotify gcash", { amt: 720, cur: "USD" }); t2("usd 12.50 domain gcash", { amt: 750, fa: 12.5, note: "domain" }); t2("12usd domain", { amt: 720 });
  t2("1,500 yen ramen cash", { amt: 600, cur: "JPY", fa: 1500, note: "ramen" }); t2("€5 coffee @71", { amt: 355, cur: "EUR", note: "coffee" });
  t2("12 coffee wise", { amt: 720, cur: "USD", fa: 12, acc: "wise" });              // a dollar account: a plain number is in dollars
  t2("₱600 coffee wise", { amt: 600, cur: undefined, cv: { USD: 10 }, acc: "wise" });
  t2("wise > gcash 100 fee 1", { kind: "xfer", amt: 6000, fee: 60, cv: { USD: 100 }, acc: "wise", to: "gc" });
  t2("gcash > wise 6000", { kind: "xfer", amt: 6000, cv: { USD: 100 }, cur: undefined }); t2("gcash > wise 5900 @59", { amt: 5900, cv: { USD: 100 } });
  t2("500 php coffee gcash", { amt: 500, cur: undefined, cv: undefined, note: "coffee" }); t2("5 sgd kopi gcash", { amt: null, noRate: "SGD" });
  t2("500 usd", { acc: "cash", fa: 500 }); t2("200 constructor", { amt: 200, cur: undefined });
}
// the Add form: what was tapped wins over the guesses, and r.said tells what was really typed
{
  const c3 = { ...ctx, accs: [...accs, { id: "wise", name: "Wise", type: "savings", cur: "USD" }], rate: c => ({ USD: 60 })[c] };
  const t3 = (s, pick, want) => { const r = P.parse(s, { ...c3, pick }); const bad = Object.keys(want).filter(k => JSON.stringify(r[k]) !== JSON.stringify(want[k]));
    if (bad.length) { fail++; console.log("FAIL", s, bad.map(k => `${k}: got ${JSON.stringify(r[k])} want ${JSON.stringify(want[k])}`).join("; ")); } else console.log("ok  ", s, JSON.stringify(pick)); };
  t3("150 coffee", { acc: "gc" }, { kind: "exp", amt: 150, acc: "gc", cat: "Food & coffee" });
  t3("150 coffee gcash", { acc: "mb" }, { acc: "mb", note: "coffee" });
  t3("150 coffee", { cat: "Dates" }, { cat: "Dates" }); t3("500 coffee", { kind: "inc" }, { kind: "inc", cat: "Other income" });
  t3("500 coffee", { kind: "inc", cat: "Dates" }, { cat: "Other income" }); t3("500 #salary", { kind: "exp" }, { kind: "exp", cat: "Other" });
  t3("500", { kind: "xfer" }, { kind: "xfer", acc: "cash", to: null }); t3("500 fee 10", { kind: "xfer", acc: "mb", to: "gc" }, { acc: "mb", to: "gc", fee: 10 });
  t3("mari > gcash 500", { kind: "exp" }, { kind: "exp", acc: "mb", to: null, cat: "Other" });
  t3("12 coffee", { acc: "wise" }, { amt: 720, cur: "USD", fa: 12 }); t3("₱600 coffee wise @60", { acc: "gc" }, { amt: 600, note: "coffee", cv: undefined });
  t3("3300 shoes", { kind: "exp", acc: "tpl", mos: 3 }, { mos: 3, acc: "tpl" }); t3("3300 shoes 3mos", { mos: 0 }, { mos: undefined });
  t3("150 coffee", {}, { said: { kind: null, acc: null, to: null, cat: null, t: null, mos: null } });
  t3("+500 gcash #baon", {}, { said: { kind: "inc", acc: "gc", to: null, cat: "Baon", t: null, mos: null } });
}
const q = (s, want) => { const r = P.ask(s, ctx); if (JSON.stringify(r) !== JSON.stringify(want)) { fail++; console.log("FAIL", s, JSON.stringify(r), "want", JSON.stringify(want)); } else console.log("ok  ", s); };
q("150 coffee gcash", null);
q("coffee gcash", null);
q("magkano food this month", { q: "spent", kind: "exp", cat: "Food & coffee", prev: false });
q("magkano gastos ko last month?", { q: "spent", kind: "exp", cat: null, prev: true });
q("magkano kinita ko", { q: "spent", kind: "inc", cat: null, prev: false });
q("budget left", { q: "budget", cat: null });
q("budget food?", { q: "budget", cat: "Food & coffee" });
q("sino may utang", { q: "owed", who: null });
q("utang ni bea?", { q: "owed", who: "bea" });
q("magkano sa gcash", { q: "balance", acc: "gc" });
q("balance", { q: "balance", acc: null });
q("upcoming", { q: "upcoming" });
q("bea paid 465 gcash", { q: "settle", who: "Bea", amt: 465, acc: "gc" });
q("paid carl", { q: "settle", who: "Carl", amt: null, acc: null });
q("bayad na si migs 465", { q: "settle", who: "Migs", amt: 465, acc: null });
q("trip baguio", { q: "trip", name: "Baguio" });
q("start trip to la union", { q: "trip", name: "La Union" });
q("trip", { q: "trip", name: null });
q("end trip", { q: "tripend" });
q("tapos na trip", { q: "tripend" });
q("200 food trip", null);
q("pabili mama done", { q: "keep", who: "Mama" });
q("keep the change mama", { q: "keep", who: "Mama" });
q("sukli sa'kin carl", { q: "keep", who: "Carl" });
q("sukli carl 120", null);
const rc = (lines, want) => { const r = P.receipt(lines); if (r !== want) { fail++; console.log("FAIL receipt", JSON.stringify(r), "want", want); } else console.log("ok   receipt", want); };
rc(["JOLLIBEE", "SM North EDSA", "VAT REG TIN 000-123-456", "1 Chickenjoy 99.00", "1 Spaghetti 65.00", "SUBTOTAL 164.00", "VAT 17.57", "TOTAL 164.00", "CASH 200.00", "CHANGE 36.00"], "164 jollibee");
rc(["Official Receipt", "Mercury Drug", "Biogesic P 1,250.50", "Amount Due", "P 1,250.50"], "1250.50 mercury drug");
rc(["7-ELEVEN", "coffee 45.00", "bread 30.00"], "45 7-eleven");
// TrustLoan-style cash loan: fee = plan total − what you get, only while nothing is owed; a typed fee wins
{ const tl = { id: "tl", name: "TikTok TrustLoan", type: "loan", alias: ["tl"], inst: { amt: 3920, n: 2 } };
  const c2 = { ...ctx, accs: [...accs, tl], bal: { tl: 0 } };
  const t3 = (s, c, want) => { const r = P.parse(s, c); const bad = Object.keys(want).filter(k => JSON.stringify(r[k]) !== JSON.stringify(want[k]));
    if (bad.length) { fail++; console.log("FAIL", s, bad.map(k => `${k}: got ${JSON.stringify(r[k])} want ${JSON.stringify(want[k])}`).join("; ")); } else console.log("ok  ", s); };
  t3("tl > gcash 6790", c2, { kind: "xfer", amt: 6790, fee: 1050, autoFee: true, acc: "tl", to: "gc" });
  t3("tl > gcash 6790 fee 1000", c2, { fee: 1000, autoFee: undefined });
  t3("tl > gcash 6790", { ...c2, bal: { tl: -7840 } }, { fee: 0 });
  t3("gcash > mari 500", c2, { fee: 0 }); }
// ---------- import from other trackers ----------
const I = createRequire(import.meta.url)("./import.js");
const eq = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { fail++; console.log("FAIL", name, JSON.stringify(got), "want", JSON.stringify(want)); } else console.log("ok  ", name); };
eq("csv quotes", I.readTable('Date,Note,Amount\n2026-06-03,"coffee, donut",-160\n2026-06-04,"say ""hi""",500'), [["Date", "Note", "Amount"], ["2026-06-03", "coffee, donut", "-160"], ["2026-06-04", 'say "hi"', "500"]]);
eq("tsv paste", I.readTable("Petsa\tItem\tGastos\n6/3/2026\tjeep\t15"), [["Petsa", "Item", "Gastos"], ["6/3/2026", "jeep", "15"]]);
eq("amounts", ["₱1,234.50", "-500", "(75)", "PHP 99", "1.234,50", "abc", ""].map(I.amt), [1234.5, -500, -75, 99, 1234.5, null, null]);
const D8 = (y, m, d, h = 12, mi = 0) => new Date(y, m - 1, d, h, mi).getTime();
eq("dates", ["2026-06-03", "6/3/2026", "Jun 3, 2026", "3 June 2026", "2026-06-03 14:05", "46176", "Feb 2026", "2026-02"].map(x => I.date(x)), [D8(2026, 6, 3), D8(2026, 6, 3), D8(2026, 6, 3), D8(2026, 6, 3), D8(2026, 6, 3, 14, 5), D8(2026, 6, 3), D8(2026, 2, 28), D8(2026, 2, 28)]);
eq("day first", [I.dateOrder(["25/6/2026", "3/6/2026"]), I.date("3/6/2026", "dmy")], ["dmy", D8(2026, 6, 3)]);
{ const rows = I.readTable("Date,Type,Category,Account,Note,Amount\n2026-06-03,Expense,🍔 Food & Drinks,GCash,coffee,160\n2026-06-04,Income,💼 Salary,BPI,,15000\n2026-06-05,Transfer,,BPI,,500");
  const g = I.guess(rows); eq("guess lemoneyd-like", g, { map: { date: 0, type: 1, category: 2, account: 3, note: 4, amount: 5 }, hasHead: true });
  const e = I.entries(rows, g); eq("entries", e.map(x => [x.kind, x.amt, x.cat, x.acc, x.err || null]), [["exp", 160, "🍔 Food & Drinks", "GCash", null], ["inc", 15000, "💼 Salary", "BPI", null], ["xfer", 500, "", "BPI", "to"]]); }
{ const rows = I.readTable("Petsa\tItem\tGastos\tKita\n6/3/2026\tjeep\t15\t\n6/4/2026\tsahod\t\t8000\nTOTAL\t\t15\t8000");
  const g = I.guess(rows); eq("guess sheet", g.map, { date: 0, note: 1, out: 2, in: 3 });
  eq("in/out columns", I.entries(rows, g).map(x => [x.kind, x.amt, x.err || null]), [["exp", 15, null], ["inc", 8000, null], ["exp", 15, "date"]]); }
{ const rows = I.readTable("Date,Item,Amount\n2026-06-03,lunch,150\n2026-06-04,refund,-20");
  const g = I.guess(rows); eq("signed", I.signed(rows, g.map, g.hasHead), true);
  eq("signed kinds", I.entries(rows, { ...g, signed: true }).map(x => x.kind), ["inc", "exp"]);
  eq("unsigned = spending", I.entries(I.readTable("Date,Item,Amount\n2026-06-03,lunch,150"), g).map(x => x.kind), ["exp"]); }
eq("categories", [I.catFor("🍔 Food & Drinks", "exp"), I.catFor("💡 Utilities", "exp"), I.catFor("Groceries", "exp"), I.catFor("💼 Salary", "inc"), I.catFor("Allowance", "inc"), I.catFor("Pets", "exp"), I.catFor("Transport", "exp")], ["Food & coffee", "Bills & subs", "Food & coffee", "Salary", "Baon", null, "Transport"]);
eq("dup", [I.isDup({ kind: "exp", amt: 160, t: D8(2026, 6, 3) }, "gc", [{ kind: "exp", amt: 160, t: D8(2026, 6, 3, 18), acc: "gc" }]), I.isDup({ kind: "exp", amt: 160, t: D8(2026, 6, 3) }, "gc", [{ kind: "exp", amt: 160, t: D8(2026, 6, 6), acc: "gc" }])], [true, false]);
process.exit(fail ? 1 : 0);
