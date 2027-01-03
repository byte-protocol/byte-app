# Setup and self-test (first start without manual work)

Goal: nobody has to look for firewall settings or permissions.

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned (idea only); legend in the [README](../README.md#status-levels).*

**Level:** 🔧 in development for all three rows (Windows, Linux, Android): the code and the test script `tools/connection_test.py` exist, but there is no recorded run for every platform. 💡 planned: a fixed, root-owned installer path (see the security review).


| Platform | What happens on first start | Code |
|---|---|---|
| Windows | The app asks once (UAC) and creates a rule only for `byte-app.exe`: inbound, private and domain networks, name "BYTE app". Old rules of the program (including "Block" from the Windows dialog) are replaced. Remove: `byte-app.exe --remove` (started elevated). | `desktop/src/setup.rs` |
| Linux | App or `.deb` detects ufw/firewalld and opens only 47471/udp and 47472/tcp for 10/8, 172.16/12, 192.168/16, 169.254/16 (sudo without password, otherwise pkexec). `.deb`: postinst opens, prerm removes. Build: `sh desktop/linux/deb-build.sh PROGRAM [FOLDER]`. | `desktop/linux/byte-firewall.sh`, `deb-build.sh` |
| Android | On first start at most one designed dialog (since 0.145 only notifications, Android 13+). Every other permission is asked **just in time** where it is used (owner 30.12.2026): the Wi-Fi scan permission when the BYTE hotspot is switched on or Search is tapped (`Connection.askScan`), Bluetooth at its first use, the microphone with Sound. The scan permission carries the name the phone's own settings use: «Nearby devices» from Android 13, «Location» on Android 12 and older (`Connection.scanTitle`). Missing, BYTE runs quietly over the other ways: no start-page warning, no Repair reason, only a short hint at the hotspot (`HotspotManager` reason) and an information line in the expert check list. The auto-connect (every 30 s) scans without any prompt (`hotspotScan`); 0.144 asked on every round, and on a phone where the permission was denied for good the app paused and resumed every 30 s (Phone C, Android 11). If Android refuses further questions, a tap on exactly that feature opens the app settings. | `android/.../Connection.java`, `HotspotManager.java`, `ui/connect.js`, `ui/connection.js`; `python tools/permission_jit_test.py` |

Updates on Android and the node setting `update_platform: "android"`: see [UPDATE.md](UPDATE.md).

## Without open ports

`chat.rs` and `ChatService.java` knock individually at all addresses of the own networks every 15 s (UDP, same port).
The neighbor's answer passes through every stateful firewall as the counterpart of the own packet; after that the
device connects outbound and collects its letters. Broadcast additionally goes to the broadcast address of every interface (several
network cards, hotspot, VPN). If both sides are closed, third parties carry the letters (store and forward). Sound/Bluetooth as a
fallback route lies outside the app (`byte-routes`), the app does not show it yet.

## Self-test and "Repair"

`/host/connection` (desktop) or `BYTEHost.connection` (Android) returns `status` (good, restricted, problem, searching),
plain-language points and what is missing. The UI shows them in Settings and, when something is wrong, as a note at the top of
the start page with a "Repair" button (`/host/repair` or `BYTEHost.repair` runs the setup again).
On Android a missing permission is never a reason for that note (0.145): it is asked where it is used, see the table above.
Test: `tools/connection_test.py` (PC <-> the laptop, normal and with a blocked inbound port).

**Build rule (11.12.2026):** the laptop is never used to build (cargo made it crash). Build Linux on the PC with `python tools/build_linux_docker.py` (Docker, Ubuntu 22.04) and only copy the finished `byte-app` to the laptop.
