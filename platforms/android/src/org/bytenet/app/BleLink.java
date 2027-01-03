package org.bytenet.app;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattServer;
import android.bluetooth.BluetoothGattServerCallback;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.os.ParcelUuid;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * Bluetooth Low Energy as a route for chat, without Wi-Fi, internet or pairing.
 *
 * Every device advertises the BYTE service and scans for it. To talk, the caller connects to the GATT server of the other
 * device and writes ONE request line into the RX characteristic; the reply line comes back as notifications on TX. That is
 * the same request/reply as over TCP (ChatService.handleLine), only cut into pieces by BleFrame. The letters themselves stay
 * sealed end to end (X25519 + ChaCha20-Poly1305), so Bluetooth only carries ciphertext.
 *
 * BleLink never asks for permissions itself: Connection.java asks the first time Bluetooth is used.
 */
final class BleLink implements BleTransport {
    static final UUID SERVICE = UUID.fromString("5e1b7e00-0001-4b17-a1c3-b17e00000001");
    static final UUID RX = UUID.fromString("5e1b7e00-0002-4b17-a1c3-b17e00000001");   // the caller writes the request
    static final UUID TX = UUID.fromString("5e1b7e00-0003-4b17-a1c3-b17e00000001");   // the answering device notifies the reply
    static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    static final int WANT_MTU = 247;

    /** Answers a request line (ChatService.handleBluetooth); address = the Bluetooth address of the asking device. */
    interface Handler { String handle(String address, String request); }

    /** One BleLink per app process: a new Activity (rotation, back from the background) must not open a second GATT server
     *  and a second advertisement next to the first one. */
    private static BleLink shared;

    static synchronized BleLink shared(Context ctx, Handler handler) {
        if (shared == null) shared = new BleLink(ctx, handler);
        return shared;
    }

    private final Context ctx;
    private final Handler handler;
    private final Map<String, Long> seen = new HashMap<>();
    private volatile String state = "off";
    private BluetoothAdapter adapter;
    private BluetoothGattServer server;
    private BluetoothGattCharacteristic txChar;
    private BluetoothLeScanner scanner;
    private BluetoothLeAdvertiser advertiser;
    private final Map<String, BleFrame.Assembler> inbound = new HashMap<>();
    private final Map<String, Integer> serverMtu = new HashMap<>();
    private final Semaphore sent = new Semaphore(0);
    private final Object clientLock = new Object();
    private volatile boolean wanted;          // the owner switched Bluetooth on for BYTE (start) and not off again (stop)
    private volatile boolean running;         // server, advertising and scanning are up
    private volatile boolean scanLow;         // the scan runs in low-power mode (the app's battery saver, Saver.java, task 5194)
    private volatile long lastTry;

    BleLink(Context ctx, Handler handler) {
        this.ctx = ctx.getApplicationContext();
        this.handler = handler;
    }

    public String state() {
        BluetoothAdapter ad = adapter;
        if (running && ad != null && !ad.isEnabled()) return "off";   // switched off in Android after the start
        return state;
    }

    /** Devices heard in the last minute (phones change their Bluetooth address every ~15 min: older ones are dropped). */
    public synchronized Map<String, Long> seen() {
        long cut = System.currentTimeMillis() - 60000;
        seen.values().removeIf(t -> t < cut);
        return new HashMap<>(seen);
    }

    /** Every 3 s: Bluetooth switched off in Android -> everything down; switched on again -> start again (at most every 10 s). */
    public void tick() {
        if (!wanted) return;
        BluetoothAdapter ad = adapter;
        boolean enabled = ad != null && ad.isEnabled();
        if (running && !enabled) { synchronized (this) { down(); state = "off"; } return; }
        if (!running && enabled && System.currentTimeMillis() - lastTry > 10000) start();
        if (running && enabled && scanLow != Saver.on) rescan();   // the battery saver changed: scan slower or at full pace again
    }

    /** Scan mode after the app's battery saver: low power while saving (the radio listens a tenth of the time), balanced otherwise. */
    private int scanMode() { return Saver.on ? ScanSettings.SCAN_MODE_LOW_POWER : ScanSettings.SCAN_MODE_BALANCED; }

    private synchronized void rescan() {
        if (scanner == null) return;
        try {
            scanner.stopScan(scanCb);
            List<ScanFilter> f = new ArrayList<>();
            f.add(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build());
            scanner.startScan(f, new ScanSettings.Builder().setScanMode(scanMode()).build(), scanCb);
            scanLow = Saver.on;
        } catch (Exception ignored) { }
    }

