# ConsisTrack (ChronoTrack Todo)

A smart productivity, habit, goal, and time-tracking Android application with native full-screen alarms, Pomodoro focus mode, and app-blocking support.

## Repository Structure

```text
.
├── ChronoTrack/          # Primary React Native (Expo) + Native Android app
│   ├── android/          # Native Android Gradle project, Kotlin alarm & app-lock modules
│   ├── apk/              # Built release APK output(s)
│   ├── assets/           # App icons & splash assets
│   └── src/              # TypeScript source (components, context, database, screens, services)
└── web-legacy/           # Earlier incomplete Vite + Express web prototype
```

## Mobile App Commands (`ChronoTrack/`)

```bash
cd ChronoTrack
npm install
npm run typecheck
npm test
```

### Building a Slim Release APK

```bash
cd ChronoTrack/android
./gradlew assembleRelease
```

Release APKs are split by ABI (`arm64-v8a` and `armeabi-v7a`) with R8 minification, resource shrinking, and compressed native libraries enabled.
