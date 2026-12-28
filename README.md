# DeutschLog

A lightweight, **100% offline** Android app for logging daily German study sessions, storing vocabulary with gender/plural/context metadata, practicing cumulative CEFR grammar rules, and reviewing due words using SM-2 spaced repetition with native German (`de-DE`) Text-to-Speech.

## Features
- **SM-2 Flashcard Review (`app/(tabs)/index.tsx`)**
  - Due queue sorted by review date and repetition count.
  - Toggle between **DE → EN** (with optional gender hint) and **EN → DE** prompts.
  - Smooth reveal animation displaying article color coding, plural form, English meaning, example sentence, and saved Grammar Workout sentences (with `de-DE` audio playback).
  - Rating buttons (`Again`, `Hard`, `Good`, `Easy`) with live interval previews and haptic feedback.
  - Optional **Practice All** mode when caught up (never mutates your SM-2 schedule).
- **Vocabulary Library (`app/(tabs)/vocab.tsx`)**
  - Instant offline SQLite search across German words, plurals, English meanings, and example sentences.
  - Color-coded gender filters (`der`, `die`, `das`, `none`) and CEFR level filters (`A1`–`C1`).
  - One-tap German (`de-DE`) pronunciation via `expo-speech`, edit modal, delete confirmation, and floating `+` button.
  - First-launch one-time A1/A2 starter pack (8 words) so you can test immediately.
- **Daily 10-Word Grammar Workout (`app/(tabs)/workout.tsx`)**
  - Cumulative CEFR rule checklists (`A1` → `C1`; starter rule set covers 14 rules across `A1`, `A2`, and `B1`).
  - Dynamic templates tailored to nouns (`der`/`die`/`das`) vs. non-nouns (`none`).
  - Expandable sentence input with local SQLite persistence (`grammar_sentences`), `de-DE` playback, **Swap Word** picker, and one-tap **Log to Study Log**.
- **Study Log & Streak Tracker (`app/(tabs)/log.tsx`)**
  - Current streak, best streak, today / 7-day / all-time totals, and a 7-day activity bar chart.
  - Create, edit, and delete sessions with quick date steppers, duration presets, topic chips, and floating `+` button.

## German Gender Color System
| Article | Meaning | Hex |
| --- | --- | --- |
| `der` | Masculine | `#3B82F6` |
| `die` | Feminine | `#EF4444` |
| `das` | Neuter | `#22C55E` |
| `none` | Verb / Adjective / Phrase | `#64748B` |

## Tech Stack
- **Expo SDK 58** + **Expo Router** (file-based navigation)
- **TypeScript** (strict mode)
- **NativeWind v5** (`5.0.0-rc.2`) + **Tailwind CSS v4** (`lightningcss` pinned to `1.30.1`)
- **`expo-sqlite`** (local SQLite database `deutschlog.db`, WAL mode, `PRAGMA foreign_keys = ON`)
- **`expo-speech`** (`language: 'de-DE'`)
- **`@expo/vector-icons`** (Ionicons) & **`expo-haptics`**

## Local Setup & Testing (Expo Go)
```bash
npm install
npx expo start
```
> If `npm install` hits a peer dependency conflict from `react-dom` inside `expo-router`, run `npm install --legacy-peer-deps`.

Scan the QR code with **Expo Go** on Android (SDK 58 compatible). If your phone and computer are on different Wi-Fi networks, run:
```bash
npx expo start --tunnel
```

For offline German pronunciation on Android, ensure the **German (Germany)** voice pack is downloaded under **Settings → Text-to-speech → Google Speech Services**.

## Typecheck
```bash
npm run typecheck
```

## Build a Standalone Android APK (EAS Build)
`eas.json` includes a `preview` profile configured to output an installable APK:
```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```
When finished, open the download link / QR code on your Android phone to install the APK.

## Key Compatibility Notes
- Keep `lightningcss` pinned to `1.30.1` in both `devDependencies` and `overrides` (required by `react-native-css`).
- Keep `react-native-reanimated` and `react-native-worklets` installed (required at runtime by `react-native-css`).
- Keep `nativewind-env.d.ts` with `/// <reference types="nativewind/types" />` and `declare module '*.css';`.
