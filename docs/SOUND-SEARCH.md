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

## Tests and evidence
- `node tools/sound_modem_test.js`: loopback in every band with noise (3-20 dB) and clock drift, beacon, ultrasound check (15/15).
- `python tools/sound_modem_cross.py`: desktop modem -> app and app -> desktop modem, in every band (4/4 both ways), files only.
- `python tools/sound_search_browser.py`: the running sound search in headless, muted Chromium with a fake microphone that plays a
 desktop call in u17: heard, reported to the node, answered in u17, agreed u17 (about 10 s).
- Not yet done: a test through the air between real devices with this app code (comes with the common build 0.6).
