# Sound search (all devices, also Android)

Until 11.12.2026 the app only had the receipt sound; the Android Sound tile said «Receipt sound only · no sound search».
Now the app itself is the sound modem, the same on Android, Windows, Linux and the laptop (it runs in the web view of every app).

## How it works
- `ui/sound-modem.js`: the desktop sound protocol of byte-routes (`routes/phone/modem.py` robust profile, shifted into a band like
 `acoustics.py`) in JavaScript: 16 tones 100 Hz apart, 30 ms symbols, preamble/postamble, header + CRC32, convolutional code
 K=7 r=1/2 with soft Viterbi, interleaving (tables in `ui/sound-tables.js`, generated from numpy). Built at 48 kHz, received by tone
 energies at the shifted frequencies. **The receiver listens in every band at once**, so both sides understand any band the sender picks.
- `ui/sound-search.js`: while the Sound way is allowed, it opens the microphone (no echo cancellation, no noise suppression),
 decodes the last 7 s every 3 s and plays a short call (beacon, 16 bytes: `BYT`, flags, first 8 bytes of the node key, IPv4).
 Whoever hears a call answers once in the same band (flag «answer»), so both know that band works both ways (`agreed`).
 Devices heard are reported to the node as way `sound` (`POST /api/nearby/report`).
- Quiet while connected: no link -> a call every 30 s at level 0.35; a link open -> one call every 10 min at level 0.12
 (as `SOUND_QUIET_EVERY` in byte-mesh). Listening is silent and goes on.
- Microphone check: if the microphone hears nothing above 17 kHz (the ME6S on the PC filters it), the line says so plainly:
 «This microphone filters ultrasound · it can only send there, pick Medium or Audible to receive».

## The switch (default off)
- Sound and ultrasound are two routes of the device (Android `allow_sound`/`allow_ultrasound`, desktop `paths.json`) but ONE way
 for BYTE. The way is on only while **every** sound route the device has is on; one off = off (`CNX.soundOn` in `ui/connect.js`).
- Every Sound switch (tile on Connect, Use switch in Settings > Connection) sets both routes together (`Ways.toggle` in `ui/paths.js`).
- Default off everywhere; the big Connect button («all ways automatically») switches every other direct way on, never Sound.
- Off: microphone closed, no call, no delayed answer (`SoundSearch.play` checks the switch itself).
- Why (15.12.2026, task 0f0a): the Use switch only set `sound`, `ultrasound` stayed on, and the old mapping counted either one:
 phone A and phone B whistled with Sound off. Test: `node tools/sound_switch_test.js`.

## Bands (quick choice at the Sound switch)
| id | label | tones | note |
|---|---|---|---|
| auto | Auto | each call in the next band until a device answers, then the agreed band | default |
| u19 | Ultrasound | 18.3-19.9 kHz | inaudible; PC ME6S and phone D Termux recording do not receive it |
| u17 | High | 16.3-17.9 kHz | hardly audible |
| u13 | Medium | 12.3-13.9 kHz | audible to most |
| high | Audible | 1.6-3.1 kHz | a soft chirp, works with every microphone |

## Interface for the Connect page (window.SoundSearch)
- `SoundSearch.choices` -> `[{id, label, hint}]` (auto, u19, u17, u13, high): the small choice at the Sound switch.
- `SoundSearch.setBand(id)` -> true/false; saved in `S.settings.soundSearch.band`, resets agreed bands, calls at once.
- `SoundSearch.status` -> `{on, state ("off"|"warn"|"searching"|"on"), line, band, sending_band, quiet, every_s, next_call_s,
 hears_ultrasound (true/false/null), heard: [{key, band, ago}], agreed: {key: band}}`.
- `CNX.wayTile` already takes `state`/`line` of the Sound tile from `status` (or from `ctx.sound` in tests).

