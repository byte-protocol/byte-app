// BYTE app · contacts through phone numbers (voluntary, opt-in). See docs/CONTACTS-PHONE.md.
// Method: phone numbers never leave the device. Every number becomes a "mark" (PBKDF2-SHA256, 120,000 rounds,
// fixed pepper). Only a bucket is asked for (the first 12 bits of the mark = 4096 buckets, k-anonymity), only devices
// that agreed themselves answer, with a proof HMAC(mark, question nonce) instead of the mark itself,
// and at most 8 questions per minute and asker. The messages travel in the existing end-to-end chat.
"use strict";

const NR_PEPPER = "byte-number-v1|2026";
const NR_ROUNDS = 120000;
const NR_BUCKET_BITS = 12;
const NR_QUESTIONS_PER_MINUTE = 8;
const NR_MAX_BUCKETS = 64;
// Invitation link: placeholder until there is a public BYTE page
const INVITE_LINK = "https://byte.example/invite";
const INVITE_TEXT = "Someone tried to reach you through BYTE. BYTE is a private network without an account: ";

const nrHex = (b) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const nrSubtle = () => (typeof crypto !== "undefined" && crypto.subtle) || require("crypto").webcrypto.subtle;
const nrRandom = () => nrHex((typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : require("crypto").webcrypto).getRandomValues(new Uint8Array(12)));

const NrCore = {
  // Number -> "+1415..." (E.164). National numbers (0...) belong to the home country. Unusable -> null
  e164(number, home) {
    let n = String(number || "").replace(/[\s()./-]/g, "");
    if (n.startsWith("00")) n = "+" + n.slice(2);
    if (n.startsWith("+")) return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
    const l = (typeof COUNTRIES !== "undefined" ? COUNTRIES : require("./phone.js").COUNTRIES).find((x) => x[0] === home);   // no home country: only full +numbers
    if (l && l[2] === "1" && /^1?[2-9]\d{9}$/.test(n)) return "+1" + n.slice(-10);   // North American numbers have no trunk 0
    if (!l || !/^0[1-9]\d{6,12}$/.test(n)) return null;
    return "+" + l[2] + n.slice(1);
  },
  async mark(e164) {
    const s = nrSubtle(); const te = new TextEncoder();
    const k = await s.importKey("raw", te.encode(e164), "PBKDF2", false, ["deriveBits"]);
    return nrHex(await s.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: te.encode(NR_PEPPER), iterations: NR_ROUNDS }, k, 256));
  },
  bucket(mark) { return mark.slice(0, NR_BUCKET_BITS / 4); },
  async proof(mark, nonce) {
    const s = nrSubtle(); const te = new TextEncoder();
    const k = await s.importKey("raw", te.encode(mark), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return nrHex(await s.sign("HMAC", k, te.encode(nonce)));
  },
  invitation(link) { return INVITE_TEXT + (link || INVITE_LINK); },
};

// State per device: {on, mine: mark|null, book: [{name, number, e164, mark, status}], requests: [...]}
class NrService {
  // host: {send(to, m) -> Promise, nearby() -> Promise<[{adr,name}]>, save(state), name, home, createContact(adr, name)}
  constructor(host, state) {
    this.h = host; this.z = Object.assign({ on: false, mine: null, book: [], requests: [], smsConfirmed: false }, state || {});
    this.questions = {}; this.times = {};
  }
  save() { if (this.h.save) this.h.save(this.z); }

  async optIn(ownNumber) {
    const e = NrCore.e164(ownNumber, this.h.home);
    if (!e) return { ok: false, text: "This number is not valid" };
    this.z.on = true; this.z.mine = await NrCore.mark(e); this.save();
    return { ok: true };
  }
  optOut() { this.z.on = false; this.z.mine = null; this.save(); }

  // Read the address book: [{name, number}] -> marks (only on this device)
  async loadBook(list) {
    const old = new Map(this.z.book.map((b) => [b.e164, b]));
    const fresh = [];
    for (const p of list) {
      const e = NrCore.e164(p.number, this.h.home);
      if (!e) continue;
      const before = old.get(e);
      fresh.push(before ? Object.assign(before, { name: p.name }) : { name: p.name, number: p.number, e164: e, mark: await NrCore.mark(e), status: "open" });
    }
    this.z.book = fresh; this.save();
    return fresh.length;
  }

