# Pera

A keyboard-first money tracker: many accounts, loans and installments, budgets, upcoming payments. Works offline and syncs when back online (Firebase, same login as [Time Log](https://github.com/naarrzz/time-log)). Made for the Mac keyboard, works on iPhone from the Home Screen.

**Live:** https://pera.narzangelo.com

This repo holds code only. No balances, accounts or transactions are stored here.

## Add (press N or ⌘K)
Tap the form, type one line in the field at the bottom, or mix both: `150 coffee`, then tap an account. Typing lights up the matching account and category; a tap wins over the guess. Tabs: Expense, Income, Transfer, Installment. Every account shows its logo and balance. **☆** saves an entry you often add; **Saved entries** fills it back in.

- `150 coffee gcash`: expense
- `+2000 coaching gcash`: income
- `mari > gcash 500`: transfer
- `pay maya 2000 from mari`: loan payment
- add `kahapon`, `nov 20`, `#dates`, `fee 10`; `2.5k` works too
- **Paste a list…** (in Add): paste many lines from Notes at once. A line with only a date (`nov 28`) sets the day for the lines under it; lines without an account use the one you pick. **‹ Back** returns to Add and keeps what you typed.

Keys: `1`–`7` pages, `J`/`K` move, `E` edit, `⌫` delete, `⌘Z` undo, `/` search, `R` review Gmail, `F` exchange rates, `P` mark paid, `B` set a real balance, `?` all shortcuts.

## Gmail auto-log
`gmail/` is a Google Apps Script that reads bank alert emails (MariBank, BPI, CIMB, Metrobank, Maya statements) read-only and hands them to Pera's Review list. Transfers between your own accounts get paired; ones you already logged get linked, not doubled. New users: the setup wizard (shown on a new account, or Settings → Setup guide) walks them through copying the shared template script, deploying it as a web app and pasting the link. Pera makes a random key and sends it once (`?claim=`); the script keeps the first one it gets, so nobody else can connect to it later. `gmail/push-template.sh` updates the template from `Code.gs`. (Older setup: `gmail/Key.gs` with `const PERA_KEY = "...";`, not committed, still works.)

## Sign in
Email and password (with Create account), or Continue with Google. Google blocks sign-in inside app web views, so the iOS app runs it in the system sign-in sheet and hands the page the ID token.

## Texts (SMS) auto-log
iPhone apps can't read other apps' texts or notifications, so an iOS Shortcuts automation sends them instead: *Message contains "Ref"* and *"bill of"* → **Get Contents of URL** (POST JSON `key`, `from`, `text`) to the same script. One-time codes are refused and never stored. Texts Pera can't read still show up in Review so you can type the amount. Send `"test": true` to see how a text parses without saving it.

## Files
- `index.html`: the app (vanilla JS, no build step) · `parse.js`: quick-add parser · `sw.js`: offline cache
- `test.mjs`, `gmail/test.mjs`: `node test.mjs && node gmail/test.mjs`

Data lives in Firestore under `users/{uid}/pera_*`, protected by the same rules as Time Log (each account reads and writes only its own data).
