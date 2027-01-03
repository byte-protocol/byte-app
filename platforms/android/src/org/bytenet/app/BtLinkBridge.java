package org.bytenet.app;

import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.UUID;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * Classic Bluetooth (RFCOMM channel 23) as a full node link way for the node inside the app (owner 12.12.: every way
 * carries everything). Python on Android has no Bluetooth sockets, so this class holds them and hands each one to the
 * node as a plain local byte stream; the node runs the same link over it as over Wi-Fi (mesh/bt_rfcomm.py, AppBackend).
 *
 * The node asks on 127.0.0.1:CONTROL_PORT, one line per connection, first word = the app token:
 *   "TOKEN INFO"        -> one JSON line {"on", "address", "bonded": [[mac, name, kind]]}
 *   "TOKEN DIAL MAC"    -> "OK" and from then on the stream of the Bluetooth link to MAC, or "ERR reason"
 *   "TOKEN ACCEPT"      -> waits until a device links in over Bluetooth: "OK MAC", then its stream (or "NONE" after 60 s)
 * Channel 23 like the computers (mesh/bt_rfcomm.CHANNEL), so phones, PCs and the Laptop link with each other unchanged.
 */
final class BtLinkBridge {
    static final int CONTROL_PORT = 8488, CHANNEL = 23;
    static final UUID SERVICE = UUID.fromString("5e1b7e00-0023-4b17-a1c3-b17e00000001");
    static volatile String state = "off";
    private static volatile boolean started;
    private static final LinkedBlockingQueue<BluetoothSocket> incoming = new LinkedBlockingQueue<>(8);

    static synchronized void start(String token) {
        if (started) return;
        started = true;
        new Thread(() -> control(token), "bt-link-control").start();
        new Thread(BtLinkBridge::serve, "bt-link-serve").start();
    }

    private static BluetoothAdapter adapter() {
        return BluetoothAdapter.getDefaultAdapter();
    }

    // ---------- waiting for devices (channel 23; hidden API first, else the public one with a service record) ----------
    private static void serve() {
        while (true) {
            BluetoothServerSocket srv = null;
            try {
                BluetoothAdapter a = adapter();
                if (a == null || !a.isEnabled()) { state = a == null ? "no Bluetooth" : "Bluetooth off"; sleep(5000); continue; }
                try {
                    Method m = BluetoothAdapter.class.getMethod("listenUsingInsecureRfcommOn", int.class);
                    srv = (BluetoothServerSocket) m.invoke(a, CHANNEL);
                    state = "waiting on channel " + CHANNEL;
                } catch (Throwable t) {
                    srv = a.listenUsingInsecureRfcommWithServiceRecord("BYTE", SERVICE);
                    state = "waiting (service record, channel " + CHANNEL + " not allowed: " + t + ")";
                }
                Log.i("BYTE", "bt link: " + state);
                while (true) {
                    BluetoothSocket s = srv.accept();
                    Log.i("BYTE", "bt link: from " + s.getRemoteDevice().getAddress());
                    if (!incoming.offer(s)) s.close();
                }
            } catch (Throwable t) {
                state = "waiting failed: " + t.getMessage();
                Log.w("BYTE", "bt link serve: " + t);
                if (srv != null) try { srv.close(); } catch (Exception ignored) { }
                sleep(10000);
            }
        }
    }

    // ---------- the node asks ----------
    private static void control(String token) {
        while (true) {
            try (ServerSocket ss = new ServerSocket(CONTROL_PORT, 8, InetAddress.getByName("127.0.0.1"))) {
                while (true) {
                    Socket c = ss.accept();
                    new Thread(() -> answer(c, token), "bt-link-ask").start();
                }
            } catch (Throwable t) {
                Log.w("BYTE", "bt link control: " + t);
                sleep(5000);
            }
        }
    }