    /** Starts server, advertising and scanning. Returns the state: "on", or "off" / "unsupported" / "permission".
     *  Calling it again while it runs changes nothing (no second server, no second advertisement). */
    synchronized String start() {
        wanted = true;
        lastTry = System.currentTimeMillis();
        if (running && adapter != null && adapter.isEnabled() && server != null) return state;
        down();
        try {
            BluetoothManager m = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
            adapter = m == null ? null : m.getAdapter();
            if (adapter == null || !ctx.getPackageManager().hasSystemFeature("android.hardware.bluetooth_le")) return state = "unsupported";
            if (!adapter.isEnabled()) return state = "off";
            server = m.openGattServer(ctx, serverCb);
            if (server == null) return state = "off";
            BluetoothGattService s = new BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY);
            BluetoothGattCharacteristic rx = new BluetoothGattCharacteristic(RX,
                    BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE, BluetoothGattCharacteristic.PERMISSION_WRITE);
            txChar = new BluetoothGattCharacteristic(TX, BluetoothGattCharacteristic.PROPERTY_NOTIFY, BluetoothGattCharacteristic.PERMISSION_READ);
            txChar.addDescriptor(new BluetoothGattDescriptor(CCCD, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
            s.addCharacteristic(rx);
            s.addCharacteristic(txChar);
            // Advertising starts only once the service really is in the server (onServiceAdded): never announce a BYTE
            // service that a PC or Laptop then does not find on this phone
            if (!server.addService(s)) { down(); return state = "service failed"; }
            scanner = adapter.getBluetoothLeScanner();
            if (scanner != null) {
                List<ScanFilter> f = new ArrayList<>();
                f.add(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(SERVICE)).build());
                scanner.startScan(f, new ScanSettings.Builder().setScanMode(scanMode()).build(), scanCb);
                scanLow = Saver.on;
            }
            running = true;
            return state = "on";
        } catch (SecurityException e) {
            down();
            return state = "permission";
        } catch (Exception e) {
            down();
            return state = "off";
        }
    }

