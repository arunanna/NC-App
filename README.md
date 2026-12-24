# NeuroClarity mobile

A React Native / Expo clinician companion sharing the existing NeuroClarity
backend. JavaScript/JSX. Patients is the main screen; the top-right notification
and profile icons open Inbox and Account. A fixed full-width **Add new patient**
button opens registration. iOS patient search sits above that button; Android
and web keep search above the list. There is no bottom tab bar.

Included: compact sign-in/reset; searchable/status-filtered patient registry;
compact demographics and a two-line clinical summary above Inputs/Outputs
tabs; full clinical details in a separate sheet; categorized PDF, image and
video uploads; a gallery with PDF first pages and directly tappable photo/video thumbnails;
swipeable full-screen viewing with photo pan, pinch/double-tap zoom, Fit reset,
and separate top Share and Save actions;
released analysis and EPIC reports; in-app PDF reading with
page navigation and zoom; original-file download/sharing from the native system sheet; files,
camera and photo/video library selection; quick patient registration with optional referral autofill;
persistent case inbox. Profile shows the clinician's name, authenticated email,
phone, designation, speciality, hospital/affiliation, city and storage usage.
Profile photos can be uploaded or changed (JPEG/PNG/WebP/GIF, up to 5 MiB), and
also appear in the main screen's profile icon. The compact profile form saves
name, phone, designation, speciality, hospital/affiliation and city. Email stays
read-only and bound to the authenticated account. Storage is a small summary
strip. The profile's gear opens Settings for Update password, support via
WhatsApp/phone/email, and sign-out. Unsaved edits survive a visit to Settings.
Push notification preferences are not shown. NC Studio and raw imaging remain
website workflows.

Update password asks for old, new and confirmation values, reauthenticates the
current account and applies Firebase's password policy. Forgotten-password
recovery remains available before sign-in. Main actions use full-width bottom
footers with safe-area spacing and keyboard avoidance: sign-in/recovery,
account access, patient registration, profile save, password update and sign-out.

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
Profile photos use the same Firebase Storage bucket as web. Set the public
`firebase.storageBucket` name, or use the matching validated Android client
registration's `project_info.storage_bucket`. A missing bucket disables photo
uploading without blocking sign-in. No storage rules or backend changes are
required; existing owner/approval checks remain authoritative.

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
