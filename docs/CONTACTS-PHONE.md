# Contacts through phone numbers (BYTE app)

Status 2026-12-10. Code: `ui/numbers.js` (logic), `ui/phone-contacts.js` (UI), `platforms/android/src/org/bytenet/app/PhoneBook.java`
(phone book, SMS, dialer). Tests: `tools/numbers_test.js` (logic with test numbers), `tools/contacts_devices_test.py` (PC, the laptop, phone C).

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned (idea only); legend in the [README](../README.md#status-levels).*

**Levels:** ✅ working: the matching logic and its privacy rules (`tools/numbers_test.js` passes). 🔧 in development: phone book, SMS invitation and dialer on a real Android phone. 💡 planned: voice calls over the BYTE network (see the end of this page).

**23.12.2026 (task 909d): the page «From the phone book» is out of the bundle.** No entry led to it any more (it sat on the
older chat page), its text still promised «three words or a QR code», and the phone-book part never ran on a real phone.
`ui/phone-contacts.js` keeps only the service glue (`NrApp`: a device that took part earlier still answers its contacts through
`Chat.collect`); the opt-in page, «Read phone book», «Invite» and «Stop taking part» described below are not in the app until
the feature is rebuilt on a real phone. `tools/contacts_devices_test.py` (device test) still clicks `[data-go="phonecontacts"]`
and will need that rebuild.


## What the feature does

1. **Connect.** If the contact has BYTE too, both connect and chat over the BYTE network (existing end-to-end chat).
2. **Discover.** Whoever takes part enters their own number and lets the phone book be read. BYTE asks devices nearby whether they have
 one of these numbers. If both know each other's number, they connect by themselves; otherwise the other side gets a request
 ("wants to connect with you") and decides.
3. **Invite.** If the contact does not have BYTE, "Invite" is shown. The first time, the app explains and asks once explicitly. After that
 **the user's own device** sends an SMS ("Someone tried to reach you through BYTE" plus a link). No server sends SMS.
4. **Call.** "Call" opens the normal dialer of the phone (the user presses call themselves).

Without taking part nothing changes: three-word addresses and QR codes work as before.

## Privacy: method and limits (honest)

**Chosen:** salted/peppered slow hashes ("marks") with buckets (k-anonymity), proof instead of mark, opt-in on both sides, rate limit.

- A number is normalized to E.164 (`+14155550101`) and becomes the *mark*: PBKDF2-HMAC-SHA256, 120,000 rounds, fixed pepper
 (`byte-number-v1|2026`). Numbers and marks live only on the own device.
- Only **buckets** are asked for (the first 12 bits of the mark, 4096 buckets), never whole marks. Several numbers share a bucket.
- Only **devices that take part themselves** answer. The answer does not contain the mark but `HMAC(mark, question nonce)`.
 Only someone who already knows the number can recompute the proof. No number or mark is ever on the wire (test `No number and no mark on the wire`).
- **Rate limit:** at most 8 questions per minute and asker, at most 64 buckets per question.
- **Mutuality:** automatic connection only happens if both have the other's number in their phone book (proof in both directions). Otherwise the
 other side is asked.
- The transport is the existing chat (X25519 + HKDF-SHA256 + ChaCha20-Poly1305, reviewed standard building blocks). No home-made scheme.

**Limits that remain:**

- Phone numbers have a small space (mobile numbers: roughly 10^8 to 10^9 per country). Anyone who records an answer and tries a very large number of numbers
 can in the end guess which number is behind it. 120,000 rounds make that expensive (roughly hours to days on a strong GPU per target country), but **not impossible**.
 The fixed pepper is in the app code and only protects against ready-made tables, not against a targeted attack.
- The rate limit sits with the answering side and can be bypassed with many asker keys (an attacker can create any number of keys).
- **Numbers are not verified.** Nobody proves that a number belongs to them (that would need a service that sends SMS codes; there is deliberately none).
 Whoever claims someone else's number as their own is found when somebody has that number in their phone book. That is why the app only connects automatically when the
 number matches in *both* directions; otherwise a human decides. If in doubt, compare the three-word address or QR code.
- **Reach:** today the devices that the chat reaches are asked (local network, broadcast, targeted calls). There is no worldwide search
 and there cannot be one without a directory. As soon as the chat uses other BYTE routes, the same messages travel over them.
- **Name:** whoever answers reveals their device name (only to askers with a matching bucket).
- **Invitation:** the SMS contains no address and no name of the sender, only the standard text and the link.

**Better, but not built (next step):** private set intersection or an OPRF scheme (as in Signal-like services, RFC 9497). Then
an asker only learns hits and the answering side learns nothing, and every guess needs an online round with a rate limit. That needs a curve library
(Ristretto255), which the UI lacks today, and an answering side that is always reachable.

## End-to-end encryption (status)

The chat uses sealed letters: per letter a one-time key (X25519), HKDF-SHA256, ChaCha20-Poly1305. These are standard building blocks, but **not a double ratchet
and not a Noise handshake**: there is no forward-secrecy chain. If a device key is stolen later, recorded old letters can be opened with it.
Open: switch to Noise (e.g. XX/IK) or double ratchet (Signal) in Rust and Java. That is a change to `chat.rs` and `ChatService.java` and does not belong in this change.

## Cost protection

Before every SMS and every call the app checks `phoneAllowed` (`ui/phone.js`): only the home country or explicitly ticked countries, special numbers always blocked. The home country is the user's own pick (Settings > Calls), there is no factory one; without it nothing is dialled (15.12.2026).
The SMS additionally needs the one-time confirmation (`smsConfirmed`) and the Android permission `SEND_SMS`. A dry run (`NrApp.dryRun`) checks everything and sends nothing.

## Invitation link

`INVITE_LINK` in `ui/numbers.js` is a **placeholder** (`https://byte.example/invite`). There is no public BYTE page yet; the address still has to be decided.

## Not implemented

- **Voice/call function over the BYTE network:** not built. It needs microphone and speaker (blocked in tests for safety reasons) and a real-time route
 with low delay. Today "Call" only opens the dialer.
- **Call log:** BYTE reads the phone book (READ_CONTACTS), not the call log (READ_CALL_LOG). Someone who dials a person who is not in the phone book is not recognized; the number can be added by hand.
- **iPhone/macOS:** the shared UI runs there too, phone book and SMS (Swift) are not connected; there "Add a number" by hand stays and "Invite" reports "cannot send SMS".
