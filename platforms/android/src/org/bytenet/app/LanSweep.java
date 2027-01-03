package org.bytenet.app;

/**
 * Which own networks the chat may knock on address by address (ChatService.localNetwork). Plain Java, no Android classes,
 * so tools/chat_sweep_test.py compiles and checks it with the JDK alone.
 *
 * Only a real LAN (Wi-Fi, a hotspot, a Wi-Fi Direct group, a cable) has neighbours on the other 253 addresses of its /24.
 * The phone's mobile data (rmnet*, ccmni*, ...) is a carrier link: every knock leaves as paid data and nobody answers, and a
 * VPN / tunnel (tun0, wg0, ppp0) carries it over the same mobile data to a hub that drops it. Before 0.198 the chat knocked
 * on all of them every 15 s: the phone B (two ccmni links, Android's netstats) sent 41.7 MB each 2 hours over mobile data and
 * received 0.4 MB (about 500 MB a day), the phone F 81 MB in a day and a half (release watch run 28, 1.1.2027).
 */
final class LanSweep {
    private LanSweep() { }

    /** Mobile data interfaces (Qualcomm, MediaTek, USB modems, 464xlat) and tunnels, like mesh/nearby.py CELL_IFACES and TUNNEL_IFACES. */
    static final String[] NOT_LAN = {"rmnet", "ccmni", "wwan", "clat", "pdp", "v4-rmnet", "dummy",
            "tun", "tap", "wg", "ppp", "ipsec", "vpn", "zt", "tailscale", "nordlynx", "proton", "wintun"};

    /** May the chat knock on the other addresses of this interface's /24? prefix: the address's prefix length. */
    static boolean sweepable(String name, int prefix, boolean pointToPoint) {
        if (pointToPoint || prefix >= 31) return false;   // a /32 tunnel address or a point-to-point link has no neighbours
        String n = name == null ? "" : name.toLowerCase(java.util.Locale.ROOT);
        for (String p : NOT_LAN) if (n.startsWith(p)) return false;
        return true;
    }
}
