# Backup and restore: the words of the account

Since 0.112 every BYTE device can show the words of its account and bring an account back from words; before, only the
desktop app had 12 words and a phone said «No backup on this phone yet» (a lost phone was a lost account).

*Status levels: ✅ working (really tested) · 🔧 in development · 💡 planned; legend in the [README](../README.md).*

## What the words are

| Words | Where they come from | What they restore |
|---|---|---|
| **12 words** | the desktop shell makes them for every profile (`platforms/desktop/src/words.rs`: BIP39, English list, 128 random bits + 4 check bits; words → PBKDF2-HMAC-SHA512 → SLIP-0010 ed25519 = the account key) | the same account on any desktop profile (Add profile › Restore) and, since 0.112, on a phone or any device with the node (Settings › Me › Restore) |
| **24 words** | the node reads them off the account key itself (byte-mesh `mesh/words.py`: the 32-byte seed as BIP39 entropy, 256 bits + 8 check bits). Nothing new is stored: every account that exists has its 24 words from the first second, also one made at random on a phone long ago | the same account on any device with the node; a desktop profile restores 24 words as well once its shell asks the node (🔧 the shell's Restore page still takes 12 only) |

Both lead to the same key: a desktop profile with 12 words also has 24 (Settings › Me › Backup on the node shows them);
either set brings the account back.

## The pages (Settings › Me, everywhere but the desktop shell)

- **Backup**: «Show the 24 words» (make sure nobody watches the screen), the words numbered in a grid, the note that whoever
  has them owns the account. «I wrote them down» asks three of them back as a choice (like the desktop), then «Your paper
  is right». The words live only in the page while it is open; nothing is written anywhere.
- **Restore**: type or paste 12 or 24 words; while typing the row under the field says «7 of 12 words», «Word 3 is not on
  the list», «These words do not fit together», «This account is already here», or «12 words fit · Account 3f9a…c21e» (the
  preview comes from the node without changing anything). The card below says plainly that the device's present account is
  replaced and its BYTE and names stay with the old account (link to Backup to write those words down first); chats and
  contacts stay with the device. Restore → the node writes the key and restarts, the page waits until `/api/info` names the
  restored account, then Home. Until a neighbour has sent its records (usually seconds after the first link) the node
  refuses payments and stakes from the restored account with a plain text (0.189, byte-mesh `docs/CORE-API.md`), so a
  payment made too early can no longer cost the device its own stake view.

Node side: `GET /api/account/words`, `POST /api/account/restore {words, confirm?}` (byte-mesh `docs/CORE-API.md`), owner only;
tests byte-mesh `tests/test_words.py` (vectors of words.rs, 24-word round trip, error texts, a foreign app with every right
gets 403, restore preview then confirm rewrites `keys.json` and restarts once).

## Honest about the protection

The words are the account key in another form. Whoever can read the device's data folder (root, the same user on a
computer, somebody holding the unlocked phone with the Backup page open) can read the key and so the words; `keys.json`
rests encrypted (byte-mesh `mesh/keystore.py`), the words are shown only on the owner's own page and never written to a
log, an event or the diagnosis folder. They protect against a lost, broken or reset device, not against somebody who
holds it unlocked. The purse key of the device (the node key, chip-bound where there is a chip) is not part of the words
and stays with the device: a restored account arrives with its balance and names, the chip place of the old phone does not travel.
