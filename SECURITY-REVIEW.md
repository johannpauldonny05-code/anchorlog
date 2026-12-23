# AnchorLog security review (demo)

Scope: this static PWA (index.html, app.js, sw.js, manifest), served from GitHub Pages. The demo stores everything in the phone's localStorage with made-up data. Nothing here is a production control; items marked **server** need the planned office server.

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| F1 | High | Passwords hashed with fast, unsalted-in-effect SHA-256 (salt = public supervisor ID, 1 iteration). Measured: 421,000 guesses/s per core; a dictionary word was found after 202 guesses in 0.5 ms. | Fixed: PBKDF2-SHA256, 310k iterations, random 16-byte salt per password. Now about 14 guesses/s per core (roughly 30,000 times slower). Old records upgrade on sign-in. |
| F2 | High | No brute-force lockout on sign-in. | Fixed (client side): 5 wrong passwords, then a wait of 30 s doubling to 1 h. **Server**: the office server must enforce lockout, since clearing storage resets this. |
| F3 | High | "Forgot password" deleted the stored password with no check, so anyone holding the phone could take over an account. | Fixed: removed. Message now says to contact the office. **Server**: reset via office workflow. |
| F4 | High | Records screen listed every supervisor's entries, including remarks, and CSV export included them all. | Fixed: records and export show only the signed-in supervisor's own entries. **Server**: role-based access (project and accounts views). |
| F5 | Medium | CSV injection: names or remarks starting with = + - @ would run as formulas in Excel. | Fixed: such cells are prefixed with an apostrophe. |
| F6 | Medium | Session was just the supervisor ID in storage, with no expiry; "keep me signed in" on by default. | Fixed: session has an expiry (12 h, or 7 days if kept). Old-format sessions force sign-in. **Server**: short-lived tokens and revocation. |
| F7 | Medium | No Content Security Policy; app logic was an inline script. | Fixed: logic moved to app.js; CSP meta (script-src 'self', object-src none, base-uri self, form-action self), referrer no-referrer. Remaining: style-src keeps 'unsafe-inline' because of inline style attributes. |
| F8 | Medium | Data in localStorage on johannpauldonny05-code.github.io is readable by any other project on that same GitHub Pages origin, and stored in plain text. | Not fixed in the static demo. **Server**: keep data on the server, encrypt any offline cache, and do not put real data on a shared origin. |
| F9 | Low | Login messages revealed which IDs exist. | Fixed: one generic message for unknown ID, missing or wrong password. |
| F10 | Low | Password minimum was 8 characters. | Fixed: 10 characters. **Server**: complexity and breached-password checks. |
| F11 | Low | No limit on hours per entry (a 48 h shift was accepted). | Fixed: shifts over 24 h are blocked. **Server**: overlap and sanity checks per employee. |
| F12 | Low | Public repo holds the master data (names, IDs, project and client numbers). Names look invented, but this needs confirming. | Open: Johann to confirm all data is made up. Never commit real staff data to this repo. |
| F13 | Low | "Clear all demo data" needs no re-authentication. | Open for demo; **server**: re-authenticate and log destructive actions. |
| F14 | Low | Service worker serves cached assets first (no integrity checks), so old code can persist until the cache name changes. | Mitigated: CACHE bumped to anchorlog-v3 and app.js added to the precache list. |
| F15 | Info | innerHTML rendering used in several places. Reviewed every user-supplied value; all pass through esc(). No XSS found. | Kept; the CSP limits any future mistake. |
| F16 | Info | No clickjacking protection. A meta tag cannot set frame-ancestors or X-Frame-Options, and GitHub Pages cannot set headers. | **Server**: set frame-ancestors 'none' at the reverse proxy or Cloudflare. |
| F17 | Info | Manifest and icons reviewed; no issues. | None. |

## Patch plan (executed)
1. Hashing: PBKDF2 with per-password salt; upgrade legacy records on sign-in. (F1)
2. Throttle on wrong passwords; generic sign-in errors; password minimum 10. (F2, F9, F10)
3. Remove self-service reset. (F3)
4. Scope records and CSV export to the signed-in supervisor; neutralise formula cells. (F4, F5)
5. Session expiry; reject old session format. (F6)
6. Move script to app.js; add CSP and referrer meta; bump service worker cache to v3. (F7, F14)
7. Shift length cap at 24 h. (F11)