    private void advertise() {
        try {
            BluetoothAdapter ad = adapter;
            BluetoothLeAdvertiser adv = ad == null ? null : ad.getBluetoothLeAdvertiser();
            advertiser = adv;
            if (adv == null) { state = "advertising unsupported"; return; }
            AdvertiseSettings st = new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED)
                    .setConnectable(true).setTimeout(0).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).build();
            // Only the service UUID: no name, nothing about the person
            AdvertiseData d = new AdvertiseData.Builder().setIncludeDeviceName(false).addServiceUuid(new ParcelUuid(SERVICE)).build();
            adv.startAdvertising(st, d, advCb);
        } catch (SecurityException e) { state = "permission"; } catch (Exception e) { state = "advertising failed"; }
    }

    /** Switched off for BYTE: no scanning, no advertising, no answering any more (until start). */
    synchronized void stop() {
        wanted = false;
        down();
        state = "off";
    }

    private void down() {
        try { if (scanner != null) scanner.stopScan(scanCb); } catch (Exception ignored) { }
        try { if (advertiser != null) advertiser.stopAdvertising(advCb); } catch (Exception ignored) { }
        try { if (server != null) server.close(); } catch (Exception ignored) { }
        scanner = null; advertiser = null; server = null;
        running = false;
        inbound.clear(); serverMtu.clear();
    }

    // --- Scan / advertise -------------------------------------------------------------------------------
    private final ScanCallback scanCb = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult r) {
            synchronized (BleLink.this) { seen.put(r.getDevice().getAddress(), System.currentTimeMillis()); }
        }
        @Override public void onScanFailed(int code) { if (code != 1) state = "scan failed (" + code + ")"; }   // 1 = already scanning
    };

    private final AdvertiseCallback advCb = new AdvertiseCallback() {
        @Override public void onStartFailure(int code) { if (code != 3) state = "advertising failed (" + code + ")"; }   // 3 = already advertising
    };

    // --- Answering side (the other device asks us) ----------------------------------------------------------
    private final BluetoothGattServerCallback serverCb = new BluetoothGattServerCallback() {
        @Override public void onServiceAdded(int status, BluetoothGattService s) {
            if (s == null || !SERVICE.equals(s.getUuid())) return;
            if (status == 0) advertise();
            else state = "service failed (" + status + ")";
        }

        @Override public void onConnectionStateChange(BluetoothDevice d, int status, int newState) {
            if (newState != BluetoothProfile.STATE_CONNECTED) synchronized (BleLink.this) {
                inbound.remove(d.getAddress()); serverMtu.remove(d.getAddress());
            }
        }

        @Override public void onMtuChanged(BluetoothDevice d, int mtu) { synchronized (BleLink.this) { serverMtu.put(d.getAddress(), mtu); } }

        @Override public void onDescriptorWriteRequest(BluetoothDevice d, int id, BluetoothGattDescriptor desc, boolean prep, boolean resp, int off, byte[] v) {
            BluetoothGattServer sv = server;
            if (resp && sv != null) sv.sendResponse(d, id, 0, off, v);
        }

        @Override public void onCharacteristicWriteRequest(final BluetoothDevice d, int id, BluetoothGattCharacteristic c, boolean prep, boolean resp, int off, byte[] v) {
            BluetoothGattServer sv = server;
            if (resp && sv != null) sv.sendResponse(d, id, 0, off, v);
            String line;
            try {
                BleFrame.Assembler a;
                synchronized (BleLink.this) {
                    a = inbound.get(d.getAddress());
                    if (a == null) { a = new BleFrame.Assembler(); inbound.put(d.getAddress(), a); }
                }
                line = a.feed(v);
            } catch (Exception e) {
                synchronized (BleLink.this) { inbound.remove(d.getAddress()); }
                return;
            }
            if (line == null) return;
            final String request = line;
            // Answer off the Bluetooth thread: handling does disk work and crypto
            new Thread(() -> reply(d, handler.handle(d.getAddress(), request))).start();
        }

        @Override public void onNotificationSent(BluetoothDevice d, int status) { sent.release(); }
    };

    private void reply(BluetoothDevice d, String text) {
        try {
            int mtu;
            synchronized (this) { mtu = serverMtu.containsKey(d.getAddress()) ? serverMtu.get(d.getAddress()) : 23; }
            BluetoothGattServer sv = server;
            BluetoothGattCharacteristic tx = txChar;
            if (sv == null || tx == null) return;
            sent.drainPermits();
            for (byte[] piece : BleFrame.chunks(text, mtu - 3)) {
                tx.setValue(piece);
                if (!sv.notifyCharacteristicChanged(d, tx, false)) return;
                if (!sent.tryAcquire(5, TimeUnit.SECONDS)) return;
            }
        } catch (Exception ignored) { }
    }

    // --- Asking side (we ask the other device) --------------------------------------------------------------
    /** One request line out, one reply line back. One connection at a time (Bluetooth chips are slow with several). */
    public String exchange(String address, final String request) throws Exception {
        synchronized (clientLock) {
            BluetoothAdapter ad = adapter;
            if (ad == null || !running) throw new Exception("Bluetooth not running");
            BluetoothDevice dev = ad.getRemoteDevice(address);
            final BleFrame.Assembler answer = new BleFrame.Assembler();
            final String[] reply = new String[1];
            final CountDownLatch done = new CountDownLatch(1);
            final Semaphore step = new Semaphore(0);
            final int[] mtu = {23};
            final boolean[] failed = {false};
            BluetoothGattCallback cb = new BluetoothGattCallback() {
                @Override public void onConnectionStateChange(BluetoothGatt g, int status, int newState) {
                    if (newState == BluetoothProfile.STATE_CONNECTED && status == 0) g.requestMtu(WANT_MTU);
                    else if (newState != BluetoothProfile.STATE_CONNECTED) { failed[0] = reply[0] == null; done.countDown(); step.release(); }
                }
                @Override public void onMtuChanged(BluetoothGatt g, int m, int status) { if (status == 0) mtu[0] = m; g.discoverServices(); }
                @Override public void onServicesDiscovered(BluetoothGatt g, int status) {
                    BluetoothGattService s = status == 0 ? g.getService(SERVICE) : null;
                    BluetoothGattCharacteristic tx = s == null ? null : s.getCharacteristic(TX);
                    BluetoothGattDescriptor cc = tx == null ? null : tx.getDescriptor(CCCD);
                    if (cc == null) { failed[0] = true; done.countDown(); return; }
                    g.setCharacteristicNotification(tx, true);
                    cc.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                    g.writeDescriptor(cc);
                }
                @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor dsc, int status) {
                    if (status != 0) { failed[0] = true; done.countDown(); return; }
                    // Notifications are on: write the request piece by piece (each write is confirmed before the next)
                    new Thread(() -> {
                        try {
                            BluetoothGattCharacteristic rx = g.getService(SERVICE).getCharacteristic(RX);
                            rx.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
                            for (byte[] piece : BleFrame.chunks(request, mtu[0] - 3)) {
                                rx.setValue(piece);
                                if (!g.writeCharacteristic(rx) || !step.tryAcquire(5, TimeUnit.SECONDS)) { failed[0] = true; done.countDown(); return; }
                            }
                        } catch (Exception e) { failed[0] = true; done.countDown(); }
                    }).start();
                }
                @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
                    if (status != 0) failed[0] = true;
                    step.release();
                }
                @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) { piece(c.getValue()); }
                @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c, byte[] value) { piece(value); }
                private void piece(byte[] v) {
                    try {
                        String line = answer.feed(v);
                        if (line != null) { reply[0] = line; done.countDown(); }
                    } catch (Exception e) { failed[0] = true; done.countDown(); }
                }
            };
            BluetoothGatt gatt = dev.connectGatt(ctx, false, cb, BluetoothDevice.TRANSPORT_LE);
            if (gatt == null) throw new Exception("no connection");
            try {
                if (!done.await(15, TimeUnit.SECONDS) || reply[0] == null) throw new Exception(failed[0] ? "Bluetooth exchange failed" : "Bluetooth timeout");
                return reply[0];
            } finally {
                try { gatt.disconnect(); } catch (Exception ignored) { }
                try { gatt.close(); } catch (Exception ignored) { }
            }
        }
    }
}