  // Ask neighbors whether they have a number from the address book. Returns the number of those asked.
  async reconcile() {
    if (!this.z.on) return 0;
    const open = this.z.book.filter((b) => b.status !== "byte");
    if (!open.length) return 0;
    const buckets = [...new Set(open.map((b) => NrCore.bucket(b.mark)))].slice(0, NR_MAX_BUCKETS);
    const nearby = (await this.h.nearby()) || [];
    const nonce = nrRandom();
    this.questions[nonce] = { buckets, time: Date.now() };
    for (const n of nearby) await this.h.send(n.adr, { type: "nr-question", nonce, buckets });
    return nearby.length;
  }

  // Process an incoming message. Returns true if it belongs to this service (do not show in chat).
  async incoming(x) {
    const m = x.m || {}; const from = x.from;
    if (typeof m.type !== "string" || !m.type.startsWith("nr-")) return false;
    if (m.type === "nr-question") {
      if (!this.z.on || !this.z.mine) return true;                            // without consent the device never answers
      if (!this.allowed(from)) return true;                                   // rate limit
      if (!Array.isArray(m.buckets) || m.buckets.length > NR_MAX_BUCKETS || typeof m.nonce !== "string" || m.nonce.length > 64) return true;
      if (m.buckets.includes(NrCore.bucket(this.z.mine)))
        await this.h.send(from, { type: "nr-answer", nonce: m.nonce, proof: await NrCore.proof(this.z.mine, m.nonce), name: this.h.name });
    } else if (m.type === "nr-answer") {
      const f = this.questions[m.nonce]; if (!f) return true;
      for (const b of this.z.book) {
        if (!f.buckets.includes(NrCore.bucket(b.mark)) || b.status === "byte") continue;
        if (await NrCore.proof(b.mark, m.nonce) === m.proof) {
          Object.assign(b, { status: "byte", adr: from, bname: String(m.name || "").slice(0, 40) });
          this.save();
          // The other side may know my number too -> connect (it decides whether automatically)
          const nonce = nrRandom();
          await this.h.send(from, { type: "nr-connect", nonce, proof: this.z.mine ? await NrCore.proof(this.z.mine, nonce) : "", name: this.h.name });
          if (this.h.hit) this.h.hit(b);
        }
      }
    } else if (m.type === "nr-connect") {
      if (!this.z.on) return true;
      let mutual = false;
      if (m.proof && typeof m.nonce === "string") for (const b of this.z.book) if (await NrCore.proof(b.mark, m.nonce) === m.proof) { mutual = true; Object.assign(b, { status: "byte", adr: from }); }
      const name = String(m.name || "Unknown").slice(0, 40);
      if (mutual) { this.h.createContact(from, name); await this.h.send(from, { type: "nr-ok", name: this.h.name }); }
      else if (!this.z.requests.some((a) => a.adr === from)) this.z.requests.push({ adr: from, name });
      this.save();
    } else if (m.type === "nr-ok") {
      this.h.createContact(from, String(m.name || "Contact").slice(0, 40));
    }
    return true;
  }
  allowed(from) {
    const t = Date.now(); const l = (this.times[from] = (this.times[from] || []).filter((z) => t - z < 60000));
    if (l.length >= NR_QUESTIONS_PER_MINUTE) return false;
    l.push(t); return true;
  }
  async accept(adr) {
    const a = this.z.requests.find((q) => q.adr === adr); if (!a) return;
    this.z.requests = this.z.requests.filter((q) => q.adr !== adr); this.save();
    this.h.createContact(adr, a.name); await this.h.send(adr, { type: "nr-ok", name: this.h.name });
  }
  decline(adr) { this.z.requests = this.z.requests.filter((q) => q.adr !== adr); this.save(); }

  // Invitation: only with a one-time explicit confirmation, only if the cost protection allows the number.
  // sms(number, text, dryRun) returns {ok, text}; dryRun=true sends nothing.
  async invite(b, sms, settings, dryRun) {
    const allowed = typeof phoneAllowed === "function" ? phoneAllowed : require("./phone.js").phoneAllowed;   // cost protection always applies
    const t = allowed(b.e164, settings, this.h.home);
    if (!t.ok) return { ok: false, text: t.reason };
    if (!this.z.smsConfirmed) return { ok: false, needs: "confirmation" };
    const r = await sms(b.e164, NrCore.invitation(), !!dryRun);
    if (r && r.ok && !dryRun) { b.status = "invited"; b.invited = Date.now(); this.save(); }
    return r || { ok: false, text: "This device cannot send SMS" };
  }
  allowSms() { this.z.smsConfirmed = true; this.save(); }
}

if (typeof window !== "undefined") Object.assign(window, { NrCore, NrService });
if (typeof module !== "undefined") module.exports = { NrCore, NrService };
