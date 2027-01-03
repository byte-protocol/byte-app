// Contact discovery as a process for a device without a UI (test PC/Laptop): talks to the local service
// (byte-app --service, /host/chat/*) and runs the same logic as the app (ui/numbers.js).
// Usage: node nr_node.js "<service url with ?t=...>" NAME "OWN NUMBER" "Name=Number;Name=Number" SECONDS
const { NrService } = require("../ui/numbers.js");
const [url, name, mine, bookText, secs] = process.argv.slice(2);
const base = url.split("/?t=")[0], headers = { Cookie: "byte_t=" + url.split("/?t=")[1] };
const call = async (p, d) => (await fetch(base + p, { method: d ? "POST" : "GET", headers, body: d ? JSON.stringify(d) : undefined })).json();
const events = [];
(async () => {
  const d = new NrService({
    home: "US", name,
    nearby: () => call("/host/chat/nearby"),
    send: (to, m) => call("/host/chat/send", { to, m }),
    createContact: (adr, n) => {
      events.push({ contact: n, adr: adr.slice(0, 8) });
      call("/host/chat/send", { to: adr, m: { text: `Hello ${n}, this is ${name}. We are connected through the phone number.` } });
    },
    hit: (b) => events.push({ hit: b.name }),
  });
  await d.optIn(mine);
  await d.loadBook(bookText.split(";").filter(Boolean).map((x) => { const [n, nr] = x.split("="); return { name: n, number: nr }; }));
  const end = Date.now() + (+secs) * 1000; let t0 = 0;
  while (Date.now() < end) {
    if (Date.now() - t0 > 6000) { t0 = Date.now(); await d.reconcile(); }
    for (const x of await call("/host/chat/inbox")) if (!(await d.incoming(x))) events.push({ chat: x.m.text, from: x.name });
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.log(JSON.stringify({ device: name, book: d.z.book.map((b) => [b.name, b.status]), requests: d.z.requests, events }));
})();
