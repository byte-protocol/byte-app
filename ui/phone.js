// Telephony cost protection (HARD rule): calls/SMS for BYTE only to the home country or to explicitly ticked
// countries. Before EVERY call and every SMS, phoneAllowed(number) must return true; otherwise the app does not dial.
// Special numbers (premium 090x, directory 18xx/118xx, short and service numbers) are always blocked.
"use strict";

const COUNTRIES = [
  // [code, name, dial code, EU/EEA roaming bundle]
  ["US", "United States and Canada", "1", false], ["GB", "United Kingdom", "44", false], ["DE", "Germany", "49", true],
  ["FR", "France", "33", true], ["IT", "Italy", "39", true], ["ES", "Spain", "34", true],
  ["PT", "Portugal", "351", true], ["NL", "Netherlands", "31", true], ["BE", "Belgium", "32", true],
  ["LU", "Luxembourg", "352", true], ["IE", "Ireland", "353", true], ["DK", "Denmark", "45", true],
  ["SE", "Sweden", "46", true], ["NO", "Norway", "47", true], ["FI", "Finland", "358", true],
  ["PL", "Poland", "48", true], ["CZ", "Czechia", "420", true], ["SK", "Slovakia", "421", true],
  ["HU", "Hungary", "36", true], ["SI", "Slovenia", "386", true], ["HR", "Croatia", "385", true],
  ["GR", "Greece", "30", true], ["RO", "Romania", "40", true], ["BG", "Bulgaria", "359", true],
  ["EE", "Estonia", "372", true], ["LV", "Latvia", "371", true], ["LT", "Lithuania", "370", true],
  ["CY", "Cyprus", "357", true], ["MT", "Malta", "356", true], ["IS", "Iceland", "354", true],
  ["AT", "Austria", "43", true], ["LI", "Liechtenstein", "423", true], ["CH", "Switzerland", "41", false],
  ["CO", "Colombia", "57", false],
];

// Premium and special numbers per country (after the dial code, without the leading 0): always blocked
const SPECIAL = {
  "1": [/^900/, /^976/, /^[2-9]11$/],
  "41": [/^90[016]/, /^84[0-9]/, /^18/, /^1\d{1,3}$/],
  "49": [/^900/, /^137/, /^18/, /^11[0-9]/, /^19/],
  "43": [/^9[0-3]/, /^118/],
  "*": [/^90/, /^89/, /^118/],
};