    private static void answer(Socket c, String token) {
        try {
            String[] w = line(c.getInputStream()).trim().split(" ");
            OutputStream o = c.getOutputStream();
            if (w.length < 2 || !w[0].equals(token)) { c.close(); return; }
            if (w[1].equals("INFO")) {
                o.write((info().toString() + "\n").getBytes("UTF-8"));
                c.close();
            } else if (w[1].equals("DIAL") && w.length > 2) {
                BluetoothSocket b;
                try {
                    b = dial(w[2]);
                } catch (Throwable t) {
                    o.write(("ERR " + t.getMessage() + "\n").getBytes("UTF-8"));
                    c.close();
                    return;
                }
                o.write("OK\n".getBytes("UTF-8"));
                carry(c, b);
            } else if (w[1].equals("ACCEPT")) {
                BluetoothSocket b = incoming.poll(60, TimeUnit.SECONDS);
                if (b == null) { o.write("NONE\n".getBytes("UTF-8")); c.close(); return; }
                o.write(("OK " + b.getRemoteDevice().getAddress() + "\n").getBytes("UTF-8"));
                carry(c, b);
            } else {
                c.close();
            }
        } catch (Throwable t) {
            try { c.close(); } catch (Exception ignored) { }
        }
    }

    private static JSONObject info() throws Exception {
        BluetoothAdapter a = adapter();
        JSONObject r = new JSONObject().put("on", a != null && a.isEnabled()).put("state", state);
        JSONArray bonded = new JSONArray();
        String own = "";
        if (a != null) {
            try { own = a.getAddress(); } catch (Throwable ignored) { }
            try {
                for (BluetoothDevice d : a.getBondedDevices()) {
                    int major = d.getBluetoothClass() == null ? 0 : d.getBluetoothClass().getMajorDeviceClass();
                    String kind = major == 0x100 ? "computer" : major == 0x200 ? "phone" : "other";
                    bonded.put(new JSONArray().put(d.getAddress()).put(d.getName() == null ? "" : d.getName()).put(kind));
                }
            } catch (Throwable ignored) { }
        }
        // since Android 6 apps get 02:00:00:00:00:00 instead of the own address: the node then learns nothing from it
        return r.put("address", "02:00:00:00:00:00".equals(own) ? "" : own).put("bonded", bonded);
    }

    private static BluetoothSocket dial(String mac) throws Exception {
        BluetoothAdapter a = adapter();
        if (a == null || !a.isEnabled()) throw new Exception("Bluetooth off");
        a.cancelDiscovery();
        BluetoothDevice d = a.getRemoteDevice(mac.toUpperCase());
        BluetoothSocket b;
        try {
            Method m = BluetoothDevice.class.getMethod("createInsecureRfcommSocket", int.class);
            b = (BluetoothSocket) m.invoke(d, CHANNEL);
        } catch (Throwable t) {
            b = d.createInsecureRfcommSocketToServiceRecord(SERVICE);
        }
        b.connect();
        return b;
    }

    /** Both directions until one side closes; to Bluetooth in 4 kB pieces (one big send stalled Windows, mesh/bt_rfcomm.py). */
    private static void carry(Socket c, BluetoothSocket b) {
        Thread up = new Thread(() -> copy(c, b, true), "bt-link-up");
        up.start();
        copy(c, b, false);
    }

    private static void copy(Socket c, BluetoothSocket b, boolean toBt) {
        try {
            InputStream i = toBt ? c.getInputStream() : b.getInputStream();
            OutputStream o = toBt ? b.getOutputStream() : c.getOutputStream();
            byte[] p = new byte[65536];
            for (int n; (n = i.read(p)) > 0; ) {
                for (int k = 0; k < n; k += 4096) o.write(p, k, Math.min(4096, n - k));
                o.flush();
            }
        } catch (Throwable ignored) {
        }
        try { c.close(); } catch (Exception ignored) { }
        try { b.close(); } catch (Exception ignored) { }
    }

    private static String line(InputStream in) throws Exception {
        StringBuilder s = new StringBuilder();
        for (int ch; (ch = in.read()) >= 0 && ch != '\n' && s.length() < 200; ) s.append((char) ch);
        return s.toString();
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { }
    }
}
