#!/bin/sh
# JVM test of the whole-device tunnel (Packets + TunBridge) without a phone. Needs ANDROID_TOOLS (folder with jdk-17).
set -e
W=${ANDROID_TOOLS:?set ANDROID_TOOLS to the folder that contains jdk-17 and sdk}
export JAVA_HOME="$W/jdk-17.0.20.1+1"; export PATH="$JAVA_HOME/bin:$PATH"
cd "$(dirname "$0")/.."
rm -rf build/test && mkdir -p build/test
javac --release 11 -encoding UTF-8 -d build/test src/org/bytenet/app/Packets.java src/org/bytenet/app/TunBridge.java test/TunBridgeTest.java
java -cp build/test org.bytenet.app.TunBridgeTest
