/* Ed25519 (RFC 8032) for browsers without Ed25519 in WebCrypto (iOS before 17, WebKit test builds).
   Only used when crypto.subtle cannot import an Ed25519 key; SHA-512 still comes from WebCrypto.
   Signatures are deterministic, so they match the native ones byte for byte (checked in tools/web_test.py). */
"use strict";
const Ed25519 = (() => {
  const P = 2n ** 255n - 19n;
  const N = 2n ** 252n + 27742317777372353535851937790883648493n;
  const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
  const pow = (b, e, m = P) => { let r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
  const inv = (x) => pow(x, P - 2n);
  const D = mod(-121665n * inv(121666n));
  const D2 = mod(2n * D);
  const G = [15112221349535400772501151409588531511454012693041857206046113283949847762202n,
             46316835694926478169428394003475163141307993866256225615783033603165251855960n];
  const ext = ([x, y]) => [x, y, 1n, mod(x * y)];
  function add([X1, Y1, Z1, T1], [X2, Y2, Z2, T2]) {          // complete addition, a = -1 (extended coordinates)
    const A = mod((Y1 - X1) * (Y2 - X2)), B = mod((Y1 + X1) * (Y2 + X2)), C = mod(T1 * D2 * T2), Dd = mod(Z1 * 2n * Z2);
    const E = B - A, F = Dd - C, Gg = Dd + C, H = B + A;
    return [mod(E * F), mod(Gg * H), mod(F * Gg), mod(E * H)];
  }
  function mul(pt, k) {
    let r = [0n, 1n, 1n, 0n], q = pt;
    while (k > 0n) { if (k & 1n) r = add(r, q); q = add(q, q); k >>= 1n; }
    return r;
  }
  function encode([X, Y, Z]) {
    const zi = inv(Z), x = mod(X * zi), y = mod(Y * zi);
    const out = le(y, 32);
    if (x & 1n) out[31] |= 0x80;
    return out;
  }
  const le = (n, len) => { const b = new Uint8Array(len); for (let i = 0; i < len; i++) { b[i] = Number(n & 255n); n >>= 8n; } return b; };
  const num = (b) => { let n = 0n; for (let i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i]); return n; };
  const cat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
  const sha512 = async (...a) => new Uint8Array(await crypto.subtle.digest("SHA-512", cat(...a)));
  async function expand(seed) {
    const h = await sha512(seed), a = h.slice(0, 32);
    a[0] &= 248; a[31] &= 127; a[31] |= 64;
    const s = num(a);
    return { s, prefix: h.slice(32), pub: encode(mul(ext(G), s)) };
  }
  return {
    async publicKey(seed) { return (await expand(seed)).pub; },
    async sign(seed, msg) {
      const { s, prefix, pub } = await expand(seed);
      const r = mod(num(await sha512(prefix, msg)), N);
      const R = encode(mul(ext(G), r));
      const k = mod(num(await sha512(R, pub, msg)), N);
      return cat(R, le(mod(r + k * s, N), 32));
    },
  };
})();
