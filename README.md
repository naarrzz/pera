# Pera

A keyboard-first money tracker: many accounts, loans and installments, budgets, upcoming payments. Works offline and syncs when back online (Firebase, same login as [Time Log](https://github.com/naarrzz/time-log)). Made for the Mac keyboard, works on iPhone from the Home Screen.

**Live:** https://naarrzz.github.io/pera

This repo holds code only. No balances, accounts or transactions are stored here.

## Quick add (press N or ⌘K)
- `150 coffee gcash`: expense
- `+2000 coaching gcash`: income
- `mari > gcash 500`: transfer
- `pay maya 2000 from mari`: loan payment
- add `kahapon`, `nov 20`, `#dates`, `fee 10`; `2.5k` works too
- **Paste a list…** (in Add): paste many lines from Notes at once. A line with only a date (`nov 28`) sets the day for the lines under it; lines without an account use the one you pick.

Keys: `1`–`7` pages, `J`/`K` move, `E` edit, `⌫` delete, `⌘Z` undo, `/` search, `R` review Gmail, `P` mark paid, `B` set a real balance, `?` all shortcuts.

## Gmail auto-log
`gmail/` is a Google Apps Script that reads bank alert emails (MariBank, BPI, CIMB, Metrobank, Maya statements) read-only and hands them to Pera's Review list. Transfers between your own accounts get paired; ones you already logged get linked, not doubled. Put the secret in `gmail/Key.gs` (`const PERA_KEY = "...";`, not committed), push with clasp, deploy as a web app, then paste the link and key in Settings.

## Texts (SMS) auto-log
iPhone apps can't read other apps' texts or notifications, so an iOS Shortcuts automation sends them instead: *Message contains "Ref"* and *"bill of"* → **Get Contents of URL** (POST JSON `key`, `from`, `text`) to the same script. One-time codes are refused and never stored. Texts Pera can't read still show up in Review so you can type the amount. Send `"test": true` to see how a text parses without saving it.

## Files
- `index.html`: the app (vanilla JS, no build step) · `parse.js`: quick-add parser · `sw.js`: offline cache
- `test.mjs`, `gmail/test.mjs`: `node test.mjs && node gmail/test.mjs`

Data lives in Firestore under `users/{uid}/pera_*`, protected by the same rules as Time Log (each account reads and writes only its own data).
