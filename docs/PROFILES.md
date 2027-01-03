# Profiles in the BYTE app



Like browser profiles: every profile is completely separate. Each one has its **own wallet** (one balance since 0.65, restorable with

12 words; the chip of the device signs for it), own settings, own sites and republishes, own `.byte` names, own relay earnings, own contacts and chats.

(Task 909d, 23.12.2026: the pages say «wallet» and «address», no «purse» / «account» any more; the profile page shows the one address.)

The keys are separate too: nothing is shared between profiles.



## Add profile

Header menu > **Add profile** > two choices:

- **Create a new profile**: name and icon (the name is optional; without one the profile gets an anonymous name like

 `BYTE-Fern4A`, the same style as the device names) > **12 fresh words** in a 3-column grid with «write them on paper, in this

 order» > «I wrote them down» > **check: tap word #n out of six, three times** (choice, no typing; a wrong tap is refused,

 «Show the words again» goes back) > the profile is made and **opens at once on the wallet**, where its address sits under the

 balance (copy button).

- **Restore with 12 words**: type or paste them (numbers and capitals do not matter), the app counts them, checks them and shows

 the account address before anything is made; an account that is already a profile here is refused. Same words = same account

 on any device; the chip key that signs for it is new on every device (it is the chip of the device).

- A new profile takes over the choices already made on this device (welcome seen, relay question answered; the call countries are an expert setting since 0.24), so

 it does not ask them again; the relay question stays a device question (ui/connect.js, task 916c).

- **Backup** (Settings > Me > Backup, on My profile since 0.24) shows the 12 words of the open profile, hidden until tapped. Profiles made before

 12.12.2026 have no words (their account key was random): Backup says so honestly; a new profile gets its own words.

- **Android and web builds have no 12 words** (the Android app has no 12-word function): there the rows on My profile read
 «Backup · No 12 words on this device» and «Restore · Not possible on this device», and the pages say the same instead of
 «Comes with the account» (task 909d, 23.12.2026).



### Keys from the words

BIP39 (English list, `platforms/desktop/src/bip39-english.txt`, SHA-256 `2f5eed53…dbda`): 128 random bits + 4 check bits =

12 words. Account key = SLIP-0010 ed25519 master key of the BIP39 seed (PBKDF2-HMAC-SHA512, 2048 rounds, salt «mnemonic», no

passphrase) - `platforms/desktop/src/words.rs`, tested against the public BIP39 and SLIP-0010 vectors. The words are kept only

in the profile folder (`node/data/words.bin`, wrapped with DPAPI on Windows; `words.txt` with mode 600 elsewhere, like

`keys.json`), never logged, never in the profile list, only to the app's own page (session cookie): `/host/profile/words/new`,

`/host/profile/words/check`, `/host/profile/words`, `/host/profile/add {name, icon, words}`. A fresh install gives the first

profile its 12 words before its node starts (`profiles::ensure_keys`); keys that exist are never touched.



## How it works (desktop)

- `platforms/desktop/src/profiles.rs`: list in `<data>/profiles.json` (name, icon, which one is open, which one earns). The first profile ("main",

 the one that existed before profiles) keeps the old folder `<data>`; every other profile lives in `<data>/profiles/<id>`.

- Everything personal comes from `data_dir` = folder of the open profile: node (`node/data/keys.json` = purse key + account key + sealing key,

 ledger, contacts, own devices, names, published files), secure storage (`secrets/`), chat, mesh token.

- A new profile gets its own keys at once (account key from its 12 words, so its public purse and account address are known before it was ever opened). Keys are never listed, logged

 or sent to the page; the list only carries the two public addresses.

- Interface: `ui/profile-storage.js` gives every profile its own settings storage (the first profile keeps its keys as they were, so nothing had to

 be migrated); `ui/profiles.js` is the round avatar + name in the header, the menu with the profiles and "Add profile", the profile page (name, icon,

 "Earnings go to this profile") and the own profiles in the Send list (pick, no address to type).

- **A switch opens the whole app again in the other profile** (`/host/profile/switch`): the new process takes over the port and the session, the old one

 ends. One device is one node: the node of the old profile is stopped and the one of the new profile starts (`node_run.rs`, owner in `node-owner.txt`).

- **Relay earnings**: the node relays only for the profile chosen under "Earnings go to"; while another profile is open it pauses

 (`pause_relay`), so nobody earns into the wrong purse.

- Backup: the three keys of each profile are also put into the Tresor through its inbox (`tools/tresor.py eingang`, encrypted, merged at the next unlock).



## Tests

`python tools/profile_add_test.py EXE OUT_DIR` (real exe, real UI: new profile with 12 words and the 3-word check, opens on the

wallet with its address, Backup, Restore, no words in any file, test data removed; 26 checks; screenshots blur the words),

`python tools/profiles_test.py EXE OUT_DIR` (real exe, real UI, real nodes: separate settings, secure storage and node keys per profile),

`cargo test` (words: BIP39/SLIP-0010 vectors, check, DPAPI; profiles: own wallet from 12 words, restore), screenshots `python tools/profiles_shots.py EXE OUT_DIR`.



## Not built yet

- Android: the same interface, but the profile folders exist only in the desktop shell.

- Removing a profile (it would delete keys: needs its own confirmation flow).

- Payments between own profiles need the other profile's node to be reachable; today only the open profile's node runs.

