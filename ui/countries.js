// All countries of the world (ISO 3166-1, 249 entries): names in English, flags, search, most common ones on top.
// Plus the cost protection for the phone: sharing cellular data only in the home country (SIM) and in explicitly allowed countries.
"use strict";

const ISO_COUNTRIES = ("AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ " +
  "CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR " +
  "GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ " +
  "NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW " +
  "SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ " +
  "UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW").split(" ");
const COMMON = ["US", "GB", "CA", "AU", "DE", "FR", "IT", "ES", "NL", "IN"];

function countryName(k) {
  try { return new Intl.DisplayNames(["en"], { type: "region" }).of(k) || k; } catch (e) { return k; }
}
function flag(k) { return String.fromCodePoint(...[...k].map((c) => 0x1F1E6 + c.charCodeAt(0) - 65)); }
function allCountries() {
  const sort = (a, b) => a[1].localeCompare(b[1], "en");
  return ISO_COUNTRIES.map((k) => [k, countryName(k)]).sort(sort);
}
// Search forgives upper/lower case and accents; matches at the start of a word come first
function searchCountries(text) {
  const norm = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const q = norm(text || "").trim(); const all = allCountries();
  if (!q) return COMMON.map((k) => all.find((l) => l[0] === k)).concat(all.filter((l) => !COMMON.includes(l[0])));
  const starts = [], rest = [];
  for (const l of all) { const n = norm(l[1]); if (n.startsWith(q) || l[0].toLowerCase() === q) starts.push(l); else if (n.includes(q)) rest.push(l); }
  return starts.concat(rest);
}

// The home country of the phone ways (calls, SMS): only what the user picked, never a factory one (owner 15.12. 21:19)
function phoneHome(settings) { return (settings && settings.home) || null; }

// --- Cost protection for cellular data ---------------------------------------------------------------
const Cellular = {
  info: null,   // last read from the phone (null = no cellular knowledge)
  home(settings) {
    const sim = this.info && this.info.sim;
    if (sim) return sim;
    if (settings.home) return settings.home;
    const r = (navigator.language || "").split("-")[1];
    return (r || "US").toUpperCase();
  },
  // allowed countries: the home country always, plus whatever is ticked in expert mode ("*" = all)
  allowed(settings) { return [this.home(settings)].concat(settings.cellularCountries || []); },
  // null = all fine, otherwise the short reason for the note
  blocked(settings) {
    const m = this.info;
    if (!m || !m.cellular) return null;   // Wi-Fi, computer or no cellular: nothing to protect
    const ok = this.allowed(settings); const all = ok.includes("*");
    const country = m.network || m.sim;
    if (!all && ((country && !ok.includes(country)) || (m.roaming && !(country && ok.includes(country))))) return "Abroad: Wi-Fi only, no roaming costs";
    if (m.data_saver) return "Data saver is on: Wi-Fi only";
    return null;
  },
};
