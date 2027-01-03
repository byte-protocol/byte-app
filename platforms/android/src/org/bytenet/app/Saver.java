package org.bytenet.app;

/** The app's battery saver (ui/power.js, task 5194): one flag the radios read. On = the Wi-Fi scan for BYTE hotspots runs
 *  every 30 s instead of 5 (HotspotManager.scan) and Bluetooth LE scans in low-power mode (BleLink). Nothing is switched off. */
final class Saver {
    static volatile boolean on;
    static final long SCAN_MS = 5000, SCAN_SAVER_MS = 30000;

    static long scanEvery() { return on ? SCAN_SAVER_MS : SCAN_MS; }

    private Saver() { }
}
