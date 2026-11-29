// node gmail/test.mjs — checks the email parser on sample bank emails (amounts and digits are made up)
import fs from "fs"; import vm from "vm";
const ctx = { module: { exports: {} } }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(new URL("./Code.gs", import.meta.url), "utf8"), ctx);
const { parseMessage, toText } = ctx.module.exports;
const cases = [
  ["MariBank PH Alerts <alerts@maribank.com.ph>", "Successful Debit Card Transaction", "<span>Hi NAME,<br>\r\n<br>\r\nYour MariCard Debit transaction was successful:<br>\r\n<br>\r\nTransaction Amount: PHP 35.00<br> \r\nMerchant: 7-Eleven-ST1234<br>\r\n<br>Please save</span>", { dir: "out", bank: "maribank", amt: 35, merchant: "7-Eleven-ST1234" }],
  ["alerts@maribank.com.ph", "MariBank Transfer Notification", "<span>Dear NAME, <br>\r\n<br>\r\nYou have received a funds transfer to your account. <br>\r\nTransaction time: 1 Jan 2026 10:00 <br>\r\nTransfer from: Land Bank / OF Bank - 1111<br>\r\nTransfer to: NAME - 2222 <br>\r\nTransfer amount: PHP 500.00 <br>\r\nReference No: 1</span>", { dir: "in", bank: "maribank", amt: 500, party: "Land Bank / OF Bank" }],
  ["alerts@maribank.com.ph", "Successful MariBank Transfer", "<span>Hi NAME,<br>\r\n<br>\r\nYour transfer of PHP430.00 is successful.<br>\r\nTransfer from: NAME - 2222<br>\r\nTransfer to: MariBank - 3333<br>\r\nTransfer amount: PHP430.00<br></span>", { dir: "out", bank: "maribank", amt: 430, party: "MariBank" }],
  ["BPI Online <onlinebanking@bpi.com.ph>", "Interbank Funds Transfer Confirmation", '<table><tr><td>Transfer To</td><td>12XXXXX2222</td></tr><tr><td style="x">Bank Name</td><td><font>MARIBANK PHILIPPINES INC. (A RURAL BANK)</font></td></tr><tr><td>Transfer Amount</td><td>PHP 1,250.00</td></tr><tr><td>Service Fee</td><td>PHP 0.00</td></tr><tr><td>Total Amount</td><td>PHP 1,250.00</td></tr></table>', { dir: "out", bank: "bpi", amt: 1250, fee: 0, party: "MARIBANK PHILIPPINES INC. (A RURAL BANK)" }],
  ["bpiinstapay@bpi.com.ph", "Incoming Interbank Funds Transfer Confirmation", '<p>You have an incoming interbank funds transfer</p><table><tr><td colspan="3">Bank Name</td><td colspan="3"><span>CHINA BANKING CORPORATION</span></td></tr><tr><td>Transfer Amount</td><td><span>PHP 1,250.00</span></td></tr></table>', { dir: "in", bank: "bpi", amt: 1250, party: "CHINA BANKING CORPORATION" }],
  ["no-reply.ph@cimb.com", "Your  CIMB transfer to another bank was successfully processed", "<p>Transaction date: November 23, 2026 02:52:03 AM PST</p><p> Amount: PHP 800.00</p><p> Fee: PHP 0.00</p><p> Total Amount: PHP 800.00</p><p> Transferred from: CIMB GSave Plus Account ****1111</p><p> Transferred to: Seabank Philippines, Inc. (A Rural Bank) ****2222 via Instapay </p>", { dir: "out", bank: "cimb", amt: 800, fee: 0, party: "Seabank Philippines, Inc. (A Rural Bank)" }],
  ["ebanking@metrobank.com.ph", "Your Send Money transaction is successful", "<blockquote>\r\n<p>Reference Number: 1</p>\r\n<p>Source Account: Payroll</p>\r\n<p>Recipient Account: METROBANK</p>\r\n<p>Amount: PHP 5,000.00</p>\r\n</blockquote>", { dir: "out", bank: "metrobank", amt: 5000, party: "METROBANK" }],
  ["ebanking@metrobank.com.ph", "Your Send Money transaction is being processed", "<p>Amount: PHP 5,000.00</p>", null],
  ["noreply@mayabank.ph", "Your Maya Easy Credit Billing Statement is Now Available", "<p>Your Maya Easy Credit Billing Statement for 2026-01-01 to 2026-01-31 is\r\n    now available. The total amount due is 4,321.00.</p>", { dir: "stmt", bank: "maya", amt: 4321 }],
  ["alerts@maribank.com.ph", "Successful Debit Card Transaction", "| Hi Valued User, Your MariCard Debit transaction was successful: Transaction Amount: USD 10.08 Merchant: ANTHROPIC Please save this email as reference |", { dir: "out", bank: "maribank", amt: null, fx: "USD 10.08", merchant: "ANTHROPIC" }],
  ["alerts@maribank.com.ph", "Successful Debit Card Transaction", "| Hi NAME, Your MariCard Debit transaction was successful: Transaction Amount: PHP 93.00 Merchant: GRAB MOVEIT Please save this email |", { dir: "out", bank: "maribank", amt: 93, merchant: "GRAB MOVEIT" }],
];
let fail = 0;
for (const [from, subj, html, want] of cases) {
  const got = parseMessage(from, subj, toText(html));
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", subj, ok ? "" : "\n   got  " + JSON.stringify(got) + "\n   want " + JSON.stringify(want));
}
// SMS (formats are best guesses until real samples are checked)
const { parseSms, isCode } = ctx.module.exports;
const sms = [
  ["GCash", "You have received PHP 500.00 of GCash from JUAN D. w/ MSG: hi. Your new balance is PHP 1,234.56. Ref. No. 1234567890123.", { dir: "in", bank: "gcash", amt: 500, party: "JUAN D", bal: 1234.56 }],
  ["GCash", "You have paid P150.00 to SAMPLE STORE on 11-29-2026 07:05 PM. Your new balance is P1,084.56. Ref No. 99.", { dir: "out", bank: "gcash", amt: 150, party: "SAMPLE STORE", bal: 1084.56 }],
  ["GCash", "You have sent PHP 200.00 to MARIA S. 09123456789 on 11-29-2026. Ref. No. 1.", { dir: "out", bank: "gcash", amt: 200, party: "MARIA S", bal: null }],
  ["Maya", "You received ₱1,000.00 from Juan via InstaPay. Ref: 1", { dir: "in", bank: "maya", amt: 1000, party: "Juan", bal: null }],
  ["GCash", "Hello! Your GCash promo is waiting", { dir: "out", bank: "gcash", amt: null, party: null }],
];
for (const [f, t, want] of sms) { const got = parseSms(f, t); const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) fail++;
  console.log(ok ? "ok  " : "FAIL", "SMS", t.slice(0, 40), ok ? "" : "\n   got  " + JSON.stringify(got) + "\n   want " + JSON.stringify(want)); }
for (const [t, want] of [["Your OTP is 123456. Do not share.", true], ["123456 is your GCash authentication code", true], ["You have paid P150.00 to STORE", false]]) {
  const ok = isCode(t) === want; if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", "code?", t); }
process.exit(fail ? 1 : 0);
