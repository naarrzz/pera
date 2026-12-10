// English / Filipino. The app's text is written in English; in Filipino this swaps each piece of text as it reaches the page.
// Longer sentences are written in both languages where they're used, with L("English", "Filipino").
// Anything inside translate="no" (account names, notes, categories) is never touched.
(function () {
  let lang = "en";
  try { lang = localStorage.getItem("pera-lang") || (/^(fil|tl)\b/i.test(navigator.language) ? "fil" : "en"); } catch (e) {}
  if (lang !== "fil") lang = "en";
  const FIL = {
    "Activity": "Transaksyon", "Accounts": "Mga account", "Upcoming": "Mga bayarin", "Insights": "Buod", "More": "Iba pa", "Exchange rates": "Palitan", "Add": "Idagdag", "+ Add": "+ Idagdag",
    "Total net worth": "Kabuuang net worth", "Cash, wallets & savings": "Cash, wallet at ipon", "Due next 30 days": "Bayarin sa 30 araw", "See all ›": "Lahat ›", "View all ›": "Lahat ›", "From Gmail": "Galing sa Gmail",
    "Recurring": "Paulit-ulit", "Change (sukli)": "Sukli", "Errand (pabili)": "Pabili", "Coming up": "Paparating", "Recent": "Kamakailan", "Today": "Ngayon", "Transfer": "Lipat", "Expense": "Gastos", "Income": "Kita", "Search": "Maghanap", "Search  ( / )": "Maghanap  ( / )", "Clear": "I-clear",
    "Savings": "Ipon", "Loan": "Utang", "Asset": "Ari-arian", "Archived": "Naka-archive", "✓ Net worth": "✓ Net worth", "Not in net worth": "Wala sa net worth", "Count in net worth (W)": "Isama sa net worth (W)",
    "tap a tile's pill": "i-tap ang pill ng tile", "or press": "o pindutin ang", "to include or leave out": "para isama o hindi", "+ Bill": "+ Bayarin", "Next 30 days:": "Susunod na 30 araw:",
    "Monthly": "Buwanan", "Total amount": "Kabuuan", "Total paid": "Nabayaran", "Remaining": "Natitira", "Repayment schedule": "Iskedyul ng bayad", "Paid": "Bayad na", "Already paid": "Bayad na", "Next payment": "Susunod na bayad",
    "Overdue": "Lampas na sa due", "overdue": "lampas na", "Entries": "Mga entry", "Edit": "I-edit", "Back": "Bumalik", "‹ Back": "‹ Bumalik", "Back (Esc)": "Bumalik (Esc)",
    "Goal amount": "Goal", "Interest rate": "Interes", "Set a goal": "Maglagay ng goal", "This year": "Ngayong taon", "Available credit": "Magagamit pa", "Credit limit": "Credit limit", "Add to Total Net Worth?": "Isama sa net worth?",
    "Yes": "Oo", "No": "Hindi", "PAYMENT DUE": "MAY BABAYARAN", "Due date:": "Due date:", "Total amount due": "Kailangang bayaran", "Pay Bill": "Magbayad", "Items to pay": "Mga item na babayaran", "Paid items": "Mga bayad na item",
    "Transactions": "Mga transaksyon", "Set real balance": "Ilagay ang totoong balance", "Hide account": "Itago ang account", "Unhide account": "Ilabas ang account", "Hide": "Itago", "Unhide": "Ilabas",
    "Spent / budget": "Nagastos / budget", "Per category": "Kada category", "No limit": "Walang limit", "/ no limits yet": "/ wala pang limit", "in ·": "pasok ·", "out ·": "labas ·", "in": "pasok", "out": "labas", "tap a month": "mag-tap ng buwan", "click a month or": "mag-click ng buwan o",
    "Money in": "Pumasok", "Money out": "Lumabas", "Total": "Natira", "No expenses this month": "Walang gastos ngayong buwan",
    "Net cash flow": "Net cash flow", "Net this month": "Net ngayong buwan", "Value": "Halaga", "Gain": "Tubo", "Starting cash": "Cash sa simula", "Ending cash": "Cash sa dulo",
    "Select": "Pumili", "Select all": "Piliin lahat", "Done": "Tapos na", "Check Gmail now": "I-check ang Gmail", "All caught up ✓": "Wala nang iche-check ✓", "account?": "anong account?", "amount?": "magkano?", "no limits yet": "wala pang limit",
    "type the amount": "i-type ang amount", "check the peso amount": "i-check ang amount sa piso", "Skip": "Laktawan", "Tap to add": "I-tap para idagdag", "swipe left to skip": "i-swipe pakaliwa para laktawan", "Select for many at once": "Pumili para sabay-sabay",
    "Real balance": "Totoong balance", "Cancel": "Huwag na", "Save": "I-save", "Close": "Isara", "Amount": "Halaga", "From": "Mula sa", "To": "Papunta sa", "New account": "Bagong account", "Edit account": "I-edit ang account",
    "Name": "Pangalan", "Type": "Uri", "Currency": "Currency", "Short names for quick add (space-separated)": "Maiikling pangalan para sa quick add (may space sa pagitan)", "Bank (for Gmail)": "Bangko (para sa Gmail)",
    "Due day (1–31)": "Araw ng bayad (1–31)", "Withholding tax": "Withholding tax", "Withholding tax (% of interest)": "Withholding tax (% ng interes)", "Rate after tax": "Interes pagkatapos ng tax", "Savings goal": "Goal sa ipon", "Interest rate (% a year)": "Interes (% kada taon)", "Installment per month": "Hulog kada buwan", "Number of months": "Ilang buwan",
    "Starting balance": "Panimulang balance", "How much you owe now": "Magkano ang utang mo ngayon", "Count in net worth": "Isama sa net worth", "Months to pay": "Ilang buwan babayaran", "First due date": "Unang due date", "Edit entry": "I-edit ang entry",
    "New bill": "Bagong bayarin", "Edit bill": "I-edit ang bayarin", "Day of month": "Araw ng buwan", "Category": "Category", "Paid from": "Binabayaran mula sa", "Monthly limit (blank = none)": "Limit kada buwan (blangko = wala)",
    "Gmail auto-log": "Auto-log mula sa Gmail", "Script link": "Link ng script", "Copy HQ snapshot": "Kopyahin ang HQ snapshot", "Setup guide": "Gabay sa setup", "Sign out": "Mag-sign out", "Leave demo": "Umalis sa demo",
    "Signed in": "Naka-sign in", "syncs to your account, works offline": "naka-sync sa account mo, gumagana offline", "Demo mode": "Demo", "saved in this browser only": "sa browser na ito lang naka-save",
    "Got it": "Sige", "Quick add": "Quick add", "Next": "Susunod", "Connect": "I-connect", "Checking…": "Chine-check…", "Undo": "Ibalik",
    "Paste a list": "Mag-paste ng listahan", "Paste a list…": "Mag-paste ng listahan…", "One entry per line, same as quick add. A line with only a date (": "Isang entry kada linya, parang quick add. Ang linyang petsa lang (",
    ") sets the day for the lines under it.": ") ang magiging araw ng mga linya sa ilalim nito.", "No account written? Use": "Walang nakasulat na account? Gamitin ang", "no amount, skipped": "walang amount, laktaw", "no account, skipped": "walang account, laktaw",
    "Email": "Email", "Password": "Password", "Confirm password": "Ulitin ang password", "Sign in": "Mag-sign in", "Create account": "Gumawa ng account", "or": "o", "Continue with Google": "Magpatuloy gamit ang Google", "Try demo (this browser only)": "Subukan ang demo (sa browser na ito lang)",
    "Editing.": "Ine-edit.", "Installment": "Hulugan", "Paid from": "Galing sa", "Goes into": "Papasok sa", "Yesterday": "Kahapon", "Date": "Petsa", "Saved entries": "Mga naka-save", "Saved entries ›": "Mga naka-save ›", "How to type it": "Paano i-type",
    "Pay a loan": "Bayad utang", "Another currency": "Ibang currency", "Another day": "Ibang araw", "Fee": "Fee", "Keys": "Keys", "Removed": "Naalis na",
    "Add expense": "Idagdag ang gastos", "Add income": "Idagdag ang kita", "Add transfer": "Idagdag ang lipat", "Add installment": "Idagdag ang hulugan", "expense": "gastos", "income": "kita", "transfer": "lipat", "loan": "utang", "installment": "hulugan", "another currency": "ibang currency", "add": "idagdag", "save": "i-save", "save + another": "i-save + isa pa", "close": "isara",
    "move": "lumipat", "edit": "i-edit", "delete": "burahin", "undo": "ibalik", "open": "buksan", "see entries": "tingnan ang entries", "set real balance": "ilagay ang totoong balance", "in/out of net worth": "isama o alisin sa net worth", "edit account": "i-edit ang account",
    "mark paid": "bayad na", "remove bill": "alisin ang bayarin", "pay next": "bayaran ang susunod", "edit loan": "i-edit ang utang", "back": "bumalik", "set limit": "maglagay ng limit", "add / link": "idagdag / i-link", "edit first": "i-edit muna", "skip": "laktawan", "add all": "idagdag lahat",
    "Opening balance": "Panimulang balance", "Balance check": "Tsek ng balance", "Balance adjustment": "Ayos ng balance", "Statement": "Statement", "Full balance": "Buong balance",
    "Nothing to undo": "Walang ibabalik", "Undone": "Naibalik na", "Linked to your entry": "Na-link sa entry mo", "Budget saved": "Na-save ang budget", "Saved": "Na-save", "Copied": "Nakopya", "Copied. Paste into finance-log.md": "Nakopya. I-paste sa finance-log.md",
    "Gmail connected ✓": "Connected na ang Gmail ✓", "Adjustments: delete and set the balance again": "Ayos ng balance: burahin at ilagay ulit ang balance", "Offline: sign in once with internet.": "Offline: mag-sign in muna nang may internet.", "never": "hindi pa"
  };
  const mos = n => n + " buwan";
  const RX = [
    [/^Everything: (.+)$/i, "Lahat-lahat: $1"], [/^(\w{3}) so far$/, "Gastos ngayong $1"], [/^(\d+) to review$/, "$1 na iche-check"], [/^(\d+)d overdue$/, "$1 araw nang lampas"], [/^in (\d+)d$/, "$1 araw pa"],
    [/^(₱\S+) in$/, "$1 pasok"], [/^(₱\S+) out$/, "$1 labas"], [/^(\d+) entries$/, "$1 entry"], [/^(\d+) accounts counted$/, "$1 account ang kasama"],
    [/^(\d+) items? to pay$/, "$1 item na babayaran"], [/^(\d+) items?$/, "$1 item"], [/^(\d+) items? \+ other balance$/, "$1 item + ibang balance"], [/^(\d+) of (\d+) paid$/, "$1 sa $2 bayad na"], [/^(\d+\/\d+) paid$/, "$1 bayad"],
    [/^(\S+) left$/, "$1 pa"], [/^(\S+) over$/, "$1 sobra"], [/^([\d.]+%) saved$/, "$1 naipon"], [/^([\d.]+%) p\.a\.$/, "$1 kada taon"], [/^due every (\d+)\w\w$/, "tuwing ika-$1"], [/^(\d+)(?:st|nd|rd|th) payment$/, "Ika-$1 bayad"],
    [/^(\d+) months?$/, (_, n) => mos(n)], [/^(\d+) mos$/, (_, n) => mos(n)], [/^(₱\S+)\/mo$/, "$1 kada buwan"], [/^next (\w{3} \d+.*)$/, "susunod $1"], [/^bought (.+)$/, "binili $1"], [/^Interest earned$/, "Kinitang interes"],
    [/^Real balance \((\w+)\)$/, "Totoong balance ($1)"], [/^Last checked never$/, "Hindi pa na-check"], [/^Last checked (.+)$/, "Huling check $1"], [/^(\d+) selected$/, "$1 ang napili"], [/^Skip (\d+)$/, "Laktawan ang $1"], [/^Skipped(.*)$/, "Nilaktawan$1"],
    [/^Same as your entry: (.+)$/, "Kapareho ng entry mo: $1"], [/^bank says bal (.+)$/, "balance sabi ng bank $1"], [/^Statement: (\S+) due(.*)$/, "Statement: $1 due$2"], [/^Pay (.+)$/, "Bayad sa $1"],
    [/^(\d+) lines? will be skipped\.$/, "$1 linya ang lalaktawan."], [/^Added (\d+) accounts$/, "Naidagdag ang $1 account"], [/^Added (\d+) entr(?:y|ies)$/, "Naidagdag ang $1 entry"], [/^Added (.+)$/, "Naidagdag ang $1"], [/^Add (\d+)$/, "Idagdag ang $1"],
    [/^Saved: (\d+) months?$/, "Na-save: $1 buwan"], [/^Saved (.+) transfer$/, "Na-save ang lipat na $1"], [/^Updated (.+) transfer$/, "Nabago ang lipat na $1"], [/^Saved (.+)$/, "Na-save ang $1"], [/^Updated (.+)$/, "Nabago ang $1"], [/^Adjusted (.+)$/, "Inayos nang $1"],
    [/^Deleted (.+)$/, "Nabura ang $1"], [/^Removed (.+)$/, "Naalis ang $1"], [/^Paid (.+)$/, "Nabayaran ang $1"], [/^Statement saved: (.+)$/, "Na-save ang statement: $1"], [/^(.+): counted in net worth$/, "$1: kasama na sa net worth"], [/^(.+): left out of net worth$/, "$1: hindi na kasama sa net worth"],
    [/^(\d+) new from Gmail$/, "$1 bago mula sa Gmail"], [/^Gmail sync failed: (.+)$/, "Hindi na-sync ang Gmail: $1"], [/^Imported (\d+) entries$/, "Na-import ang $1 entry"], [/^Import failed: (.+)$/, "Hindi na-import: $1"], [/^fee (.+)$/, "fee $1"]
  ];
  const one = s => { if (Object.prototype.hasOwnProperty.call(FIL, s)) return FIL[s]; for (const [re, to] of RX) if (re.test(s)) return s.replace(re, to); return null; };
  // whole text first, then the pieces between the dots ("₱500 in · ₱200 out · 12 entries")
  function tr(text) {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text), s = m[2]; if (!s || !/[a-z]/i.test(s)) return text;
    let out = one(s);
    if (out == null && s.includes("·")) out = s.split("·").map(p => { const q = p.trim(), r = q && one(q); return r ? p.replace(q, () => r) : p; }).join("·");
    return out == null ? text : m[1] + out + m[3];
  }
  const SKIP = '[translate="no"],kbd,code,script,style,textarea', ATTRS = ["placeholder", "title", "aria-label"];
  const text = n => { if (n.parentElement && !n.parentElement.closest(SKIP)) { const v = tr(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; } };
  function walk(n) {
    if (n.nodeType === 3) return text(n);
    if (n.nodeType !== 1) return;
    const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT); while (w.nextNode()) text(w.currentNode);
    [n, ...n.querySelectorAll("[placeholder],[title],[aria-label]")].forEach(el => ATTRS.forEach(a => { const v = el.getAttribute(a); if (v && !el.closest('[translate="no"]')) { const t = tr(v); if (t !== v) el.setAttribute(a, t); } }));
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = lang;
    if (lang === "fil") {
      walk(document.body);
      const ob = new MutationObserver(list => { list.forEach(m => m.type === "characterData" ? text(m.target) : m.addedNodes.forEach(walk)); ob.takeRecords(); });
      ob.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  }
  const api = { lang, L: (en, fil) => lang === "fil" ? fil : en, tr, set(l) { try { localStorage.setItem("pera-lang", l); } catch (e) {} location.reload(); } };
  if (typeof module !== "undefined") module.exports = api; else window.PeraLang = api;
})();
