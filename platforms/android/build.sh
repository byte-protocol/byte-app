#!/bin/sh
# Builds the BYTE app as an APK without Gradle (aapt2, javac, d8, apksigner), like the measurement app.
# Output: build/byte-app-unsigned.apk (aligned, BEFORE the app signature: the file every rebuilder compares, docs/UPDATE.md)
#         build/byte-app.apk (signed with YOUR app key; Android forces one signing key per app id)
# Reproducible (task b278): every zip entry carries SOURCE_DATE_EPOCH (the newest commit time of byte-app and byte-mesh,
# tools/build_id.py --epoch, or the env), the build id's date is that day, so two machines get the same unsigned APK.
# Own publisher: BYTE_APP_ID=<your app id> (default org.bytenet.app; another id = another app on the phone, installable
# next to the first), BYTE_KEYSTORE / BYTE_KS_PASS / BYTE_KS_ALIAS (default the local debug keystore), BYTE_LINEAGE =
# a signing lineage from `apksigner rotate` when you hand your app id over to a new key.
# BYTE_FLAVOR=full|core|app (0.98, owner 22.12.2026 15:21: ONE standard app with everything built in): full (default) = the
# BYTE app with the node inside, id org.bytenet.app; core = the same APK as the small Core Wallet interface only; app = an
# interface without a node on top of a core next to it (id org.bytenet.byteapp, a sample of what a foreign app can do).
# See Flavor.java and docs/CORE-WALLET.md.
set -e
W=${ANDROID_TOOLS:?set ANDROID_TOOLS to the folder that contains jdk-17 and sdk}
export JAVA_HOME="$W/jdk-17.0.20.1+1"; export PATH="$JAVA_HOME/bin:$PATH"
cd "$(dirname "$0")"
# versionName = APP_VERSION_NAME of the node (byte-mesh/mesh/update.py, e.g. "0.5"), versionCode = major*1000+minor (5; 0.100 -> 100, 1.0 -> 1000, task 1999);
# override: BYTE_MESH=<path to byte-mesh>
MESH=${BYTE_MESH:-../../../byte-mesh}
UPDATE_PY=$MESH/mesh/update.py
VN=$(sed -n 's/^APP_VERSION_NAME *= *"\([0-9][0-9]*\.[0-9][0-9]*\)".*/\1/p' "$UPDATE_PY")
[ -n "$VN" ] || { echo "APP_VERSION_NAME not found in $UPDATE_PY (set BYTE_MESH)"; exit 1; }
VC=$(( ${VN%%.*} * 1000 + ${VN#*.} ))
: "${SOURCE_DATE_EPOCH:=$(python ../../tools/build_id.py --mesh "$MESH" --epoch)}"
export SOURCE_DATE_EPOCH
# One APK from one source (owner 22.12.2026 15:21, variant A; Flavor.java): BYTE_FLAVOR=full (default) = the BYTE app, the
# node, the ways, the chip place and the whole interface under the id org.bytenet.app (the id the chip place counts for,
# mesh/attest.py). The two flavors of 0.93-0.97 stay as options for other publishers: core = the same APK with the small
# Core Wallet interface; app = an interface without a node (id org.bytenet.byteapp) that pairs with a core next to it.
FLAVOR=${BYTE_FLAVOR:-full}
case "$FLAVOR" in full) DEF_ID=org.bytenet.app; LABEL="BYTE";; core) DEF_ID=org.bytenet.app; LABEL="BYTE Core";; app) DEF_ID=org.bytenet.byteapp; LABEL="BYTE";; *) echo "BYTE_FLAVOR must be full, core or app"; exit 1;; esac
APP_ID=${BYTE_APP_ID:-$DEF_ID}
KS=${BYTE_KEYSTORE:-$HOME/.android/debug.keystore}
KS_PASS=${BYTE_KS_PASS:-pass:android}
echo "version $VN, versionCode $VC (from $UPDATE_PY), flavor $FLAVOR, app id $APP_ID, SOURCE_DATE_EPOCH $SOURCE_DATE_EPOCH"
BT=$W/sdk/build-tools/35.0.0
JAR=$W/sdk/platforms/android-34/android.jar
rm -rf build && mkdir -p build/classes build/dex build/assets build/lib
cp -r ../../ui build/assets/ui
# build id «Version 0.6 · build <byte-app>/<byte-mesh> · <date>» for Settings (window.BYTE_BUILD, tools/build_id.py)
python ../../tools/build_id.py --mesh "$MESH" --js build/assets/ui/build.js --json build/node-build.json
# the flavor for the interface (ui/flavor.js) and for a renamed core build (Flavor.java reads the same file)
printf 'window.BYTE_FLAVOR="%s";
' "$FLAVOR" > build/assets/ui/build-flavor.js
# the manifest of this flavor: label; the core owns the VPN service and the own-devices link, the app the contact link
sed -e "s/android:label=\"BYTE\"/android:label=\"$LABEL\"/" AndroidManifest.xml > build/AndroidManifest.xml
if [ "$FLAVOR" = "core" ]; then
  sed -i '/android:scheme="byte" android:host="add"/d' build/AndroidManifest.xml
