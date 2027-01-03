# Whole device over BYTE

## Android

On Android the node runs beside the app (for example in Termux) and cannot open a network adapter. The app is
the node's helper (`AppHelper` in byte-mesh `mesh/whole_device.py`): it reads the node's wish and holds the VPN.

### What is done

- `WholeDeviceWatch.java`: while the app runs, polls `GET /api/whole_device` (signed, `NodeAuth`, 127.0.0.1:8480)
 every 1.5 s. When `helper_wish.on` shows up with a new `t`, it starts `ByteVpnService`. On first use it shows
 Android's VPN consent (`VpnService.prepare`, from `MainActivity`, `onActivityResult` hook). Each wish is acted on
 only once, so a switch-off by the service itself is not undone by the next poll. If consent is denied, or the app
 is not open, it reports `phase: off` with the reason. It waits until 4 s after the switch-on before sending, because
 the node ignores an "off" earlier than that.
- `ByteVpnService.java`: TUN 10.0.0.33/24, routes 0.0.0.0/0 and ::/0 (IPv6 goes into the TUN and is dropped there,
 so it cannot leak), DNS 10.0.0.1, MTU 1500, blocking fd. The BYTE app itself, `com.termux` and `org.bytenet.mesh`
 are excluded with `addDisallowedApplication`, so the node keeps its own links. This replaces the bypass routes;
 `helper_wish.bypass` is not used on Android. Every second it reads the wish and reports
 `{"helper": {"phase", "reason", "adapter": "tun", "error"}}`. It closes itself when:
 - the wish goes off ("switched off");
 - the node stops answering for 15 s;
 - the switch is not confirmed within `confirm_s` ("not confirmed within N s");
 - Android revokes the VPN;
 - the tunnel ends.
 While on, a notification «Whole device over BYTE · gateway X» has a «Switch off» action, which POSTs
 `{"mode":"app"}` and closes the VPN at once. The service is put in the foreground (`systemExempted`, Android 14)
 where Android allows it, otherwise a plain notification is posted.
- `TunBridge.java` + `Packets.java`: a user-space TCP/IP bridge in pure Java (no NDK, no tun2socks).
 - TCP: each flow sends SYN, then the bridge does a SOCKS5 CONNECT to the node, then answers with SYN-ACK (MSS
 1460), or with RST when the node refuses.
 - Data: only in-order data is taken. A gap or a retransmission gets a duplicate ACK.
 - Window: each flow has a 64 KB receive window. The bridge never sends more than the app's window, and no window
 scaling is used.
 - Close: FIN and RST work both ways.
 - No retransmission, because the TUN is lossless.
 - Limits: at most 512 flows. Idle flows are reset after 10 min (connecting or half-closed flows after 60 s).
 - DNS: UDP/53 goes as TCP (2-byte length prefix) through SOCKS to 1.1.1.. The answer goes back as UDP from
 the address that was asked. Up to 16 queries run in parallel.
 - Everything else is dropped: other UDP (QUIC falls back to TCP), ICMP, IPv6 and fragments.
- Manifest: the service with `BIND_VPN_SERVICE`, plus `FOREGROUND_SERVICE` and
 `FOREGROUND_SERVICE_SYSTEM_EXEMPTED`.

### What is tested (JVM, no phone)

`platforms/android/test/run.sh` (needs `ANDROID_TOOLS`) runs 36 checks with `TunBridgeTest.java` against a fake
SOCKS5 server on localhost. They cover:
- Checksums: the RFC example header b861, odd lengths, and a corrupted packet being rejected.
- Packet builder and parser: TCP and UDP round trips, the MSS option, sequence wrap-around.
- Dropping: IPv6, fragments and non-DNS UDP are dropped.
- TCP connection: handshake, CONNECT to the right target, echo both ways, duplicate and out-of-order segments, then
 FIN both ways and flow removal.
- Refused and unknown flows: a refused CONNECT gets a RST that acks the SYN; an unknown flow gets a RST.
- Large transfer: a 200 000-byte download through an app window of 8000 bytes arrives complete and in order. It
 never exceeds the window or the MSS, and ends with a FIN.
- DNS: a query goes over TCP to 1.1.1. and the reply comes back as UDP.

The APK builds with `build.sh` (javac, d8, signed with the debug key, zipalign checked).

### What the real device test still needs

- The consent dialog appears on first switch-on, and the key icon shows.
- `adb shell dumpsys connectivity` shows the routes 0.0.0.0/0 and ::/0 on tun0.
- Termux and the BYTE app are outside the VPN, and the node's links keep working.
- Browsing works (Chrome, an app using HTTPS). DNS resolves via 1.1.1.1 over BYTE. QUIC and IPv6 fall back to TCP
 over IPv4 without long delays. Dropped IPv6 SYNs are not answered with a RST yet, so there is a short happy-eyeballs
 wait.
- Leak check: with Wi-Fi/cellular on, nothing goes out directly except from the excluded apps (`tcpdump` on the
 gateway side, or a "what is my IP" page shows the gateway).
- Lease: kill Termux, and the VPN must close within ~15 s. Do not confirm, and it must close after `confirm_s`.
 «Switch off» in the notification. Revoke in the Android settings.
- Background start: if the node switches on while the app is in the background, Android may refuse `startService`.
 The watch then reports off with "open the BYTE app …".
- Android 14: check whether `startForeground(systemExempted)` is accepted. Otherwise the plain notification is used,
 and it can be swiped away.
- Throughput and CPU with many flows. Each flow uses 2 threads, up to 512 flows.
- Upload larger than 64 KB while the window is full. This is covered by the code path (partial take, window update)
 but not yet by a test.

### Real test (phone A, 2026-12-12)

Node inside the app (BYTE 0.8, `NodeRunner` sets `platform: android`), gateway a test node on the PC over USB cable,
the phone without own internet. VPN up within 2 s (status bar «VPN», tun0 10.0.0.33/24, other apps' traffic on tun0),
example.com 200 in 0.8-1.2 s, 2 MB at 4.3 Mbit/s, 5 MB at 3.6 Mbit/s, 128 MB of the phone's apps over 8 min. Not
confirmed: off after 61 s and the node's wish goes off too; off by hand 0.6 s; Automatic over the cable switched the
whole device on after about 6 s. Fixed on the way: the slider row needs no CSS `:has` and the strip no `color-mix`
(the MIUI 12.5 WebView knows neither). Open: consent dialog by hand (the test used `appops set ... ACTIVATE_VPN allow`,
reset to default afterwards), a leak check on a phone with its own internet, Android 14, a 10 MB download that ended
the adb session.
