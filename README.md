# ConsisTrack (ChronoTrack Todo)

A smart productivity, habit, goal, and time-tracking Android application built with React Native (Expo) and native Kotlin modules for full-screen alarms, Pomodoro focus mode, app-blocking, and Excel schedule sync.

## Highlights

- **Smart Task Management & Direct Editing**: Create, track, and edit tasks directly from the task card (edit button or long-press) or progress modal.
- **Excel / CSV Schedule Import & Export**: Import tasks & timings from `.xlsx` / `.csv` sheets without disturbing existing tasks, export current timings to `.xlsx`, or download the ready-to-use template ([samples/ConsisTrack_Sample_Schedule.xlsx](samples/ConsisTrack_Sample_Schedule.xlsx)).
- **Native Full-Screen Alarms**: Exact `AlarmManager` scheduling with pre-start, start, and wrap-up chimes, snooze, and boot recovery.
- **Focus & Wellbeing (Regain-style)**: Selectively block YouTube Shorts, Instagram Reels, Snapchat Spotlight, and Facebook Reels while keeping apps usable, plus Timer-Locked Strict Mode and offline Focus Buddy streaks.

## Download APK

<p>
  <a href="https://github.com/Shabber10/todo-clock-notes/raw/main/apk/ConsisTrack-v2.1.apk">
    <img src="https://img.shields.io/badge/Download_APK-ConsisTrack_v2.1-10B981?style=for-the-badge&logo=android&logoColor=white" alt="Download ConsisTrack APK" />
  </a>
</p>

- Direct download: **[ConsisTrack-v2.1.apk](https://github.com/Shabber10/todo-clock-notes/raw/main/apk/ConsisTrack-v2.1.apk)** (unified `arm64-v8a` + `armeabi-v7a`, Android 7.0+)
- Sample Excel schedule template: **[ConsisTrack_Sample_Schedule.xlsx](https://github.com/Shabber10/todo-clock-notes/raw/main/samples/ConsisTrack_Sample_Schedule.xlsx)**

## Project Structure

```text
.
├── android/              # Native Android Gradle project & Kotlin modules (alarms, app-lock)
├── apk/                  # Release APK output (ConsisTrack-v2.1.apk)
├── assets/               # App icons & splash assets
├── samples/              # Sample Excel schedule template (ConsisTrack_Sample_Schedule.xlsx)
├── src/                  # TypeScript source
│   ├── __tests__/        # Unit tests
│   ├── components/       # Reusable UI & modal components
│   ├── context/          # App state context
│   ├── database/         # SQLite persistence layer
│   ├── screens/          # App screens (Today, Track, Goals, Habits, Settings, Permissions)
│   ├── services/         # Alarm, analytics, app-lock, Excel sync, measurement, permissions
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
