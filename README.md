# ConsisTrack (ChronoTrack Todo)

A smart productivity, habit, goal, and time-tracking Android application built with React Native (Expo) and native Kotlin modules for full-screen alarms, Pomodoro focus mode, and app-blocking support.

## Project Structure

```text
.
├── android/              # Native Android Gradle project & Kotlin modules (alarms, app-lock)
├── apk/                  # Release APK output (ConsisTrack-v2.0.apk)
├── assets/               # App icons & splash assets
├── src/                  # TypeScript source
│   ├── __tests__/        # Unit tests
│   ├── components/       # Reusable UI & modal components
│   ├── context/          # App state context
│   ├── database/         # SQLite persistence layer
│   ├── screens/          # App screens (Today, Track, Goals, Habits, Settings, Permissions)
│   ├── services/         # Alarm, analytics, app-lock, measurement, and permissions services
│   ├── theme/            # Color palette & theme tokens
│   ├── types/            # Shared TypeScript interfaces
│   └── utils/            # Date/time helpers
├── App.tsx               # App entry & navigation
├── app.json              # Expo configuration
├── index.ts              # Root entry point
└── package.json          # Dependencies & scripts
```

## Commands

```bash
npm install
npm run typecheck
npm test
```

### Building the Release APK

```bash
cd android
./gradlew assembleRelease
```

Release builds produce a single `arm64-v8a` + `armeabi-v7a` APK with R8 minification, resource shrinking, and compressed native libraries enabled.