elif [ "$FLAVOR" = "app" ]; then
  sed -i '/android:scheme="byte" android:host="own"/d; /<service android:name=".NodeService"/d; /<service android:name=".NodeServiceRelay"/d; /<service android:name=".NodeKeeper"/d; /FOREGROUND_SERVICE_DATA_SYNC/d; /REQUEST_IGNORE_BATTERY_OPTIMIZATIONS/d; /RECEIVE_BOOT_COMPLETED/d; /<service android:name=".ByteVpnService"/,/<\/service>/d' build/AndroidManifest.xml
fi
if [ "$FLAVOR" != "app" ]; then
  # the node inside the core: Python for Android, the node code and the network key (node_runtime.py, started by NodeRunner.java)
  python node_runtime.py --tools "$W" --mesh "$MESH" --out build --build-json build/node-build.json
fi
# every file that goes into the APK carries the commit time, never the time of the checkout (aapt2 keeps file times)
find build/assets build/AndroidManifest.xml res -type f -exec touch -d "@$SOURCE_DATE_EPOCH" {} +
"$BT/aapt2.exe" compile --dir res -o build/res.zip
RENAME=""; [ "$APP_ID" = "org.bytenet.app" ] || RENAME="--rename-manifest-package $APP_ID"
"$BT/aapt2.exe" link -o build/raw.apk --manifest build/AndroidManifest.xml -I "$JAR" -R build/res.zip -A build/assets --auto-add-overlay --version-code "$VC" --version-name "$VN" $RENAME
javac --release 11 -cp "$JAR" -encoding UTF-8 -nowarn -d build/classes $(find src -name '*.java' | sort)
"$BT/d8.bat" --lib "$JAR" --min-api 28 --output build/dex $(find build/classes -name '*.class' | sort)
cp build/raw.apk build/unsigned.apk
python - <<'EOF'
import os, pathlib, time, zipfile
t = time.gmtime(max(int(os.environ.get("SOURCE_DATE_EPOCH", "0") or 0), 315532800))[:6]
def put(z, name, data):
    i = zipfile.ZipInfo(name, t); i.compress_type = zipfile.ZIP_DEFLATED; i.external_attr = 0o644 << 16; z.writestr(i, data)
z = zipfile.ZipFile('build/unsigned.apk', 'a', zipfile.ZIP_DEFLATED)
put(z, 'classes.dex', pathlib.Path('build/dex/classes.dex').read_bytes())
for p in sorted(pathlib.Path('build/lib').rglob('*.so')):
    put(z, p.relative_to('build').as_posix(), p.read_bytes())
z.close()
EOF
"$BT/zipalign.exe" -f 4 build/unsigned.apk build/aligned.apk
cp build/aligned.apk build/byte-app-unsigned.apk
ALIAS=""; [ -z "$BYTE_KS_ALIAS" ] || ALIAS="--ks-key-alias $BYTE_KS_ALIAS"
LINEAGE=""; [ -z "$BYTE_LINEAGE" ] || LINEAGE="--lineage $BYTE_LINEAGE"
"$BT/apksigner.bat" sign --ks "$KS" --ks-pass "$KS_PASS" $ALIAS $LINEAGE --out build/byte-app.apk build/aligned.apk
python -c "import hashlib,sys; [print(hashlib.sha256(open(f,'rb').read()).hexdigest(), f) for f in sys.argv[1:]]" build/byte-app-unsigned.apk build/byte-app.apk | tee build/SHA256SUMS
echo "done: build/byte-app.apk (signed), build/byte-app-unsigned.apk (what rebuilders compare)"
