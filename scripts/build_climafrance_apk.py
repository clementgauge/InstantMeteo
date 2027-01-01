import os
import shutil
import zlib
import struct
import math

PROJECT_DIR = "/tmp/climafrance_apk"
APP_PACKAGE = "com.climafrance.precision"
APP_VERSION_CODE = 7
APP_VERSION_NAME = "2.6.0"
APP_ORIGIN = "https://instantmeteo.instantmeteofr.workers.dev"
APP_START_URL = f"{APP_ORIGIN}/?apk=1"
PROVIDER_AUTHORITY = f"{APP_PACKAGE}.apkprovider"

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

# 1. AndroidManifest.xml — Vraie application Android plein écran (WebView native + MàJ sans désinstaller)
manifest_content = f"""<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="{APP_PACKAGE}"
    android:versionCode="{APP_VERSION_CODE}"
    android:versionName="{APP_VERSION_NAME}">

    <uses-sdk
        android:minSdkVersion="21"
        android:targetSdkVersion="34" />

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/AppTheme"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout"
            android:exported="true"
            android:hardwareAccelerated="true"
            android:label="@string/app_name"
            android:launchMode="singleTop"
            android:theme="@style/AppTheme">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <!-- Fournisseur interne zéro-dépendance pour installer les mises à jour APK sans désinstaller -->
        <provider
            android:name=".ApkFileProvider"
            android:authorities="{PROVIDER_AUTHORITY}"
            android:exported="false"
            android:grantUriPermissions="true" />
    </application>
</manifest>
"""

with open(f"{PROJECT_DIR}/AndroidManifest.xml", "w", encoding="utf-8") as f:
    f.write(manifest_content)

# 2. Ressources Android (strings, colors, styles plein écran sombre)
with open(f"{PROJECT_DIR}/res/values/strings.xml", "w", encoding="utf-8") as f:
    f.write(f"""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Instant Météo</string>
    <string name="app_origin">{APP_ORIGIN}</string>
    <string name="app_start_url">{APP_START_URL}</string>
    <string name="apk_provider_authority">{PROVIDER_AUTHORITY}</string>
</resources>
""")

