# PESAM PLAC — Aplikacja Android (`pl.pesam.plac`)

Natywna aplikacja terenowa (Kotlin + Jetpack Compose) dla kierowców, magazynierów i kierowników PESAM, współpracująca z systemem `pesam-system` (Firebase + Next.js + Fintable AI).

## Otwarcie w Android Studio i instalacja na telefonie

1. Otwórz folder `pesamplac` w **Android Studio** (`File -> Open...`).
2. Poczekaj na zakończenie synchronizacji Gradle (`Sync Project with Gradle Files`).
3. Podłącz telefon z włączonym debugowaniem USB (lub uruchom emulator) i kliknij **Run ▶** (`Shift+F10`).

## Budowanie z wiersza poleceń (Windows)

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat testDebugUnitTest assembleDebug
```

Gotowy plik APK zostanie zapisany w `app\build\outputs\apk\debug\app-debug.apk`.
