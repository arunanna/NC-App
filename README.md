# NeuroClarity mobile

A React Native / Expo clinician companion sharing the existing NeuroClarity
backend. JavaScript/JSX. Main navigation: **Patients · Inbox · Account**.

Included: compact sign-in/reset; searchable/status-filtered patient registry;
read-only clinical summary and collapsible populated clinical sections;
distinct approved analysis, uploaded and EPIC reports; in-app PDF reading with
page navigation and zoom; original-file saving; document attachments from files,
camera and photos; quick patient registration with optional referral autofill;
persistent case inbox; and opt-in device status alerts. Account includes
identity, reset, notification preference and sign-out; no profile editor or
public demo entry remains. NC Studio and raw imaging remain website workflows.

Quick registration creates a **saved draft**, not an analysis submission.
Clinicians review core fields; the original referral remains attached. PDF,
JPEG, PNG, WebP and TXT up to 8 MiB support automatic reading; other supported
attachments can be saved with manual details. Name and age are required.

## Configure and run

Use the existing public `config/local.json` registration for the intended
Firebase environment. Keep only public Firebase client values and service URLs;
never add Admin SDK, AWS, service-account or model credentials. Production
requires `environment: "production"` and `NC_MOBILE_PRODUCTION_BUILD=1`.
The Firebase project must match the API origin. `longRequestsBaseUrl` supplies
the direct SSR HTTPS base for longer document-reading requests.

```
npm start
npm run android
npm run ios
```

Android push uses native FCM and needs the intended Firebase Android client
registration via `androidGoogleServicesFile`, plus the backend FCM sender setup.
No Expo account is required for Android delivery. iOS remote push needs paid
Apple Developer/APNs setup; local Personal Team builds can test other features.
Do not call push “enabled” until device registration succeeds.

Deploy the authenticated backend routes before using these new mobile flows in
production. Backend deployment requires explicit authorization. Normal approved
production login is separate from QA; tests use synthetic/local data only.

## Verification

```
npm test
npm run lint
npm run export:web
npm run export:native
npm run test:e2e
```

Playwright uses a separate development-only synthetic harness, not a public demo
mode. Release entry points exclude it. External requests are blocked in browser
tests. See [architecture and contracts](docs/architecture.md) for boundaries,
backend requirements, registration retries and PDF cache handling.

`npm run android:apk` generates a local optimized, debug-signed ARM64 APK. It is
not store distribution. iPhone installation requires appropriate Xcode signing.
