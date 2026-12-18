import os
import sys
import subprocess
import shutil
import zlib
import struct
import math

PROJECT_DIR = "/tmp/climafrance_apk"
if os.path.exists(PROJECT_DIR):
    shutil.rmtree(PROJECT_DIR)

os.makedirs(f"{PROJECT_DIR}/src/com/climafrance/precision", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/layout", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/values", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-hdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xxhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xxxhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/bin", exist_ok=True)

# 1. AndroidManifest.xml
manifest_content = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.climafrance.precision"
    android:versionCode="5"
    android:versionName="2.5.8">

    <uses-sdk
        android:minSdkVersion="21"
        android:targetSdkVersion="34" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />

    <application
        android:allowBackup="true"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/AppTheme"
        android:hardwareAccelerated="true"
        android:usesCleartextTraffic="true">
        
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden"
            android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
"""

with open(f"{PROJECT_DIR}/AndroidManifest.xml", "w") as f:
    f.write(manifest_content)

# 2. strings.xml, colors.xml, styles.xml
with open(f"{PROJECT_DIR}/res/values/strings.xml", "w") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Instant Météo</string>
</resources>
""")

with open(f"{PROJECT_DIR}/res/values/colors.xml", "w") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="primary">#0284c7</color>
    <color name="background">#020617</color>
</resources>
""")

with open(f"{PROJECT_DIR}/res/values/styles.xml", "w") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="android:Theme.NoTitleBar.Fullscreen">
        <item name="android:windowBackground">@color/background</item>
    </style>
</resources>
""")

# 3. activity_main.xml
with open(f"{PROJECT_DIR}/res/layout/activity_main.xml", "w") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#020617">

    <WebView
        android:id="@+id/webview"
        android:layout_width="match_parent"
        android:layout_height="match_parent" />

    <ProgressBar
        android:id="@+id/progressBar"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="4dp"
        android:layout_gravity="top"
        android:indeterminate="false"
        android:max="100"
        android:visibility="gone" />
