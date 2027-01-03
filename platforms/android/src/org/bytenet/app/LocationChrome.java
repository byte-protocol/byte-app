package org.bytenet.app;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;

/** Lets the app's own page ask for the device location (Network Explorer: region sharing, live location). Nothing is sent from here. */
final class LocationChrome extends WebChromeClient {
    private final Activity a;
    LocationChrome(Activity a) { this.a = a; }

    @Override
    public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
        boolean ok = a.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || a.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!ok) a.requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 4711);
        cb.invoke(origin, ok, false);   // first tap asks the system dialog, the page asks again after that
    }

    /** Receipt-sound test: the page listens with the microphone; without this the web view refuses it and the test stays silent. */
    @Override
    public void onPermissionRequest(final PermissionRequest r) {
        boolean mic = false, cam = false;
        for (String x : r.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) mic = true;
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) cam = true;   // BYTE Live: the camera as a live channel (ui/live.js)
        }
        if (!mic && !cam) { r.deny(); return; }
        java.util.List<String> ok = new java.util.ArrayList<>(), ask = new java.util.ArrayList<>();
        if (mic) { if (a.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) ok.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE); else ask.add(Manifest.permission.RECORD_AUDIO); }
        if (cam) { if (a.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) ok.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE); else ask.add(Manifest.permission.CAMERA); }
        if (!ask.isEmpty()) { a.requestPermissions(ask.toArray(new String[0]), 4712); r.deny(); return; }   // first tap asks the system dialog, the next try works
        r.grant(ok.toArray(new String[0]));
    }
}
