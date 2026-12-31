@echo off
echo Preparando APK de play y...
call npm install
call npm run build
call npm install @capacitor/core @capacitor/cli @capacitor/android

if not exist android (
  call npx cap add android
)

for %%D in (mdpi hdpi xhdpi xxhdpi xxxhdpi) do (
  if exist "android-icons\mipmap-%%D\ic_launcher.png" (
    if not exist "android\app\src\main\res\mipmap-%%D" mkdir "android\app\src\main\res\mipmap-%%D"
    copy /Y "android-icons\mipmap-%%D\ic_launcher.png" "android\app\src\main\res\mipmap-%%D\ic_launcher.png" >nul
    copy /Y "android-icons\mipmap-%%D\ic_launcher.png" "android\app\src\main\res\mipmap-%%D\ic_launcher_round.png" >nul
  )
)

call npx cap sync android
cd android
call gradlew.bat assembleDebug
copy /Y "app\build\outputs\apk\debug\app-debug.apk" "..\play-y.apk"
echo Listo: APK generado en play-y.apk
pause