with open(f"{PROJECT_DIR}/res/values/colors.xml", "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="primary">#0284c7</color>
    <color name="accent">#10b981</color>
    <color name="background">#020617</color>
</resources>
""")

with open(f"{PROJECT_DIR}/res/values/styles.xml", "w", encoding="utf-8") as f:
    f.write("""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="android:Theme.DeviceDefault.NoActionBar">
        <item name="android:windowBackground">@color/background</item>
        <item name="android:colorPrimary">@color/primary</item>
        <item name="android:colorAccent">@color/accent</item>
        <item name="android:windowNoTitle">true</item>
        <item name="android:statusBarColor">@color/background</item>
        <item name="android:navigationBarColor">@color/background</item>
    </style>
</resources>
""")

# 3. Générateur PNG secours si une icône locale manque
def make_png(w, h):
    sig = bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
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

    return sig + ihdr + chunk(b'IDAT', zlib.compress(bytes(raw))) + chunk(b'IEND', b'')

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

# 4. ApkFileProvider.java — ContentProvider minimal et strict pour l'installation OTA sans désinstaller
apk_provider_java = f"""package {APP_PACKAGE};

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Environment;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;

/**
 * Expose uniquement le fichier Instant-Meteo-update.apk au gestionnaire d'installation Android
 * (content://) afin d'autoriser les mises à jour sur place sans désinstaller l'application.
 * Aucune dépendance AndroidX requise.
 */
public class ApkFileProvider extends ContentProvider {{
    public static final String AUTHORITY = "{PROVIDER_AUTHORITY}";
    public static final String UPDATE_FILE_NAME = "Instant-Meteo-update.apk";
    public static final String APK_MIME_TYPE = "application/vnd.android.package-archive";

    public static File getUpdateFile(Context context) {{
        File dir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) {{
            dir = new File(context.getFilesDir(), "updates");
        }}
        if (!dir.exists()) {{
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }}
        return new File(dir, UPDATE_FILE_NAME);
    }}

    public static Uri getUpdateContentUri() {{
        return Uri.parse("content://" + AUTHORITY + "/" + UPDATE_FILE_NAME);
    }}

    private File resolveAllowedFile(Uri uri) throws FileNotFoundException {{
        Context context = getContext();
        if (context == null || uri == null) {{
            throw new FileNotFoundException("Context unavailable");
        }}
        String segment = uri.getLastPathSegment();
        if (!UPDATE_FILE_NAME.equals(segment)) {{
            throw new FileNotFoundException("Forbidden path");
        }}
        File target = getUpdateFile(context);
        try {{
            File canonicalDir = target.getParentFile().getCanonicalFile();
            File canonicalFile = target.getCanonicalFile();
            if (!canonicalFile.getPath().startsWith(canonicalDir.getPath() + File.separator)) {{
                throw new FileNotFoundException("Invalid canonical path");
            }}
            if (!canonicalFile.exists() || !canonicalFile.isFile()) {{
                throw new FileNotFoundException("APK update file missing");
            }}
            return canonicalFile;
        }} catch (IOException e) {{
            throw new FileNotFoundException("Cannot resolve APK path");
        }}
    }}

    @Override
    public boolean onCreate() {{
        return true;
    }}

    @Override
    public String getType(Uri uri) {{
        return APK_MIME_TYPE;
    }}

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {{
        try {{
            File file = resolveAllowedFile(uri);
            String[] cols = projection != null ? projection : new String[] {{
                OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE
            }};
            MatrixCursor cursor = new MatrixCursor(cols, 1);
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {{
                if (OpenableColumns.DISPLAY_NAME.equals(cols[i])) {{
                    row[i] = file.getName();
                }} else if (OpenableColumns.SIZE.equals(cols[i])) {{
                    row[i] = file.length();
                }}
            }}
            cursor.addRow(row);
            return cursor;
        }} catch (FileNotFoundException e) {{
            return null;
        }}
    }}

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {{
        if (mode != null && !"r".equals(mode)) {{
            throw new SecurityException("Read-only provider");
        }}
        File file = resolveAllowedFile(uri);
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }}

    @Override
    public Uri insert(Uri uri, ContentValues values) {{
        throw new UnsupportedOperationException("Read-only provider");
    }}

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {{
        throw new UnsupportedOperationException("Read-only provider");
    }}

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {{
        throw new UnsupportedOperationException("Read-only provider");
    }}
}}
"""

with open(f"{PROJECT_DIR}/src/com/climafrance/precision/ApkFileProvider.java", "w", encoding="utf-8") as f:
    f.write(apk_provider_java)

# 5. MainActivity.java — Application Android native plein écran WebView + bridge de mise à jour APK sur place
main_activity_java = f"""package {APP_PACKAGE};

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {{
    private static final String APP_ORIGIN = "{APP_ORIGIN}";
    private static final String START_URL = "{APP_START_URL}";
    private static final String APP_VERSION_NAME = "{APP_VERSION_NAME}";
    private static final int APP_VERSION_CODE = {APP_VERSION_CODE};
    private static final int REQ_LOCATION_PERMISSION = 1001;
    private static final int REQ_UNKNOWN_SOURCES = 1002;

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout errorOverlay;
    private GeolocationPermissions.Callback pendingGeoCallback;
    private String pendingGeoOrigin;

    private long activeDownloadId = -1L;
    private boolean downloadReceiverRegistered = false;
    private String pendingInstallUrl = null;
    private String pendingInstallVersion = null;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private final BroadcastReceiver downloadCompleteReceiver = new BroadcastReceiver() {{
        @Override
        public void onReceive(Context context, Intent intent) {{
            if (!DownloadManager.ACTION_DOWNLOAD_COMPLETE.equals(intent.getAction())) {{
                return;
            }}
            long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1L);
            if (completedId == -1L || completedId != activeDownloadId) {{
                return;
            }}
            activeDownloadId = -1L;
            emitUpdateStatus("installing", "Téléchargement terminé. Ouverture de la mise à jour sans désinstaller…");
            launchInPlaceInstaller();
        }}
    }};

    @SuppressLint({{"SetJavaScriptEnabled", "AddJavascriptInterface"}})
    @Override
    protected void onCreate(Bundle savedInstanceState) {{
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#020617"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#020617"));
        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        // Barre de progression fine en haut pendant le chargement initial
        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        FrameLayout.LayoutParams pbParams = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            8
        );
        pbParams.gravity = Gravity.TOP;
        root.addView(progressBar, pbParams);

        // Écran hors-ligne propre avec bouton Réessayer
        errorOverlay = buildErrorOverlay();
        errorOverlay.setVisibility(View.GONE);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT,
            FrameLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        configureWebView();
        registerDownloadReceiver();

        if (savedInstanceState != null) {{
            webView.restoreState(savedInstanceState);
        }} else {{
            webView.loadUrl(START_URL);
        }}
    }}

    private LinearLayout buildErrorOverlay() {{
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.parseColor("#020617"));
        box.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("Instant Météo");
        title.setTextSize(22);
        title.setTextColor(Color.WHITE);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView msg = new TextView(this);
        msg.setText("Connexion impossible pour le moment. Vérifiez votre réseau puis réessayez.");
        msg.setTextSize(14);
        msg.setTextColor(Color.parseColor("#94a3b8"));
        msg.setGravity(Gravity.CENTER);
        msg.setPadding(0, 24, 0, 48);
        box.addView(msg);

        Button retryBtn = new Button(this);
        retryBtn.setText("Réessayer");
        retryBtn.setBackgroundColor(Color.parseColor("#10b981"));
        retryBtn.setTextColor(Color.WHITE);
        retryBtn.setOnClickListener(new View.OnClickListener() {{
            @Override
            public void onClick(View v) {{
                errorOverlay.setVisibility(View.GONE);
                webView.loadUrl(START_URL);
            }}
        }});
        box.addView(retryBtn);

        return box;
    }}

    @SuppressLint({{"SetJavaScriptEnabled", "AddJavascriptInterface"}})
    private void configureWebView() {{
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);

        String baseUa = settings.getUserAgentString();
        settings.setUserAgentString(baseUa + " InstantMeteoFranceNativeAndroid/" + APP_VERSION_NAME);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {{
            cookieManager.setAcceptThirdPartyCookies(webView, true);
        }}

        webView.addJavascriptInterface(new NativeBridge(), "InstantMeteoNative");

        webView.setWebChromeClient(new WebChromeClient() {{
            @Override
            public void onProgressChanged(WebView view, int newProgress) {{
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }}

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {{
                if (hasLocationPermission()) {{
                    callback.invoke(origin, true, false);
                }} else {{
                    pendingGeoOrigin = origin;
                    pendingGeoCallback = callback;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {{
                        requestPermissions(new String[] {{
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        }}, REQ_LOCATION_PERMISSION);
                    }} else {{
                        callback.invoke(origin, true, false);
                    }}
                }}
            }}
        }});

        webView.setWebViewClient(new WebViewClient() {{
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {{
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {{
                    return handleNavigation(request.getUrl());
                }}
                return false;
            }}

            @SuppressWarnings("deprecation")
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {{
                return handleNavigation(Uri.parse(url));
            }}

            @Override
            public void onPageFinished(WebView view, String url) {{
                super.onPageFinished(view, url);
                errorOverlay.setVisibility(View.GONE);
                checkNativeApkUpdateInBackground();
            }}

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {{
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request.isForMainFrame()) {{
                    errorOverlay.setVisibility(View.VISIBLE);
                }}
            }}
        }});
    }}

    private boolean handleNavigation(Uri uri) {{
        if (uri == null) return false;
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null) return false;

        if (!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme)) {{
            openExternally(uri);
            return true;
        }}

        // Téléchargement direct d'un fichier .apk => passe par la mise à jour sur place
        String path = uri.getPath();
        if (path != null && path.toLowerCase().endsWith(".apk")) {{
            startApkDownloadAndInstall(uri.toString(), null);
            return true;
        }}

        // Garde les domaines Instant Météo dans l'application native
        if (host != null && (host.endsWith("instantmeteofr.workers.dev") || host.contains("instantmeteo") || host.equals("localhost"))) {{
            return false;
        }}

        openExternally(uri);
        return true;
    }}

    private void openExternally(Uri uri) {{
        try {{
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        }} catch (Exception e) {{
            Toast.makeText(this, "Impossible d'ouvrir ce lien externe.", Toast.LENGTH_SHORT).show();
        }}
    }}

    private boolean hasLocationPermission() {{
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }}

    private boolean canInstallApkPackages() {{
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {{
            return getPackageManager().canRequestPackageInstalls();
        }}
        return true;
    }}

    private void openUnknownSourcesSettings() {{
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {{
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivityForResult(intent, REQ_UNKNOWN_SOURCES);
        }}
    }}

    private void registerDownloadReceiver() {{
        if (downloadReceiverRegistered) return;
        IntentFilter filter = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) {{
            registerReceiver(downloadCompleteReceiver, filter, Context.RECEIVER_EXPORTED);
        }} else {{
            registerReceiver(downloadCompleteReceiver, filter);
        }}
        downloadReceiverRegistered = true;
    }}

    private void startApkDownloadAndInstall(String rawUrl, String versionName) {{
        if (rawUrl == null || rawUrl.trim().isEmpty()) {{
            emitUpdateStatus("error", "Adresse de mise à jour APK introuvable.");
            return;
        }}
        String resolvedUrl = rawUrl.trim();
        if (resolvedUrl.startsWith("/")) {{
            resolvedUrl = APP_ORIGIN + resolvedUrl;
        }}
        if (!resolvedUrl.startsWith("https://")) {{
            emitUpdateStatus("error", "Seules les mises à jour HTTPS sécurisées sont autorisées.");
            return;
        }}

        if (!canInstallApkPackages()) {{
            pendingInstallUrl = resolvedUrl;
            pendingInstallVersion = versionName;
            emitUpdateStatus("permission", "Autorisez l'installation de mises à jour pour Instant Météo.");
            Toast.makeText(this, "Autorisez la mise à jour d'Instant Météo, puis revenez.", Toast.LENGTH_LONG).show();
            openUnknownSourcesSettings();
            return;
        }}

        try {{
            File destFile = ApkFileProvider.getUpdateFile(this);
            if (destFile.exists()) {{
                //noinspection ResultOfMethodCallIgnored
                destFile.delete();
            }}

            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            if (dm == null) {{
                emitUpdateStatus("error", "Gestionnaire de téléchargement Android indisponible.");
                return;
            }}

            String label = (versionName != null && !versionName.isEmpty())
                ? "Mise à jour Instant Météo v" + versionName
                : "Mise à jour Instant Météo";

            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(resolvedUrl));
            req.setTitle(label);
            req.setDescription("Installation sur place sans désinstaller l'application");
            req.setMimeType(ApkFileProvider.APK_MIME_TYPE);
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            req.setDestinationUri(Uri.fromFile(destFile));
            req.setAllowedOverMetered(true);
            req.setAllowedOverRoaming(true);

            activeDownloadId = dm.enqueue(req);
            emitUpdateStatus("downloading", "Téléchargement de la mise à jour en cours…");
            Toast.makeText(this, "Téléchargement de la mise à jour…", Toast.LENGTH_SHORT).show();
        }} catch (Exception e) {{
            emitUpdateStatus("error", "Impossible de télécharger l'APK : " + e.getMessage());
        }}
    }}

    private void launchInPlaceInstaller() {{
        try {{
            File apkFile = ApkFileProvider.getUpdateFile(this);
            if (!apkFile.exists() || apkFile.length() < 1024) {{
                emitUpdateStatus("error", "Fichier APK téléchargé invalide ou incomplet.");
                return;
            }}

            // Vérification d'intégrité : même nom de paquet requis pour mettre à jour sans désinstaller
            PackageInfo archiveInfo = getPackageManager().getPackageArchiveInfo(apkFile.getAbsolutePath(), 0);
            if (archiveInfo == null || !getPackageName().equals(archiveInfo.packageName)) {{
                emitUpdateStatus("error", "Le fichier téléchargé ne correspond pas au paquet " + getPackageName() + ".");
                return;
            }}

            Uri contentUri = ApkFileProvider.getUpdateContentUri();
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, ApkFileProvider.APK_MIME_TYPE);
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(installIntent);
            emitUpdateStatus("ready", "Installateur Android ouvert : appuyez sur « Mettre à jour » (vos données sont conservées).");
        }} catch (Exception e) {{
            emitUpdateStatus("error", "Impossible de lancer la mise à jour : " + e.getMessage());
        }}
    }}

    private void checkNativeApkUpdateInBackground() {{
        new Thread(new Runnable() {{
            @Override
            public void run() {{
                HttpURLConnection conn = null;
                try {{
                    URL url = new URL(APP_ORIGIN + "/version.json?_t=" + System.currentTimeMillis());
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setConnectTimeout(4500);
                    conn.setReadTimeout(4500);
                    conn.setUseCaches(false);
                    if (conn.getResponseCode() != 200) return;

                    BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder sb = new StringBuilder();
                    String line;
                    while ((line = reader.readLine()) != null) {{
                        sb.append(line);
                    }}
                    reader.close();

                    JSONObject json = new JSONObject(sb.toString());
                    final int serverCode = json.optInt("apkVersionCode", 0);
                    final String serverVersion = json.optString("apkVersion", json.optString("version", ""));
                    final String apkUrl = json.optString("apkUrl", "/Instant-Meteo.apk");

                    if (serverCode > APP_VERSION_CODE) {{
                        mainHandler.post(new Runnable() {{
                            @Override
                            public void run() {{
                                if (webView == null) return;
                                String safeVer = JSONObject.quote(serverVersion);
                                String safeUrl = JSONObject.quote(apkUrl);
                                String js = "window.dispatchEvent(new CustomEvent('instant_meteo_native_apk_update_check',{{detail:{{nativeVersionCode:"
                                    + APP_VERSION_CODE + ",serverApkVersionCode:" + serverCode
                                    + ",serverApkVersion:" + safeVer + ",apkUrl:" + safeUrl + "}}}}));";
                                webView.evaluateJavascript(js, null);
                            }}
                        }});
                    }}
                }} catch (Exception ignored) {{
                }} finally {{
                    if (conn != null) conn.disconnect();
                }}
            }}
        }}).start();
    }}

    private void emitUpdateStatus(final String status, final String message) {{
        mainHandler.post(new Runnable() {{
            @Override
            public void run() {{
                if (webView == null) return;
                String js = "window.dispatchEvent(new CustomEvent('instant_meteo_native_update_status',{{detail:{{status:"
                    + JSONObject.quote(status) + ",message:" + JSONObject.quote(message) + "}}}}));";
                webView.evaluateJavascript(js, null);
            }}
        }});
    }}

    private class NativeBridge {{
        @JavascriptInterface
        public String getAppVersion() {{
            return APP_VERSION_NAME;
        }}

        @JavascriptInterface
        public int getVersionCode() {{
            return APP_VERSION_CODE;
        }}

        @JavascriptInterface
        public boolean isNativeApp() {{
            return true;
        }}

        @JavascriptInterface
        public boolean canInstallUpdates() {{
            return canInstallApkPackages();
        }}

        @JavascriptInterface
        public void openInstallPermissionSettings() {{
            mainHandler.post(new Runnable() {{
                @Override
                public void run() {{
                    openUnknownSourcesSettings();
                }}
            }});
        }}

        @JavascriptInterface
        public void downloadAndInstallUpdate(final String apkUrl, final String versionName) {{
            mainHandler.post(new Runnable() {{
                @Override
                public void run() {{
                    startApkDownloadAndInstall(apkUrl, versionName);
                }}
            }});
        }}
    }}

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {{
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_UNKNOWN_SOURCES && pendingInstallUrl != null) {{
            String url = pendingInstallUrl;
            String ver = pendingInstallVersion;
            pendingInstallUrl = null;
            pendingInstallVersion = null;
            if (canInstallApkPackages()) {{
                startApkDownloadAndInstall(url, ver);
            }} else {{
                emitUpdateStatus("permission_denied", "Permission refusée : impossible d'installer la mise à jour sans désinstaller.");
            }}
        }}
    }}

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {{
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_LOCATION_PERMISSION && pendingGeoCallback != null) {{
            boolean granted = false;
            for (int r : grantResults) {{
                if (r == PackageManager.PERMISSION_GRANTED) {{
                    granted = true;
                    break;
                }}
            }}
            pendingGeoCallback.invoke(pendingGeoOrigin, granted, false);
            pendingGeoCallback = null;
            pendingGeoOrigin = null;
        }}
    }}

    @Override
    protected void onSaveInstanceState(Bundle outState) {{
        super.onSaveInstanceState(outState);
        if (webView != null) {{
            webView.saveState(outState);
        }}
    }}

    @Override
    public void onBackPressed() {{
        if (webView != null && webView.canGoBack()) {{
            webView.goBack();
        }} else {{
            super.onBackPressed();
        }}
    }}

    @Override
    protected void onDestroy() {{
        if (downloadReceiverRegistered) {{
            try {{
                unregisterReceiver(downloadCompleteReceiver);
            }} catch (Exception ignored) {{}}
            downloadReceiverRegistered = false;
        }}
        if (webView != null) {{
            webView.destroy();
        }}
        super.onDestroy();
    }}
}}
"""

with open(f"{PROJECT_DIR}/src/com/climafrance/precision/MainActivity.java", "w", encoding="utf-8") as f:
    f.write(main_activity_java)

print(f"Real native WebView APK project generated at {PROJECT_DIR} (v{APP_VERSION_NAME}, versionCode={APP_VERSION_CODE})")
