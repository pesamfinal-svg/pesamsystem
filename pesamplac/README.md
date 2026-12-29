# PESAM PLAC — Aplikacja Android (`pl.pesam.plac`)

Natywna aplikacja terenowa (Kotlin + Jetpack Compose) dla kierowców, magazynierów i kierowników PESAM, współpracująca z systemem `pesam-system` (Firebase + Next.js + Fintable AI).

## Dystrybucja produkcyjna (Release APK + In-App Auto-Update)

1. Przed każdym nowym wydaniem podbij `versionCode` o `+1` (np. `8` → `9`) oraz `versionName` w `app/build.gradle.kts`.
2. Zbuduj podpisany plik **Release APK** (korzysta ze wspólnego klucza `app/pesam_release_key.jks` skonfigurowanego w `keystore.properties` lub przez zmienne środowiskowe `PESAM_KEYSTORE_*`):

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat assembleRelease
```

Gotowy, podpisany plik produkcyjny zostanie zapisany w:
`app\build\outputs\apk\release\app-release.apk`

3. Wgraj plik `app-release.apk` w panelu Biura (`/api/android-release`) z odpowiadającym `versionCode` i `versionName`.
4. Przy kolejnym uruchomieniu aplikacja na telefonach kierowników sama wykryje wyższy `versionCode` (`AppUpdateChecker`) i wyświetli okno **„Pobierz i zainstaluj”**.

> **Uwaga przy pierwszym przejściu z wersji Debug na Release:** jeśli na telefonie była wcześniej zainstalowana wersja `app-debug.apk`, trzeba ją jednorazowo odinstalować przed wgraniem pierwszego `app-release.apk`. Każda kolejna wersja `app-release.apk` (z dowolnego komputera z tym samym `pesam_release_key.jks`) zainstaluje się już jako płynna aktualizacja bez utraty danych.

## Budowanie w trybie Debug (lokalne testy)

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
.\gradlew.bat testDebugUnitTest assembleDebug
```

Plik testowy: `app\build\outputs\apk\debug\app-debug.apk`.
