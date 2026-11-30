# Lumio

A React Native app for iOS and Android, developed in Expo Go with a Firebase backend.
The current app supports onboarding, guest accounts, local photo capture and editing,
video previews, private Firebase media backups, and developer diagnostics.

- [Product specification and roadmap](SPEC.md)
- [Repository conventions](CLAUDE.md)

## Run on your phone

Install Node.js 24 LTS (24.12 or newer) and update Expo Go to a version that supports SDK 58.
From the repository root, run:

```bash
cd mobile
npm ci
npm start
```

Put your phone and computer on the same network, then scan the QR code with Expo Go on Android or the Camera app on iOS. If the local network blocks Metro, try `npm start -- --tunnel`. Onboarding and media previews work without Firebase setup. Cloud backups upload a selected file only when requested.

## Optional Firebase backend

For a phone demo with Firebase, install the mobile, `firebase/`, and `firebase/functions/`
dependencies, connect the phone and computer to the same trusted Wi-Fi, and run
`npm run demo:android` from `mobile/` with Java 21 installed. The command starts the Auth,
Firestore, Functions, and Storage emulators and Metro,
then prints a fresh Expo Go QR code. If the computer has multiple network interfaces, use
`npm run demo:android -- <computer-LAN-IP>`. If Metro already uses port 8081, stop it or
append a different port, for example `npm run demo:android -- <computer-LAN-IP> 8082`. After scanning, open
**Settings → Developer tools → Ping backend**. Press Ctrl+C to stop both processes.
The Settings tab displays the guest account after sign-in. For a cloud build, enable the
Anonymous provider in Firebase Authentication and deploy Firestore rules and Functions to the dev project.

For the local Firebase Emulator Suite, install Java 21 and use Node.js 22 for Cloud Functions.
Start the emulators in a separate terminal from the repository root:

```bash
npm --prefix firebase ci
npm --prefix firebase/functions ci
npm --prefix firebase/functions run build
npm --prefix firebase run emulators
```

In `mobile/`, copy `.env.example` to `.env.local`, set `EXPO_PUBLIC_USE_EMULATOR=1`,
and restart Metro. The iOS simulator uses `127.0.0.1` and the Android emulator uses `10.0.2.2`.
For a physical phone on a trusted LAN, set `emulators.functions.host` in your local Firebase
configuration to the computer’s LAN IP and set `EXPO_PUBLIC_EMULATOR_HOST` to the same IP.
Open **Settings → Developer tools → Ping backend** to confirm the connection.

To connect to a deployed backend, disable emulator mode and fill in the
`EXPO_PUBLIC_FIREBASE_*` values from **Firebase Console → Project settings → Your apps → Web app**.
Use the `lumio-dev` project for development and `lumio-prod` for production. Expo bundles
every `EXPO_PUBLIC_*` value into the app, so use public client configuration only.

Feature configuration uses bundled defaults. Optionally set `EXPO_PUBLIC_APP_CONFIG_URL`
to an HTTPS endpoint that serves a public JSON object with the keys documented in
[appConfig.ts](mobile/src/config/appConfig.ts). The app keeps the last fetched values for offline use.


### Account providers

The demo launcher supports email sign-in. Enter an email address in Settings and copy the test code
from the Functions emulator terminal. For a live deployment, set the `EMAIL_CODE_HASH_KEY` and
`RESEND_API_KEY` Functions secrets, set `EMAIL_CODE_FROM` to a verified sender, and configure App
Check for the signed app before setting `EXPO_PUBLIC_ENABLE_EMAIL_CODE=1`.

For Android Google sign-in, register the signed app’s certificate in Firebase, enable Google sign-in
in Firebase Authentication, and set `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the matching web client ID.
For iOS Apple sign-in, configure the signed app’s Apple capability and Firebase Apple provider, then
set `EXPO_PUBLIC_ENABLE_APPLE_SIGN_IN=1`. Use a standalone build for the provider flows.

### Cloud media

Choose a file in Photos or Videos and use the backup button. The Cloud library opens or deletes
backups for the current account. Photo backups are JPEG copies capped at 2,048 pixels on the long
side. Video files may be up to 200 MB. A cloud environment needs its Firebase Storage bucket in
`EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET` and the included Storage rules deployed. Guest backups
follow the guest account, so signing out removes access to that guest account.

## Standalone Android builds

Expo Go is the development workflow. The `preview` Expo Build profile produces an installable
Android APK for device testing and future native features. With the Expo project linked, run
`npx eas-cli@latest build --platform android --profile preview` from `mobile/`.
[Android APK builds](https://docs.expo.dev/build-reference/apk/)

The Android build includes offline AI background blur in the photo editor. Choose a portrait
and tap **AI background blur**. Undo, compare against the original, or share the result. The
effect uses ML Kit on-device and caps the result at 2,048 px on the long edge.


## Verify locally

From `mobile/`, run `npm run typecheck`, `npm run lint`, `npm test -- --ci`, and
`npx expo export --platform all`. Run Functions checks from `firebase/functions/` and
Firestore and Storage rules checks with `npm --prefix firebase run test:rules`.
