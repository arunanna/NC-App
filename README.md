# NeuroClarity mobile

A React Native / Expo clinician companion sharing the existing NeuroClarity
backend. JavaScript/JSX. Patients is the main screen; the top-right notification
and profile icons open Inbox and Account. A fixed full-width **+ New Patient**
button opens registration. iOS patient search sits above that button; Android
and web keep search above the list. There is no bottom tab bar.

Included: compact sign-in/reset; searchable/status-filtered patient registry;
compact demographics and a two-line clinical summary above Inputs/Outputs
tabs; full clinical details in a separate sheet; categorized PDF, image and
video uploads; a gallery with PDF first pages and directly tappable file previews and filenames;
swipeable full-screen viewing with photo pan, pinch/double-tap zoom, Fit reset,
and separate top Share and Save actions;
released analysis and EPIC reports; in-app PDF reading with
page navigation and zoom; original-file download/sharing from the native system sheet; files,
camera and photo/video library selection; quick patient registration with optional document autofill;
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

App loading states use a branded brain image with a gentle pulse. The animation
respects Reduce Motion and pauses while the app is inactive. Inbox initial load,
pull-to-refresh and pagination have separate indicators, so opening Notifications
shows only one loader. Pull-to-refresh retains the platform's native gesture
indicator.

Returning Home from Profile, Notifications or a patient keeps the current list
and refreshes it in the background. The same applies when the focused Home
screen returns to the foreground. Loaded pages and filters stay in place;
new/changed cards receive a brief gold highlight and gentle fade, respecting
Reduce Motion. An unchanged response does not animate the list. Failed background
refreshes keep the visible data with a retry notice. Only the first cold load uses
the full brain loader. Status tabs reuse cached results immediately, or derive
them from the matching All patients snapshot while the server revalidates.
Unknown results use a quiet updating message instead of a full-screen spinner.

Each status tab shows its verified account-wide total from the same endpoint as
the website. Totals are independent of loaded pages and search text; an
unavailable count displays a dash. The initial request loads 20 newest patients.
**Load more patients** appends the next cursor-based page, preserving the list.
Up to 12 search/status views are retained in memory for the current workspace;
sign-out/account changes discard them. Patient data is not persisted locally.

Tapping a patient moves the card's name into the detail screen's top-left back
button while MRN, age, sex, centre and status move into their matching positions
in the demographics card. Going back reverses the coordinated animation into the
same card in the preserved list. Reduce Motion skips the travel animation. The
handoff is transient presentation state, with only the patient ID in navigation
params. On iOS, a completed rightward edge swipe uses the same return animation;
Uncommitted/cancelled swipes keep the detail screen in place, without a second native pop.
On the first visit, the demographics already loaded for the card appear
immediately, with the brain loader below while the remaining details load.
Reopening a patient shows the previous details immediately and refreshes quietly
in the background. Memory holds up to 20 detail records and 200 card summaries
for the current signed-in workspace; account/access changes and sign-out clear
them. No patient cache is saved to disk. Every opening still performs the existing
authorized server read; unavailable records are removed. File previews and report
passwords wait for this read, and file actions retain their fresh ownership and
release checks. A failed refresh keeps the previous details with an inline retry.

Every input card, including photos and videos, has a direct **Share / save**
action on mobile (**Download** on web). It opens the system share sheet for the
authorized original, including available save destinations. Photo/video galleries
retain their separate Share and Save actions.

Update password asks for old, new and confirmation values, reauthenticates the
current account and applies Firebase's password policy. Forgotten-password
recovery remains available before sign-in. Main actions use full-width bottom
footers with safe-area spacing and keyboard avoidance: sign-in/recovery,
account access, patient registration, profile save, password update and sign-out.

**New Patient** has a back arrow on the left and a fixed **Save** action.
Choose a document, take a photo or select one from Photos; upload and reading
start automatically through the existing authenticated Claude intake API.
Name, age and sex are the primary fields. Hospital ID, centre, clinical summary
and clinical question are under **Clinical details (optional)**. Name and age
are required; manual entry is also available without an attachment.
PDF, JPEG, PNG, WebP and TXT up to 8 MiB support automatic reading. Failed reading
offers **Retry reading** and manual entry while retaining the original attachment.
Other supported document formats can be attached and saved with manual details.
Replacing an attachment clears the previous patient details before reading the
replacement; cancelling selection keeps them. Saving creates a saved patient;
imaging and submission for analysis remain website workflows.

## Configure and run

Settings displays the bundled app version and build number. Version comes from
`package.json`; `config/build.json` supplies the shared Android/iOS build number.

Local commands always select **development**, using the same `nc-web-dev`
Firebase Auth, patient data and APIs as the development website. Sign in with
your existing development account; production credentials/accounts belong to
the separate `neuroclarity-web` project. Existing approval, exact email and
patient ownership checks still apply.
Profile photos use the matching Firebase Storage bucket supplied by each
environment. No storage rules or backend changes are required; existing
owner/approval checks remain authoritative.

```
npm start
npm run android
npm run ios
```

`npm run web`, `npm run android:apk` and the normal export checks also use
development. An optimized/internal test APK still uses development services.
Expo's `NODE_ENV=production` bundling mode does not select production data.
The emulator reaches a local backend through `http://10.0.2.2:<port>`; the iOS
simulator can use `http://localhost:<port>` when explicitly configured.

Production is selected only when deliberately requested:

```
npm run start:prod
npm run android:prod
npm run ios:prod
```

Stop the existing Metro server before switching environments, then rebuild with
`android:prod` / `ios:prod` (or `android` / `ios` to return to development).
Native Expo configuration is embedded in the installed binary; changing Metro
alone cannot replace it. `start:prod` starts Metro for an already built production
native app. A bundle/native environment mismatch blocks all connections and asks
for a rebuild. These commands can access real production services; use
them only for an explicitly requested production run. Firebase sign-ins are
stored separately by project, so switching does not reuse a development session
as a production session. There is no environment switch inside the app.

Store releases always use the production EAS profile:

```
npm run release:android
npm run release:ios
```

These commands need EAS CLI, the intended Expo project and platform signing
credentials. They build for store distribution; they do not submit to stores or
deploy the backend. `npm run export:production` only checks production native
bundling locally. The production profile rejects a development environment.

`config/environments.json` contains only the two websites' public Firebase
client registrations and public service URLs. `longRequestsBaseUrl` uses the
matching direct SSR HTTPS origin for long document-reading requests. Optional
machine/build-specific settings live in ignored `config/local.json`; see
`config/local.example.json`. Put overrides under `environments.development` or
`environments.production`, with shared public `expoOwner` / `expoProjectId` at
the top level. The previous flat development file still works and is never
used as production configuration. Keep only public values here; never add
Admin SDK, AWS, service-account, model or login credentials. The commands skip
dotenv files. Mismatched Firebase projects, buckets and service URLs fail before
launch rather than crossing environments.

For EAS builds, provide any required public local overrides in the build input
(ignored files are not uploaded automatically). Do not include private/server
credentials. The public defaults alone configure Firebase login and APIs;
Expo project linking and platform signing remain build prerequisites.

Android push uses native FCM and needs the intended Firebase Android client
registration via `androidGoogleServicesFile`, plus the backend FCM sender setup.
Use a separate `androidGoogleServicesFile` per environment; the development
registration is never reused for production. Missing production registration
leaves Android push unconfigured. No Expo account is required for Android
delivery. iOS remote push needs paid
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