## Test results (run on the patched code)
- tests/test-app.js (jsdom, headless): **25 passed, 0 failed**. Covers creating a password, the 10-character rule, v2 storage, sign-in, throttle, generic messages, legacy upgrade, forgot-password fix, records scoping, CSV escaping, session expiry, the 24 h cap and CSP presence.
- Offline guessing (tests/bruteforce.js and tests/bf2.js), demo password, 202-word list:
  - Before: found after 202 guesses, 421,000 guesses/s per core.
  - After: about 14 guesses/s per core.
- Not run: the live GitHub Pages site (the test container cannot reach github.io), and real-device or Safari tests. Please check the live page after the push.

## Server-only items (cannot be fixed in a static demo)
Server-side password hashing (Argon2id or PBKDF2) and lockout; MFA option; role-based access for supervisor, project and accounts views; server-side validation of hours and overlaps; audit log; TLS with HSTS; frame and header policies at the proxy; encrypted offline queue; token expiry and revocation; server-side CSV export; office-run password reset. These belong to the planned office server.

## Version 0.8 changes

- **Company lists (F12):** real names are loaded from a file on each phone and kept in its localStorage. They are never committed to this repo. F8 still applies: localStorage is plain text and shared with other sites on the same github.io origin, so the office server remains the right home for this data.
- **Loading lists before sign-in** is offered only while the phone has no passwords on it. Loaded values are length-limited, IDs are checked against a fixed pattern, and all text goes through esc().
- **Office and backup files** are plain JSON, not encrypted or signed. Anyone who can edit a file can change the hours in it. Every field is checked on reading, and damaged records are skipped and counted. A backup can only be restored by the supervisor it belongs to. **Server**: replaces these files.
- **office.html** needs no sign-in, because it holds no data: it only shows files the user opens. Its CSP blocks all network connections (connect-src 'none').
- **Corrections and removals** keep the previous values and time in the entry. This is a record for honest mistakes, not a tamper-proof audit log. **Server**: audit log.
- **Clear all data (F13)** and changing the password now need the current password, with the same limits on wrong tries.
- **Service worker (F14):** each version is cached whole and swapped in one step, so files from two versions never mix.
- **Excel files** are read in the page with a 20 MB file limit and a 40 MB unpacked limit.

## Authenticator app codes

- Optional, per supervisor, turned on in Settings. When on, a 6-digit code (TOTP, RFC 6238) is needed at every sign-in, for a password change and for turning it off. A phone that is kept signed in is not asked again until that sign-in ends.
- The key and the one-time backup number are stored encrypted (AES-GCM) with a key made from the password. A code is accepted for one 30-second step either side and only once. Five wrong codes start the same growing wait as wrong passwords, counted separately.
- **What it cannot do yet:** the check runs on the phone. Someone who can edit the browser's storage can remove it, and "Clear all data" needs only the password. **Server**: keep the key and make the check on the office server.
- **Same phone:** the authenticator app is meant to be on the supervisor's own phone, so whoever holds that phone unlocked may read the code too. Turning on the authenticator app's own fingerprint or face lock closes most of that gap.
- **Lost authenticator and lost backup number:** nobody can recover the sign-in, the office included, until the server exists.
- `vendor/qrcode.js` is qrcode-generator 2.0.4 by Kazuhiko Arase (MIT), unmodified. It draws the QR code on the phone, so the key is never sent anywhere.

## Version 1.7: approvals and the admin account

- **What it does:** a supervisor can no longer change, remove or put back saved hours directly. Each one is a request with a reason, and the entry changes only after an admin says yes. The entry keeps its old values, who approved it and why.
- **Admins** are people in the supervisor list with Admin in the Role column. They can answer requests and cannot log hours.
- **Test logins:** SUP-01 and ADMIN-01 have public passwords (`TEST_LOGINS` in sample.js). They work only with the made-up lists, and they and their entries are removed when company lists are loaded.
- **What it cannot do yet:** requests and answers live in this browser's storage, so an admin must sign in on the same phone. Someone who can edit that storage, or who restores an edited backup file, can change hours without a yes. On a phone with company lists, the first person to use an admin ID there chooses its password. **Server**: keep the requests, check the admin role and apply the change on the server. In app.js only `sendRequest`, `cancelRequest`, `answerRequest` and the read mark in `renderAsks` write requests.
- Correcting a site update does not need approval.
