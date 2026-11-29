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
// SMS: real formats (Nov 2026), amounts and reference numbers changed
const { parseSms, isCode, skipReason } = ctx.module.exports;
const sms = [
  ["GCash", "Your payment of P123.45 to Google has been successfully processed on 11-21-26 10:25:23 PM. Ref. No. 900000001", { dir: "out", bank: "gcash", amt: 123.45, party: "Google", bal: null }],
  ["GCash", "Your payment of P55.50 to TikTok Shop Sel has been successfully processed on 10-23-26 03:38:04 AM. Ref. No. 900000002", { dir: "out", bank: "gcash", amt: 55.5, party: "TikTok Shop Sel", bal: null }],
  ["GCash", "You received P800.00 from Pay and Go. New balance is P800.00 11-02-26 2:27PM. Ref no. 9000000000003", { dir: "in", bank: "gcash", amt: 800, party: "Pay and Go", bal: 800 }],
  ["METROBANK", "Your InstaPay transaction of PHP 12,345.67 to MARIBANK account ending in 0000 was successfully processed. If you did not initiate this, call (632) 88-700-700 now. Thank you. Ref. No. 1000000000004", { dir: "out", bank: "metrobank", amt: 12345.67, party: "MARIBANK", bal: null }],
  ["TikTok", "[TikTok] Your current bill of PHP4,321.00 is due on Nov 16, 2026. Please ensure it is paid on time and ignore this message if repayment has been made. https://www.tiktok.com/t/x/", { dir: "stmt", bank: "tiktok", amt: 4321, due: new Date(2026, 10, 16, 12).getTime() }],
  ["TikTok", "[TikTok] You have a bill of PHP4,321.00. Please ensure it is paid by Nov 16, 2026. This message can be ignored if repayment has been made.", { dir: "stmt", bank: "tiktok", amt: 4321, due: new Date(2026, 10, 16, 12).getTime() }],
];
for (const [f, t, want] of sms) { const got = parseSms(f, t); const ok = JSON.stringify(got) === JSON.stringify(want) && !skipReason(t); if (!ok) fail++;
  console.log(ok ? "ok  " : "FAIL", "SMS", t.slice(0, 44), ok ? "" : "\n   got  " + JSON.stringify(got) + " skip=" + skipReason(t) + "\n   want " + JSON.stringify(want)); }
const skips = [
  ["You don't have enough balance to complete your payment of P500.00 to Apple services. Use GCredit or Cash-In to increase your balance and try again.", "failed"],
  ["Earn up to P200 REWARDS with GCash Missions. Cash In, Buy Load, or Pay Bills to claim your rewards today. T&Cs apply. DTI Fair Trade Permit No. FTEB-000000", "promo"],
  ["NEVER SHARE YOUR OTP especially on social media. Your OTP to link your device is 000000. If this was not you, please ignore.", "code"],
  ["You are sending PHP 1,000.00 to a third-party Metrobank account ending in 0000. To proceed, use this SMS OTP: MP-000000 DO NOT SHARE THIS WITH ANYONE.", "code"],
  ["[TikTok] 000000 is your verification code, valid for 5 minutes. To keep your account safe, never forward this code.", "code"],
  ["[TikTok] 0000 ang code mo. Huwag itong ibahagi sa sinuman.", "code"],
  ["Your Send Money transaction is successful. Check your email for details. If you did not initiate this, call (632) 88-700-700 now.", "no amount"],
  ["You have successfully reset your MPIN. If you did not perform this action, visit the Help Center to report immediately.", "no amount"],
  ["Congrats, pwede ka nang mag-GGives! You can buy now & pay in easy installments with Zero downpayment.", "promo"],
];
for (const [t, want] of skips) { const got = skipReason(t); const ok = got === want; if (!ok) fail++; console.log(ok ? "ok  " : "FAIL", "skip", want, ok ? "" : "got " + got + " · " + t.slice(0, 50)); }
process.exit(fail ? 1 : 0);
