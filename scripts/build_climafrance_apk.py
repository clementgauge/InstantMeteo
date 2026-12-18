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
os.makedirs(f"{PROJECT_DIR}/res/values", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-hdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xxhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/res/drawable-xxxhdpi", exist_ok=True)
os.makedirs(f"{PROJECT_DIR}/bin", exist_ok=True)

# 1. AndroidManifest.xml — Raccourci natif léger vers https://instantmeteo.instantmeteofr.workers.dev/
manifest_content = """<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.climafrance.precision"
    android:versionCode="6"
    android:versionName="2.5.9">

    <uses-sdk
        android:minSdkVersion="21"
        android:targetSdkVersion="34" />

    <application
        android:allowBackup="false"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/ShortcutTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:excludeFromRecents="true"
            android:noHistory="true"
            android:label="@string/app_name"
            android:theme="@style/ShortcutTheme">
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
    <style name="ShortcutTheme" parent="android:Theme.Translucent.NoTitleBar">
        <item name="android:windowIsTranslucent">true</item>
        <item name="android:windowBackground">@android:color/transparent</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:windowNoTitle">true</item>
        <item name="android:backgroundDimEnabled">false</item>
    </style>
</resources>
""")

# 3. Pure Python PNG Generator fallback (valid chunks + zlib compression)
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
        raw.append(0)
        for x in range(w):
            dx = x - cx
            dy = y - cy
            dist = math.sqrt(dx * dx + dy * dy)

            if dist <= radius:
                factor = dist / radius
                r = int(14 + factor * 20)
                g = int(116 + factor * 50)
                b = int(230 + factor * 25)
                sun_dist = math.sqrt((x - cx * 0.8) ** 2 + (y - cy * 0.8) ** 2)
                if sun_dist < radius * 0.35:
                    r, g, b = 251, 191, 36
                raw.extend([min(255, r), min(255, g), min(255, b), 255])
            elif dist <= radius + 1.5:
                alpha = int(255 * (1.0 - (dist - radius) / 1.5))
                raw.extend([14, 116, 230, max(0, min(255, alpha))])
            else:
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

# 4. MainActivity.java — Ouvre directement le lien officiel dans le navigateur par défaut
java_code = """package com.climafrance.precision;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Browser;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String TARGET_URL = "https://instantmeteo.instantmeteofr.workers.dev/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(TARGET_URL));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            intent.putExtra(Browser.EXTRA_APPLICATION_ID, getPackageName());
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Toast.makeText(
                this,
                "Aucun navigateur détecté pour ouvrir Instant Météo.",
                Toast.LENGTH_LONG
            ).show();
        } catch (Exception e) {
            Toast.makeText(
                this,
                "Impossible d'ouvrir " + TARGET_URL,
                Toast.LENGTH_LONG
            ).show();
        } finally {
            finish();
        }
    }
}
"""

with open(f"{PROJECT_DIR}/src/com/climafrance/precision/MainActivity.java", "w") as f:
    f.write(java_code)

print("Shortcut APK project generated successfully at", PROJECT_DIR)
