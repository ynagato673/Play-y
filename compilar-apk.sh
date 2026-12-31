#!/usr/bin/env bash
set -e

echo "Preparando APK de play y..."
npm install --legacy-peer-deps
npm run build
npm install --legacy-peer-deps @capacitor/core@7 @capacitor/cli@7 @capacitor/android@7

if [ ! -d "android" ]; then
  npx cap add android
fi

for density in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
  DEST="android/app/src/main/res/mipmap-${density}"
  mkdir -p "$DEST"
  if [ -f "android-icons/mipmap-${density}/ic_launcher.png" ]; then
    cp "android-icons/mipmap-${density}/ic_launcher.png" "$DEST/ic_launcher.png"
    cp "android-icons/mipmap-${density}/ic_launcher.png" "$DEST/ic_launcher_round.png"
  fi
  if [ -f "android-icons/mipmap-${density}/ic_launcher_foreground.png" ]; then
    cp "android-icons/mipmap-${density}/ic_launcher_foreground.png" "$DEST/ic_launcher_foreground.png"
  fi
done

mkdir -p android/app/src/main/res/values
cat > android/app/src/main/res/values/ic_launcher_background.xml << 'EOF'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#050608</color>
</resources>
EOF

mkdir -p android/app/src/main/res/mipmap-anydpi-v26
cat > android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml << 'EOF'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
EOF
cp android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml

npx cap sync android
cd android
chmod +x gradlew
./gradlew assembleDebug --no-daemon
cp app/build/outputs/apk/debug/app-debug.apk ../play-y.apk
echo "Listo: APK generado en ./play-y.apk"
