# Pera

A keyboard-first money tracker: many accounts, loans and installments, budgets, upcoming payments. Works offline and syncs when back online (Firebase, same login as [Time Log](https://github.com/naarrzz/time-log)). Made for the Mac keyboard, works on iPhone from the Home Screen.

**Live:** https://pera.narzangelo.com · **Android:** [download Pera.apk](https://github.com/naarrzz/pera/releases/latest/download/Pera.apk)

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

## Add from the home or lock screen
Every one of these opens Add, blank or filled in. Nothing is saved until you tap the Add button, and no widget shows a balance or an amount.

- **Android** (app 0.2.0 or newer): a home screen widget with + and your first 4 saved entries, an **Add** tile for Quick Settings (asks to unlock first), and shortcuts when you long-press the icon.
- **iPhone app** (not in this repo): home and lock screen widgets, a Control Center button, and a **Log sa Pera** action for Shortcuts.

Both apps call `window.peraAction("add" | "saved" | "acc", …)` in `index.html`, and the page sends back the names of the saved entries for the widgets.

## Gmail auto-log
Two ways in. **Forwarding (default):** `mail-worker/` is a Cloudflare Worker at mail.narzangelo.com. Pera asks it for an address (`<id>@in.narzangelo.com`) and a key; the user makes one Gmail filter that forwards bank alerts there. Email Routing hands each email to the Worker, which parses it in memory with the same parser as `gmail/Code.gs` and keeps only the parsed item in D1 (no email body, no OTPs), until Pera pulls and deletes it (max 14 days). Gmail's forwarding confirmation code is shown in the setup steps. Same API as the script, and the iPhone texts Shortcut can post to it too. Deploy: `cd mail-worker && npm install && npm run deploy`. What's kept is in `privacy.html`.

**Own script (advanced):** `gmail/` is a Google Apps Script that reads bank alert emails (MariBank, BPI, CIMB, Metrobank, Maya statements) read-only and hands them to Pera's Review list. Transfers between your own accounts get paired; ones you already logged get linked, not doubled. New users: the setup wizard (shown on a new account, or Settings → Setup guide) walks them through copying the shared template script, deploying it as a web app and pasting the link. Pera makes a random key and sends it once (`?claim=`); the script keeps the first one it gets, so nobody else can connect to it later. `gmail/push-template.sh` updates the template from `Code.gs`. (Older setup: `gmail/Key.gs` with `const PERA_KEY = "...";`, not committed, still works.)

## Sign in
Email and password (with Create account), or Continue with Google. Google blocks sign-in inside app web views, so the iOS app runs it in the system sign-in sheet and hands the page the ID token.

The Android app (0.2.0 or newer) does the same with Android's own account picker (`GoogleSignIn.kt`). It needs an Android OAuth client in the Firebase project's Google Cloud, with package `com.narzalcaide.pera` and the signing key's SHA-1. In 0.1.0 it's email and password only.

## Android app
1. Open [Pera.apk](https://github.com/naarrzz/pera/releases/latest/download/Pera.apk) on the phone (Android 8 or newer).
2. Android asks to allow installs from your browser. Allow it, then tap **Install**. It isn't on the Play Store, so Play Protect may warn about an unknown developer.
3. Sign in, or tap **Try demo**.

It opens the live site, so web updates show up by themselves. The Kotlin code in `android/` adds what a page can't do inside an app: the Back button, saving backups with Android's file picker, status bars that match the theme, the widget, tile and shortcuts, and an offer to update when there is a new release. Tested on an Android 16 emulator.

Build with JDK 17 and the Android SDK (path in `android/local.properties`): `cd android && ./gradlew assembleRelease`. Releases are tagged like `app-v0.1.0` and carry the file as `Pera.apk`, always signed with the same key.

## Texts (SMS) auto-log
iPhone apps can't read other apps' texts or notifications, so an iOS Shortcuts automation sends them instead: *Message contains "Ref"* and *"bill of"* → **Get Contents of URL** (POST JSON `key`, `from`, `text`) to the same script. One-time codes are refused and never stored. Texts Pera can't read still show up in Review so you can type the amount. Send `"test": true` to see how a text parses without saving it.

## Files
- `index.html`: the app (vanilla JS, no build step) · `parse.js`: quick-add parser · `sw.js`: offline cache
- `android/`: the Android app
- `test.mjs`, `gmail/test.mjs`, `mail-worker/test.mjs`: `node test.mjs && node gmail/test.mjs && (cd mail-worker && npm test)`

Data lives in Firestore under `users/{uid}/pera_*`, protected by the same rules as Time Log (each account reads and writes only its own data).