// Dial codes of all other countries (several codes per country separated by commas). Territories that share a code with a bigger country
// (Jersey, Guernsey, Isle of Man with the UK; Svalbard with Norway; Mayotte with Reunion; Saint-Barthelemy, Saint-Martin with Guadeloupe) have no entry of their own.
// Caribbean countries of the +1 plan use their area codes, so allowing Jamaica never allows the United States.
for (const e of "AD:376 AE:971 AF:93 AG:1268 AI:1264 AL:355 AM:374 AO:244 AR:54 AS:1684 AU:61 AW:297 AX:35818 AZ:994 BA:387 BB:1246 BD:880 BF:226 BH:973 BI:257 BJ:229 BM:1441 BN:673 BO:591 BQ:599 BR:55 BS:1242 BT:975 BW:267 BY:375 BZ:501 CA:1 CC:6189162 CD:243 CF:236 CG:242 CI:225 CK:682 CL:56 CM:237 CN:86 CR:506 CU:53 CV:238 CW:599 CX:6189164 DJ:253 DM:1767 DO:1809,1829,1849 DZ:213 EC:593 EG:20 ER:291 ET:251 FJ:679 FK:500 FM:691 FO:298 GA:241 GD:1473 GE:995 GF:594 GH:233 GI:350 GL:299 GM:220 GN:224 GP:590 GQ:240 GT:502 GU:1671 GW:245 GY:592 HK:852 HN:504 HT:509 ID:62 IL:972 IN:91 IO:246 IQ:964 IR:98 JM:1876 JO:962 JP:81 KE:254 KG:996 KH:855 KI:686 KM:269 KN:1869 KP:850 KR:82 KW:965 KY:1345 KZ:76,77 LA:856 LB:961 LC:1758 LK:94 LR:231 LS:266 LY:218 MA:212 MC:377 MD:373 ME:382 MG:261 MH:692 MK:389 ML:223 MM:95 MN:976 MO:853 MP:1670 MQ:596 MR:222 MS:1664 MU:230 MV:960 MW:265 MX:52 MY:60 MZ:258 NA:264 NC:687 NE:227 NF:672 NG:234 NI:505 NP:977 NR:674 NU:683 NZ:64 OM:968 PA:507 PE:51 PF:689 PG:675 PH:63 PK:92 PM:508 PR:1787,1939 PS:970 PW:680 PY:595 QA:974 RE:262 RS:381 RU:7 RW:250 SA:966 SB:677 SC:248 SD:249 SG:65 SH:290 SL:232 SM:378 SN:221 SO:252 SR:597 SS:211 ST:239 SV:503 SX:1721 SY:963 SZ:268 TC:1649 TD:235 TG:228 TH:66 TJ:992 TK:690 TL:670 TM:993 TN:216 TO:676 TR:90 TT:1868 TV:688 TW:886 TZ:255 UA:380 UG:256 UY:598 UZ:998 VA:379 VC:1784 VE:58 VG:1284 VI:1340 VN:84 VU:678 WF:681 WS:685 YE:967 ZA:27 ZM:260 ZW:263".split(" ")) { const [k, d] = e.split(":"); if (!COUNTRIES.some((x) => x[0] === k)) COUNTRIES.push([k, "", d, false]); }
function dialsOf(code) { const l = COUNTRIES.find((x) => x[0] === code); return l ? l[2].split(",") : []; }
function dialCodeOf(code) { return dialsOf(code)[0] || null; }
function hasDial(code) { return dialsOf(code).length > 0; }

// Number -> {country: dial code, rest}; national numbers (0...) belong to the home country
function splitNumber(number, home) {
  let n = String(number || "").replace(/[\s()./-]/g, "");
  if (n.startsWith("00")) n = "+" + n.slice(2);
  if (n.startsWith("+")) {
    const z = n.slice(1);
    if (!/^\d{6,15}$/.test(z)) return null;
    const dialCodes = COUNTRIES.flatMap((l) => l[2].split(",")).sort((a, b) => b.length - a.length);
    const v = dialCodes.find((x) => z.startsWith(x));
    return v ? { country: v, rest: z.slice(v.length) } : { country: null, rest: z };
  }
  if (!home) return { country: null, rest: n };   // no home country chosen: a national number belongs to no country
  if (dialCodeOf(home) === "1" && /^1?[2-9]\d{9}$/.test(n)) return { country: "1", rest: n.slice(-10) };   // North American numbers have no trunk 0
  if (/^0\d{5,13}$/.test(n)) return { country: dialCodeOf(home), rest: n.slice(1) };
  return { country: dialCodeOf(home), rest: n, short: true };   // short number without 0 (e.g. 911, 117)
}

// settings: {mode: "home" | "countries", countries: ["DE", ...]}, home: ISO code picked by the user (no factory one)
function phoneAllowed(number, settings, home) {
  if (!home) return { ok: false, reason: "Choose your home country first (Settings > Calls)" };
  const z = splitNumber(number, home);
  if (!z || !z.country) return { ok: false, reason: "Unknown country: blocked" };
  if (z.short || z.rest.length < 6) return { ok: false, reason: "Short and service numbers are blocked" };
  for (const m of (SPECIAL[z.country] || []).concat(SPECIAL["*"])) if (m.test(z.rest)) return { ok: false, reason: "Special and premium numbers are always blocked" };
  if (dialsOf(home).includes(z.country)) return { ok: true };
  const allowed = (settings && settings.mode === "countries" ? settings.countries || [] : []).flatMap(dialsOf);
  if (allowed.includes(z.country)) return { ok: true };
  return { ok: false, reason: "This country is not allowed" };
}

if (typeof window !== "undefined") Object.assign(window, { COUNTRIES, phoneAllowed, hasDial });
if (typeof module !== "undefined") module.exports = { COUNTRIES, phoneAllowed, hasDial };
