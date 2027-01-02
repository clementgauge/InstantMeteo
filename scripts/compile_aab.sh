#!/bin/bash
set -euo pipefail

echo "=== Building Instant Météo REAL Native Android App Bundle (.aab) ==="

PROJECT_DIR="/tmp/climafrance_apk"
AAB_WORK="$PROJECT_DIR/aab_build"
KEYSTORE="${ANDROID_KEYSTORE_PATH:-$(pwd)/android/instantmeteo.keystore}"
KEY_ALIAS="${ANDROID_KEY_ALIAS:-instantmeteo}"
KEYSTORE_PASS="${ANDROID_KEYSTORE_PASSWORD:-}"
KEY_PASS="${ANDROID_KEY_PASSWORD:-$KEYSTORE_PASS}"
BUNDLETOOL_VERSION="1.17.2"
BUNDLETOOL_JAR="${BUNDLETOOL_JAR:-/tmp/bundletool-all.jar}"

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

BUILD_TOOLS_DIR=""
if [ -d "$SDK_ROOT/build-tools" ]; then
  BUILD_TOOLS_DIR=$(find "$SDK_ROOT/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -n 1 || true)
  if [ -n "$BUILD_TOOLS_DIR" ]; then
    export PATH="$BUILD_TOOLS_DIR:$PATH"
  fi
fi

for tool in aapt2 javac zip keytool jarsigner java; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "ERROR: Required tool '$tool' not found in PATH or $BUILD_TOOLS_DIR"
    exit 1
  fi
done

# Ensure bundletool is available
if [ ! -f "$BUNDLETOOL_JAR" ]; then
  echo "Downloading bundletool v${BUNDLETOOL_VERSION}..."
  curl -fsSL -o "$BUNDLETOOL_JAR" \
    "https://github.com/google/bundletool/releases/download/${BUNDLETOOL_VERSION}/bundletool-all-${BUNDLETOOL_VERSION}.jar"
fi

if [ -z "$KEYSTORE_PASS" ]; then
  echo "ERROR: Set ANDROID_KEYSTORE_PASSWORD so your signing key stays reusable for APK & AAB updates."
  exit 1
fi

if [ ! -f "$KEYSTORE" ]; then
  mkdir -p "$(dirname "$KEYSTORE")"
  echo "Generating persistent keystore at $KEYSTORE..."
  keytool -genkey -v -keystore "$KEYSTORE" \
    -alias "$KEY_ALIAS" \
    -keyalg RSA \
    -keysize 2048 \
    -validity 10000 \
    -storepass "$KEYSTORE_PASS" \
    -keypass "$KEY_PASS" \
    -dname "CN=InstantMeteo, OU=Mobile, O=InstantMeteo, L=Paris, ST=IDF, C=FR"
fi

rm -rf "$AAB_WORK"
mkdir -p "$AAB_WORK/classes" "$AAB_WORK/dex" "$AAB_WORK/proto_unpacked" "$AAB_WORK/base/manifest" "$AAB_WORK/base/dex" ./public ./downloads

echo "1. Compiling resources with aapt2..."
aapt2 compile --dir "$PROJECT_DIR/res" -o "$AAB_WORK/compiled_res.zip"

echo "2. Linking resources in protobuf format (required for AAB)..."
aapt2 link \
  --proto-format \
  -o "$AAB_WORK/proto_base.apk" \
  -I "$ANDROID_JAR" \
  --manifest "$PROJECT_DIR/AndroidManifest.xml" \
  --java "$AAB_WORK/gen" \
  "$AAB_WORK/compiled_res.zip" \
  --auto-add-overlay

echo "3. Compiling Java sources..."
javac --release 8 -d "$AAB_WORK/classes" \
  -cp "$ANDROID_JAR" \
  -sourcepath "$AAB_WORK/gen:$PROJECT_DIR/src" \
  $(find "$PROJECT_DIR/src" -name "*.java" ! -name "R.java") \
  $(find "$AAB_WORK/gen" -name "*.java")

echo "4. Converting bytecode to classes.dex..."
if command -v d8 >/dev/null 2>&1; then
  d8 --min-api 21 --lib "$ANDROID_JAR" --output "$AAB_WORK/dex" $(find "$AAB_WORK/classes" -name "*.class")
elif [ -f "/tmp/r8.jar" ]; then
  java -cp "/tmp/r8.jar" com.android.tools.r8.D8 \
    --min-api 21 \
    --lib "$ANDROID_JAR" \
    --output "$AAB_WORK/dex" \
    $(find "$AAB_WORK/classes" -name "*.class")
else
  echo "ERROR: No DEX compiler (d8 / r8.jar) found."
  exit 1
fi

echo "5. Building base module zip for bundletool..."
unzip -q "$AAB_WORK/proto_base.apk" -d "$AAB_WORK/proto_unpacked"
cp "$AAB_WORK/proto_unpacked/AndroidManifest.xml" "$AAB_WORK/base/manifest/AndroidManifest.xml"
cp "$AAB_WORK/proto_unpacked/resources.pb" "$AAB_WORK/base/resources.pb"
if [ -d "$AAB_WORK/proto_unpacked/res" ]; then
  cp -r "$AAB_WORK/proto_unpacked/res" "$AAB_WORK/base/res"
fi
cp "$AAB_WORK/dex/classes.dex" "$AAB_WORK/base/dex/classes.dex"

(cd "$AAB_WORK/base" && zip -qr "$AAB_WORK/base.zip" .)

echo "6. Packaging Android App Bundle (.aab) with bundletool..."
rm -f ./public/Instant-Meteo.aab
java -jar "$BUNDLETOOL_JAR" build-bundle \
  --modules="$AAB_WORK/base.zip" \
  --output=./public/Instant-Meteo.aab

echo "7. Signing .aab with jarsigner (SHA256withRSA)..."
jarsigner \
  -sigalg SHA256withRSA \
  -digestalg SHA-256 \
  -keystore "$KEYSTORE" \
  -storepass "$KEYSTORE_PASS" \
  -keypass "$KEY_PASS" \
  ./public/Instant-Meteo.aab \
  "$KEY_ALIAS"

echo "8. Validating signed AAB..."
java -jar "$BUNDLETOOL_JAR" validate --bundle=./public/Instant-Meteo.aab
cp ./public/Instant-Meteo.aab ./downloads/Instant-Meteo.aab

echo "=== Real native Instant-Meteo.aab built, signed & validated! ==="
ls -lh ./public/Instant-Meteo.aab ./downloads/Instant-Meteo.aab
