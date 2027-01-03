#!/bin/sh
# Builds the .deb package of the BYTE app (Ubuntu/Debian). Usage: sh deb-build.sh PATH/TO/byte-app [OUTPUT_DIR]
# postinst opens ufw/firewalld once (only 47471/udp and 47472/tcp, private networks only); prerm removes the rules again.
set -e
BIN="${1:?Path to the byte-app executable}"
OUT="${2:-.}"
HERE="$(cd "$(dirname "$0")" && pwd)"
# the one BYTE version (APP_VERSION_NAME in byte-mesh/mesh/update.py, e.g. 0.5); override: BYTE_MESH=<path to byte-mesh>
VERSION="$(sed -n 's/^APP_VERSION_NAME *= *"\(.*\)".*/\1/p' "${BYTE_MESH:-$HERE/../../../../byte-mesh}/mesh/update.py")"
[ -n "$VERSION" ] || { echo "APP_VERSION_NAME not found (set BYTE_MESH)"; exit 1; }
W="$(mktemp -d)"
P="$W/byte-app_${VERSION}_amd64"
mkdir -p "$P/DEBIAN" "$P/usr/bin" "$P/usr/lib/byte-app" "$P/usr/share/applications"
install -m 0755 "$BIN" "$P/usr/bin/byte-app"
install -m 0755 "$HERE/byte-firewall.sh" "$P/usr/lib/byte-app/byte-firewall.sh"
cat > "$P/usr/share/applications/byte-app.desktop" <<DESK
[Desktop Entry]
Type=Application
Name=BYTE
Comment=Not online. On BYTE.
Exec=/usr/bin/byte-app
Terminal=false
Categories=Network;
DESK
cat > "$P/DEBIAN/control" <<CTL
Package: byte-app
Version: $VERSION
Section: net
Priority: optional
Architecture: amd64
Depends: libwebkit2gtk-4.1-0, libgtk-3-0
Maintainer: BYTE
Description: BYTE app
 Chat and balance on the BYTE mesh. When installing, the package opens the two BYTE ports
 (47471/udp, 47472/tcp) in ufw or firewalld for private networks only.
CTL
cat > "$P/DEBIAN/postinst" <<'POST'
#!/bin/sh
set -e
if [ "$1" = configure ]; then
  mkdir -p /var/lib/byte
  if sh /usr/lib/byte-app/byte-firewall.sh on >/var/lib/byte/firewall.log 2>&1; then
    : > /var/lib/byte/firewall-ok
  else
    rm -f /var/lib/byte/firewall-ok
  fi
fi
exit 0
POST
cat > "$P/DEBIAN/prerm" <<'PRE'
#!/bin/sh
case "$1" in remove|purge) sh /usr/lib/byte-app/byte-firewall.sh off >/dev/null 2>&1 || true; rm -f /var/lib/byte/firewall-ok ;; esac
exit 0
PRE
chmod 0755 "$P/DEBIAN/postinst" "$P/DEBIAN/prerm"
dpkg-deb --build --root-owner-group "$P" "$OUT/byte-app_${VERSION}_amd64.deb" >/dev/null
echo "done: $OUT/byte-app_${VERSION}_amd64.deb"
rm -rf "$W"
