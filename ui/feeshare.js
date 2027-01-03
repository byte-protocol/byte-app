// Fees flow back to the network (owner 1.1.2027 15:54, task a9ed): «when somebody buys something, everybody else earns
// with it, it is shared out to the whole network». What the node really does (byte-mesh mesh/names.py FEE_TO, mesh/reward.py
// since 0.71): a name fee (claim or renewal) goes to nobody's account; the first round after its certificate's epoch pays
// it out to everyone who works in that round (relays by their work, stakers by their stake). Relay fees, friend request
// fees and visitor prices go straight to the device that carried, received or hosted: they are no network fee.
// One place for the words, so Earnings, History, the Explorer and the name page say the same (and a redesign can reuse it).
(function () {
  const FS = {
    NEW: "New BYTE",                                   // the issuance of the round: minted by the network rule
    FROM_FEES: "From network fees",                    // the part of a round reward that fees of others paid
    NAME_FEES: "Name fees shared with everyone",
    BUY: "Your fee is shared with everyone who runs BYTE in the next round",
    HOW: "When somebody buys or renews a name, nobody keeps the fee: the next round shares it out to everyone who runs BYTE.",
  };
  // «2 names bought · 1 renewed» from the round event's fee_from (byte-mesh rounds._fee_from); "" when the node does not tell
  FS.fromText = (f) => {
    if (!f || typeof f !== "object") return "";
    const n = (k, one, many) => (f[k] ? `${f[k]} ${f[k] === 1 ? one : many}` : "");
    return [n("claims", "name bought", "names bought"), n("renewals", "name renewed", "names renewed")].filter(Boolean).join(" · ");
  };
  // the rows of a round in the Explorer's sheet: New BYTE, the fee pot and where it came from
  FS.roundRows = (ev, amt, esc) => {
    if (!ev || ev.type !== "round" || ev.issuance == null) return [];
    const fees = ev.fees && ev.fees !== "0" ? ev.fees : null;
    const rows = [[FS.NEW, amt(ev.issuance) + " · made by the network rule this round"],
      ["Fee pot", fees ? amt(fees) + " · shared with everyone who worked in this round" : "none · nobody bought a name for this round"]];
    const f = ev.fee_from;
    if (fees && f) {
      const names = (f.names || []).map((x) => `${esc(x.name)} ${amt(x.amount)}${x.op === "renew" ? " (renewed)" : ""}`).join(", ");
      const other = f.other && f.other !== "0" ? ` · ${amt(f.other)} from fees this device has not seen yet` : "";
      rows.push(["Where from", `${esc(FS.fromText(f) || "name fees")}${names ? ": " + names : ""}${other}`]);
    }
    return rows;
  };
  window.FeeShare = FS;
})();
