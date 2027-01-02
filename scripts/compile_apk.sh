#!/bin/bash
set -euo pipefail

echo "=== Building Instant Météo REAL Native Android WebView APK (v2.6.0 / code 7) ==="

PROJECT_DIR="/tmp/climafrance_apk"
BIN_DIR="$PROJECT_DIR/bin"
KEYSTORE="${ANDROID_KEYSTORE_PATH:-$(pwd)/android/instantmeteo.keystore}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-instantmeteo}"
KEYSTORE_PASS="${ANDROID_KEYSTORE_PASSWORD:-}"
KEY_PASS="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASS}"

if [ ! -f "$PROJECT_DIR/AndroidManifest.xml" ]; then
  echo "Generating Android project first..."
  python3 scripts/build_climafrance_apk.py
fi

# Auto-detect Android SDK root and highest installed platform >= 26
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-/usr/lib/android-sdk}}"
ANDROID_JAR="${ANDROID_JAR:-}"

if [ -z "$ANDROID_JAR" ] && [ -d "$SDK_ROOT/platforms" ]; then
  ANDROID_JAR=$(find "$SDK_ROOT/platforms" -maxdepth 2 -name "android.jar" | sort -V | tail -n 1 || true)
fi

if [ -z "$ANDROID_JAR" ] || [ ! -f "$ANDROID_JAR" ]; then
  echo "ERROR: android.jar not found. Install Android SDK platform 34 (or set ANDROID_JAR)."
  exit 1
fi

# Auto-detect build-tools directory if tools are not directly in PATH
BUILD_TOOLS_DIR=""
if [ -d "$SDK_ROOT/build-tools" ]; then
  BUILD_TOOLS_DIR=$(find "$SDK_ROOT/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1 || true)
  if [ -n "$BUILD_TOOLS_DIR" ]; then
    export PATH="$BUILD_TOOLS_DIR:$PATH"
  fi
fi

for tool in aapt javac zipalign keytool apksigner; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$tool' not found in PATH or $BUILD_TOOLS_DIR"
    exit 1
  fi
done

echo "Using ANDROID_JAR=$ANDROID_JAR"
mkdir -p "$BIN_DIR" ./public ./downloads "$(dirname "$KEYSTORE")"

echo "1. Generating R.java with aapt..."
rm -rf "$BIN_DIR/gen"
mkdir -p "$BIN_DIR/gen"
find "$PROJECT_DIR/src" -name "R.java" -delete
aapt package -f -m \
  -J "$BIN_DIR/gen" \
  -M "$PROJECT_DIR/AndroidManifest.xml" \
  -S "$PROJECT_DIR/res" \
  -I "$ANDROID_JAR"

echo "2. Compiling Java sources (MainActivity + ApkFileProvider + R)..."
javac --release 8 -d "$BIN_DIR" \
  -cp "$ANDROID_JAR" \
  -sourcepath "$PROJECT_DIR/src:$BIN_DIR/gen" \
  $(find "$PROJECT_DIR/src" "$BIN_DIR/gen" -name "*.java")

echo "3. Converting bytecode to classes.dex..."
if command -v d8 >/dev/null 2>&1; then
  d8 --min-api 21 --lib "$ANDROID_JAR" --output "$BIN_DIR" $(find "$BIN_DIR" -name "*.class")
elif [ -f "/tmp/r8.jar" ]; then
  java -cp "/tmp/r8.jar" com.android.tools.r8.D8 \
    --min-api 21 \
    --lib "$ANDROID_JAR" \
    --output "$BIN_DIR" \
    $(find "$BIN_DIR" -name "*.class")
elif command -v dx >/dev/null 2>&1; then
  dx --dex --output="$BIN_DIR/classes.dex" "$BIN_DIR"
else
  echo "ERROR: No DEX compiler (d8 / r8.jar / dx) found."
  exit 1
fi

echo "4. Packaging APK with resources..."
aapt package -f \
  -M "$PROJECT_DIR/AndroidManifest.xml" \
  -S "$PROJECT_DIR/res" \
  -I "$ANDROID_JAR" \
  -F "$BIN_DIR/unaligned.apk"

echo "5. Adding classes.dex to APK..."
(cd "$BIN_DIR" && aapt add unaligned.apk classes.dex)

echo "6. Aligning APK with zipalign..."
rm -f "$BIN_DIR/aligned.apk"
zipalign -f -p 4 "$BIN_DIR/unaligned.apk" "$BIN_DIR/aligned.apk"

echo "7. Checking persistent signing keystore..."
if [ -z "$KEYSTORE_PASS" ]; then
  echo "ERROR: Set ANDROID_KEYSTORE_PASSWORD so your signing key stays reusable for in-place updates without uninstalling."
  echo "Example: export ANDROID_KEYSTORE_PASSWORD='change-me-strong-secret'"
  exit 1
fi

if [ ! -f "$KEYSTORE" ]; then
  echo "Generating persistent keystore at $KEYSTORE (SAVE THIS FILE + PASSWORD to keep in-place updates working!)..."
  keytool -genkey -v -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=InstantMeteo, OU=Mobile, O=InstantMeteo, L=Paris, ST=IDF, C=FR"
fi

echo "8. Signing APK with apksigner (v1, v2, v3)..."
apksigner sign \
  --v1-signing-enabled true \
  --v2-signing-enabled true \
  --v3-signing-enabled true \
  --ks "$KEYSTORE" \
  --ks-key-alias "$KEY_ALIAS" \
  --ks-pass "pass:$KEYSTORE_PASS" \
  --key-pass "pass:$KEY_PASS" \
  --out ./public/Instant-Meteo.apk \
  "$BIN_DIR/aligned.apk"

cp ./public/Instant-Meteo.apk ./downloads/Instant-Meteo.apk

echo "9. Verifying signed APK..."
apksigner verify --verbose ./public/Instant-Meteo.apk

echo "=== Real native Instant-Meteo.apk built and signed! ==="
ls -lh ./public/Instant-Meteo.apk ./downloads/Instant-Meteo.apk