</FrameLayout>
""")

# 4. Pure Python PNG Generator (valid chunks + zlib compression)
def make_png(w, h):
    sig = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])
    
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)
    
    ihdr_data = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    ihdr = chunk(b'IHDR', ihdr_data)
    
    raw = bytearray()
    cx, cy = w / 2.0, h / 2.0
    radius = min(w, h) * 0.44
    
    for y in range(h):
        raw.append(0) # filter 0 (none)
        for x in range(w):
            dx = (x - cx)
            dy = (y - cy)
            dist = math.sqrt(dx*dx + dy*dy)
            
            if dist <= radius:
                # Inside circle: radial blue gradient
                factor = dist / radius
                r = int(14 + factor * 20)
                g = int(116 + factor * 50)
                b = int(230 + factor * 25)
                # Sun center accent
                sun_dist = math.sqrt((x - cx*0.8)**2 + (y - cy*0.8)**2)
                if sun_dist < radius * 0.35:
                    r = 251
                    g = 191
                    b = 36
                raw.extend([min(255, r), min(255, g), min(255, b), 255])
            elif dist <= radius + 1.5:
                # Anti-aliased border
                alpha = int(255 * (1.0 - (dist - radius) / 1.5))
                raw.extend([14, 116, 230, max(0, min(255, alpha))])
            else:
                # Transparent outside
                raw.extend([0, 0, 0, 0])
                
    idat = chunk(b'IDAT', zlib.compress(bytes(raw)))
    iend = chunk(b'IEND', b'')
    return sig + ihdr + idat + iend

icon_sources = [
    ("public/icon-48.png", 48, f"{PROJECT_DIR}/res/drawable/ic_launcher.png"),
    ("public/icon-64.png", 72, f"{PROJECT_DIR}/res/drawable-hdpi/ic_launcher.png"),
    ("public/icon-128.png", 96, f"{PROJECT_DIR}/res/drawable-xhdpi/ic_launcher.png"),
    ("public/icon-128.png", 144, f"{PROJECT_DIR}/res/drawable-xxhdpi/ic_launcher.png"),
    ("public/icon-192.png", 192, f"{PROJECT_DIR}/res/drawable-xxxhdpi/ic_launcher.png"),
]

for src_file, size, path in icon_sources:
    if os.path.exists(src_file):
        shutil.copyfile(src_file, path)
    else:
        with open(path, "wb") as f:
            f.write(make_png(size, size))

# 5. MainActivity.java
java_code = """package com.climafrance.precision;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private WebView mWebView;
    private ProgressBar mProgressBar;
    private static final String APP_URL = "https://ais-pre-fzmulrc57tiqz44s4owlss-510191462762.europe-west2.run.app";
    private static final int REQUEST_LOCATION_PERMISSION = 1001;
    private boolean mLocationPromptInFlight = false;
    private long mLastPausedAtMs = 0L;

    private static class PendingGeoRequest {
        final String origin;
        final GeolocationPermissions.Callback callback;
        PendingGeoRequest(String origin, GeolocationPermissions.Callback callback) {
            this.origin = origin;
            this.callback = callback;
        }
    }

    private final List<PendingGeoRequest> mPendingGeoRequests = new ArrayList<PendingGeoRequest>();

    private boolean hasLocationPermission() {
        if (Build.VERSION.SDK_INT < 23) {
            return true;
        }
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestLocationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < 23 || hasLocationPermission() || mLocationPromptInFlight) {
            return;
        }
        mLocationPromptInFlight = true;
        requestPermissions(
            new String[] {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            },
            REQUEST_LOCATION_PERMISSION
        );
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.setStatusBarColor(0xFF020617);
        }
        
        setContentView(R.layout.activity_main);

        mProgressBar = (ProgressBar) findViewById(R.id.progressBar);
        mWebView = (WebView) findViewById(R.id.webview);

        WebSettings settings = mWebView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setUserAgentString(settings.getUserAgentString() + " InstantMeteoFranceNativeAndroid/1.0");
        mWebView.clearCache(true);

        mWebView.setBackgroundColor(0xFF020617);

        mWebView.setWebViewClient(new WebViewClient() {
            private boolean handleUrl(String url) {
                if (url == null) return false;
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    return false;
                }
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(intent);
                    return true;
                } catch (Exception e) {
                    return false;
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrl(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                mProgressBar.setVisibility(View.VISIBLE);
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                mProgressBar.setVisibility(View.GONE);
                super.onPageFinished(view, url);
            }
        });

        mWebView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                mProgressBar.setProgress(newProgress);
                if (newProgress >= 100) {
                    mProgressBar.setVisibility(View.GONE);
                } else {
                    mProgressBar.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, true);
                } else {
                    synchronized (mPendingGeoRequests) {
                        mPendingGeoRequests.add(new PendingGeoRequest(origin, callback));
                    }
                    requestLocationPermissionIfNeeded();
                }
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    request.grant(request.getResources());
                }
            }
        });

        if (savedInstanceState != null) {
            mWebView.restoreState(savedInstanceState);
        } else {
            mWebView.loadUrl(APP_URL + "/?apk=1&_v=" + System.currentTimeMillis());
        }

        requestLocationPermissionIfNeeded();
    }

    @Override
    protected void onPause() {
        super.onPause();
        mLastPausedAtMs = System.currentTimeMillis();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (mWebView != null && mLastPausedAtMs > 0 && (System.currentTimeMillis() - mLastPausedAtMs) > 600000L) {
            mWebView.clearCache(true);
            mWebView.reload();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQUEST_LOCATION_PERMISSION) {
            mLocationPromptInFlight = false;
            boolean granted = hasLocationPermission();
            if (!granted && grantResults != null) {
                for (int res : grantResults) {
                    if (res == PackageManager.PERMISSION_GRANTED) {
                        granted = true;
                        break;
                    }
                }
            }

            List<PendingGeoRequest> toResolve;
            synchronized (mPendingGeoRequests) {
                toResolve = new ArrayList<PendingGeoRequest>(mPendingGeoRequests);
                mPendingGeoRequests.clear();
            }
            for (PendingGeoRequest req : toResolve) {
                req.callback.invoke(req.origin, granted, granted);
            }

            if (mWebView != null) {
                final String js = "try{window.dispatchEvent(new CustomEvent('apk-location-permission-result',{detail:{granted:" + (granted ? "true" : "false") + "}}));}catch(e){}";
                mWebView.post(new Runnable() {
                    @Override
                    public void run() {
                        if (Build.VERSION.SDK_INT >= 19) {
                            mWebView.evaluateJavascript(js, null);
                        }
                    }
                });
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (mWebView != null) {
            if (mWebView.canGoBack()) {
                mWebView.goBack();
                return;
            }
            String currentUrl = mWebView.getUrl();
            if (currentUrl != null && !currentUrl.equals(APP_URL) && !currentUrl.equals(APP_URL + "/") && !currentUrl.startsWith(APP_URL + "/?apk=")) {
                mWebView.loadUrl(APP_URL + "/?apk=1&_v=" + System.currentTimeMillis());
                return;
            }
        }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (mWebView != null) {
            mWebView.saveState(outState);
        }
    }
}
"""

with open(f"{PROJECT_DIR}/src/com/climafrance/precision/MainActivity.java", "w") as f:
    f.write(java_code)

print("Project generated successfully at", PROJECT_DIR)
