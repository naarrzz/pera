// node gmail/apitest.mjs — checks "Connect Gmail" (gmailapi.js) turns Gmail API messages into Review items
import fs from "fs"; import vm from "vm";
const ctx = { window: {}, atob, TextDecoder, Uint8Array }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["../gmail.gen.js", "../gmailapi.js"]) vm.runInContext(fs.readFileSync(new URL(f, import.meta.url), "utf8"), ctx);
const G = ctx.PeraGmail;
const enc = s => Buffer.from(s, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const msg = (id, from, subj, html, plain) => ({ id, internalDate: "1796782800000", payload: { mimeType: "multipart/alternative",
  headers: [{ name: "From", value: from }, { name: "Subject", value: subj }],
  parts: [{ mimeType: "text/plain", body: { data: enc(plain || "plain") } }, { mimeType: "multipart/related", parts: [{ mimeType: "text/html", body: { data: enc(html) } }] }] } });
let fail = 0;
const check = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { fail++; console.log("FAIL", name, g, "want", w); } else console.log("ok  ", name); };
const pick = it => it && { id: it.id, dir: it.dir, bank: it.bank, amt: it.amt, party: it.party };
check("maribank in", pick(G.itemFrom(msg("a1", "MariBank PH Alerts <alerts@maribank.com.ph>", "MariBank Transfer Notification",
  "<p>Dear NAME,</p><p>You have received a funds transfer to your account.</p><p>Transfer from: CIMB Bank - 1111<br>Transfer to: NAME - 2222<br>Transfer amount: PHP 6,790.00<br>Reference No: 1</p>"))),
  { id: "a1", dir: "in", bank: "maribank", amt: 6790, party: "CIMB Bank" });
check("cimb out", pick(G.itemFrom(msg("b2", "CIMB Bank Philippines <no-reply.ph@cimb.com>", "Your CIMB transfer to another bank was successfully processed",
  "<p>Amount: PHP 6,790.00</p><p>Fee: PHP 0.00</p><p>Transferred from: CIMB GSave Plus Account ****1111</p><p>Transferred to: Seabank Philippines, Inc. (A Rural Bank) ****2222 via Instapay</p>"))),
  { id: "b2", dir: "out", bank: "cimb", amt: 6790, party: "Seabank Philippines, Inc. (A Rural Bank)" });
check("utf-8 body", G.b64(enc("₱ ñ")), "₱ ñ");
check("not a bank", G.itemFrom(msg("c3", "Go Rewards <hi@gorewards.ph>", "earn points", "<p>PHP 100</p>")), null);
check("query", G.query(1796782800000), "from:(alerts@maribank.com.ph OR onlinebanking@bpi.com.ph OR bpiinstapay@bpi.com.ph OR edpo-local-payments@bpi.com.ph OR no-reply.ph@cimb.com OR ebanking@metrobank.com.ph OR noreply@mayabank.ph) after:1796782800");
process.exit(fail ? 1 : 0);