## Send by sound / Receive by sound ✅ (1.1.2027, task 2b3b)
Data over sound is a link in the app now: a sealed envelope of the node (a short chat message or an offline payment, byte-mesh
`mesh/offline.py`, `POST /api/offline/pack` / `unpack`, the same bytes as a BYTE file on a USB stick) goes from one device to another
over speaker and microphone (`ui/soundlink.js`, `ui/soundlink.css`).
- Where: the sound button in the head of a chat, «By sound» in a contact's profile, and «Receive by sound» / «Send by sound» in the
 Sound sheet of Connect (the band badge at the Sound tile). Choice **Ultrasound** (u19, 18.3-19.9 kHz, inaudible, the default;
 Audible when this microphone was found deaf above 17 kHz) or **Audible** (high, 1.6-3.1 kHz). The receiver hears both at once.
- Transfer: stream = `S`, version 1, length (2 bytes), envelope, CRC32; cut into frames of **64 bytes**, every frame one modem frame
 (header seq/total/transfer id, own CRC32 and error correction; 64-byte table in `ui/sound-tables.js`, regenerate with
 `python tools/sound_tables_gen.py`, same permutation as the desktop `fec.py`). The sender shows «Sending 3 of 11 · 80 s left».
 The receiver decodes every 3 s the new audio plus the 12 s before it (40 s microphone ring, so a late decode loses nothing),
 collects frames over every play, says «Got 9 of 11 · parts 4, 7 missing, ask the sender to tap Play again», and the next play fills
 them. When complete, the node opens it: «Message from @x received by sound» / «12.00 BYTE from @x received by sound · it becomes
 final when you are online», with «Open chat».
- Limits: messages up to 200 characters by sound; a transfer at most 32 frames (2040 bytes). Sizes measured on 1.1.2027: a message
 605-803 bytes (10-13 frames), an offline payment about 1030 bytes (17 frames).
- **Measured net rate** (envelope bytes / seconds of sound, `node tools/sound_link_test.js`, the same in the lab): **about 49-50 bit/s
 in both bands** (Ultrasound and Audible run the same modem: 30 ms symbols, rate 1/2 code). A message takes about 2 minutes of sound,
 a payment about 3.
- Evidence: `node tools/sound_link_test.js` 27/27 (envelope -> frames -> 48 kHz samples -> attenuation, noise 4-12 dB, hum, time
 offset, clock drift ±0.02 % -> receiver windows (on time and with late decodes) -> identical bytes, u19 and high, 40/180/420 bytes;
 a lost frame reported and filled by Play again; two transfers apart; WAV files written and decoded back; the live receiver code
 `SoundLink.feed/tick` itself with late decodes hands the envelope to `/offline/unpack`). Lab proof (assistant report task 2b3b,
 `w11_lab.py`): two unlinked lab nodes from source with a lab genesis; A's app sealed a message (675 bytes, 11 frames, 108 s) in
 Ultrasound and an offline payment (1028 bytes, 17 frames, 166 s) in Audible, the samples went through a simulated air channel into
 WAV files; B's app in a muted headless Chromium got the samples fed into its receiver in real time instead of the microphone and
 received every frame on the first pass; B's node opened both: the message in B's chat, 12.00 BYTE as an offline payment.
- Microphone tap: an AudioWorklet (audio thread, chunks queued to the page), ScriptProcessor only as the fallback. With Chromium's
 fake microphone on a heavily loaded PC the capture itself dropped audio (172 s of audio in 196 s); the parts lost then came with
 the next pass, as Play again does.
- Not yet done: a test through the air between real devices (speaker to microphone) with this code. Never played on the PC.

## Tests and evidence
- `node tools/sound_modem_test.js`: loopback in every band with noise (3-20 dB) and clock drift, beacon, ultrasound check (15/15).
- `python tools/sound_modem_cross.py`: desktop modem -> app and app -> desktop modem, in every band (4/4 both ways), files only.
- `python tools/sound_search_browser.py`: the running sound search in headless, muted Chromium with a fake microphone that plays a
 desktop call in u17: heard, reported to the node, answered in u17, agreed u17 (about 10 s).
- Not yet done: a test through the air between real devices with this app code (comes with the common build 0.6).
