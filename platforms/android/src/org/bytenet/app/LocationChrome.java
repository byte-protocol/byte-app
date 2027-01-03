package org.bytenet.app;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;

/** Lets the app's own page ask for the device location (Network Explorer: region sharing, live location), the microphone and
 *  the camera, and pick files. Nothing is sent from here. */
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

    /** A file field of the page (Publish: ZIP or files; Files; a contact picture; a program package) opens Android's file
     *  picker. Until 1.1.2027 this client had no onShowFileChooser, so a tap on any file field did nothing at all on a phone
     *  (owner 18:47 «Publish your website as ZIP opens no file choice»). The picker shows every file (a ZIP is
     *  application/zip, application/x-zip-compressed or octet-stream depending on the phone; the page checks what it got),
     *  pictures only where the page asks for image/*; several at once where the field is «multiple». */
    static final int CODE_FILES = 4741;
    private static ValueCallback<Uri[]> pending;

    @Override
    public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pending != null) pending.onReceiveValue(null);   // an earlier picker that never answered: the page gets «nothing»
        pending = cb;
        boolean images = false;
        for (String t : p.getAcceptTypes()) if (t != null && t.startsWith("image/")) images = true;
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(images ? "image/*" : "*/*");
        if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { a.startActivityForResult(i, CODE_FILES); }
        catch (ActivityNotFoundException e) { pending = null; cb.onReceiveValue(null); return false; }
        return true;
    }

    /** MainActivity.onActivityResult hands the picker's answer here; true = it was the picker's. */
    static boolean fileReply(int code, int result, Intent data) {
        if (code != CODE_FILES) return false;
        ValueCallback<Uri[]> cb = pending; pending = null;
        if (cb == null) return true;
        Uri[] got = null;
        if (result == Activity.RESULT_OK && data != null) {
            ClipData c = data.getClipData();
            if (c != null && c.getItemCount() > 0) { got = new Uri[c.getItemCount()]; for (int k = 0; k < got.length; k++) got[k] = c.getItemAt(k).getUri(); }
            else if (data.getData() != null) got = new Uri[]{data.getData()};
        }
        cb.onReceiveValue(got);
        return true;
    }
}
