// BYTE app · One place per device in the round reward (owner 15.12.2026 23:39 «one place per device via the security chip»,
// 16.12.2026 12:16 «Android Key Attestation einbauen, damit jedes Handy einen eigenen Platz bekommt»).
// On Android the app asks its node for the challenge (/api/place), lets the phone's keystore make ONE attested key for it
// (BYTEHost.placeAttest, PlaceKey.java) and hands the certificate chain to the node (POST /api/place); the node checks it
// and spreads it (byte-mesh mesh/attest.py). Done once per account and network, repeated only when the node has no record.
// The Relay page shows the result in one line: verified device (chip, locked boot loader: earns relay round rewards) or
// «Relay earnings need a verified device chip» and why (owner 16.12.2026 13:52: no shared place any more).
// This file adds, without touching the other pages' code.
(function () {
  const PL = { tried: "", busy: false };
  const place = () => (S.mesh && S.mesh.place) || null;

  async function ensure() {
    const p = place();
    if (!p || !p.need_chain || !p.challenge || PL.busy) return;
    if (!(typeof hostKind === "function" && hostKind() === "android" && window.BYTEHost && window.BYTEHost.placeAttest)) return;
    if (PL.tried === p.challenge) return;   // one try per challenge; the next app start tries again
    PL.tried = p.challenge; PL.busy = true;
    try {
      let r = null;
      try { r = JSON.parse(window.BYTEHost.placeAttest(p.challenge)); } catch (e) { r = { error: String(e) }; }
      if (!r || r.error || !Array.isArray(r.chain)) { Core.diag && Core.diag("place", { error: (r && r.error) || "no chain" }); return; }
      const a = await meshRaw("/place", { chain: r.chain }).catch((e) => ({ error: errText(e) }));
      Core.diag && Core.diag("place", { sent: r.chain.length, where: r.where, answer: a });
      if (a && !a.error && S.mesh) S.mesh.place = a;
    } finally { PL.busy = false; }
  }

  // The node's reason in plain words (byte-mesh mesh/attest.py writes the technical one: «boot loader unlocked (orange): a
  // changed system could make any number of places …», cut off on a 360 px phone; task 909d, G9). The technical text
  // shows in expert mode only (Settings › Advanced).
  const PLAIN = [
    [/boot ?loader unlocked|verified_boot_state|unlocked/i, "The boot loader of this phone is unlocked, so its chip cannot vouch for the system."],
    [/no attestation|not attested|no keystore|StrongBox|TEE/i, "This phone's chip gave no certificate BYTE can check."],
    [/expired|too old|revoked/i, "The chip's certificate is not valid any more; the node asks for a new one."],
  ];
  function plainWhy(why) {
    const w = String(why || "");
    const hit = PLAIN.find(([re]) => re.test(w));
    return hit ? hit[1] : w.split(":")[0].replace(/\s*\(.*?\)\s*/g, " ").trim();   // unknown text: its first clause, without brackets
  }
  function line() {
    const p = place();
    if (!p) return "";
    let icon = "clock", text, sub, more = "";
    // owner 16.12.2026 13:52: relay earnings from the round reward only for devices with a verified chip; relaying and
    // its fees stay open to every device. Two short lines: fees yes, round reward only with the chip (T11).
    const fees = "Fees per byte yes · round reward only with a verified chip";
    if (p.own_place) { icon = "check"; text = p.kind === "tpm" ? "Verified device · TPM of this computer" : p.kind === "lab" ? "Verified device · lab" : `Verified device · ${p.level === "strongbox" ? "StrongBox" : "security chip"} of this phone`; sub = p.chip_signs ? "Earns relay round rewards · chip signs every round" : "Earns relay round rewards"; }
    // plain words, short enough for a 360 px phone (the old sentence was cut at «goe…», task 909d): fees yes, round reward no
    else if (p.kind === null && typeof hostKind === "function" && hostKind() === "android" && !p.have) { text = "Checking the device chip …"; sub = fees; }
    else if (p.have) { text = "No round reward on this phone"; sub = `${plainWhy(p.why)} ${fees}`; more = typeof Hub !== "undefined" && Hub.expert() && p.why ? `<small class="pl-tech">${esc(p.why)}</small>` : ""; }
    else { text = "No chip to verify here"; sub = fees; }
    return `<div class="hm-row pl-row"><span class="hm-mini ${p.own_place ? "s-on" : ""}">${ic(icon)}</span><span class="t"><b>${esc(text)}</b><small>${esc(sub)}</small>${more}</span></div>`;
  }
  window.plainWhy = plainWhy;

  const relayOld = PAGES.relay;
  if (relayOld) {
    PAGES.relay = function () {
      const html = relayOld.apply(this, arguments), i = html.indexOf("</section>");   // the end of the earnings card: the line sits inside it (0b7f)
      return i < 0 ? html : html.slice(0, i) + line() + html.slice(i);
    };
  }
  const refreshOld = window.refresh;
  if (typeof refreshOld === "function") {
    window.refresh = async function () {
      const r = await refreshOld.apply(this, arguments);
      try { ensure(); } catch (e) { /* the place is a bonus, never a blocker */ }
      return r;
    };
  }
  window.Place = { ensure, line, state: PL };
})();
