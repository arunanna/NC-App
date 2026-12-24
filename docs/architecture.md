# Architecture and backend contracts

The app owns mobile presentation, Firebase client authentication and adapters.
The shared web/Firebase repo owns APIs, rules, workflow transitions and storage.

## Environment selection

`config/environments.json` holds only public Firebase client registrations and
API/reset/direct-SSR URLs for development (`nc-web-dev`) and production
(`neuroclarity-web`), matching the website projects. Local npm run/start/web and
export commands pin development through `scripts/expo.mjs`; bundler optimization
and `NODE_ENV` do not choose a data environment. Explicit `*:prod` commands or
the production EAS store profile select production and authorize its runtime
configuration. The production release profile cannot select development or the
synthetic fixture entry. This configuration does not deploy or submit anything.

`config/environments.cjs` selects one profile, merges only whitelisted public
overrides from ignored `config/local.json`, and rejects cross-environment
Firebase project/auth-domain/app/bucket settings and API/reset/direct-SSR URLs.
Legacy flat development overrides apply only to development. New local files
can hold `environments.development` and `environments.production`; Expo project
linking is shared through public `expoOwner` and `expoProjectId`. Production
never inherits a development Android push registration. Normal scripts disable
dotenv loading. EAS build inputs must supply required ignored public build
settings separately; private credentials are never Expo extras.

Firebase app names and persisted Auth keys already include the Firebase project,
which separates saved development and production sign-ins. Native Expo config is
embedded at build time, so switching requires restarting Metro and rebuilding
the native app. The bundle's `EXPO_PUBLIC_NC_MOBILE_ENV` must match the embedded
environment before any Firebase service is initialized; an old production
binary connected to a normal local Metro cannot contact production. No auth,
ownership, email-binding or report-release gate
is bypassed. Local development uses development accounts and owned development
patients; connected QA remains limited to synthetic records and development
credentials. Production services are not exercised by automated checks.

## Application structure

Navigation uses a root stack for Patients (registry/detail/registration), Inbox
and Account, with Settings opened from Profile. The registry has fixed top-right notification and profile icons
and a full-width bottom registration button. iOS search is docked above that
button with keyboard avoidance and bottom safe-area spacing; Android/web search
remains above the list. Inbox and Account return to the preserved patient stack.
Patients keeps its last successful registry snapshot in the mounted workspace
while focus/foreground requests revalidate it. Background reads never clear the
list or show an initial loader. Search/status changes have their own result key
and cannot display results from a different query. Refresh revalidates the loaded
page range and permits bounded extra pages for inserted rows; it does not merge
removed cached records back into authoritative results. The same abort signal
and latest-request check cover every page, and a partial/failed response cannot
replace the existing snapshot. Account/access changes still invalidate the
workspace through its session key; registry state is not persisted or shared
between accounts. New or visibly changed cards briefly highlight in gold and
fade in, with Reduce Motion respected. Identical card summaries do not animate.
The screen retains up to 12 query/status snapshots in a local memory map. A tab
can immediately reuse its own snapshot or a matching All snapshot filtered by
status. Derived results from an incomplete All page remain explicitly partial
until the selected status is fetched; an empty partial view cannot claim that no
patients exist. No cross-query/account results or fabricated totals are used.
GET `/api/patients/centres` supplies the existing owner-scoped `statusCounts`,
normalized into the mobile status keys after the current-session check. Counters
are account-wide, independent of search or pagination; missing totals remain
unknown. Registry pages remain 20 rows with opaque date-descending cursors.

`PatientNameTransitionProvider` lives inside the keyed workspace navigator and
retains temporary identity fragments and measured source/target rectangles. Its
overlay moves the name to the detail back button and the MRN/age/sex row, centre
and status into the demographics card over one coordinated 420 ms native
transform animation. `PatientIdentity` supplies shared presentation fragments;
source/destination typography and row labels crossfade as they travel, without
animating native layout. Back actions reverse the transition into the mounted card, remeasured
after the preserved list regains focus; missing, offscreen or renamed cards skip
or cancel the return animation. `usePreventRemove` captures header and system
Back actions before redispatching the original action. A transparent native window
keeps the name above native-stack surfaces. Patient details disable UIKit's own
interactive pop and recognize a rightward single-finger edge swipe in the screen
responder. A committed swipe dispatches the same Back action from unchanged
screen coordinates; an uncommitted, reversed or cancelled swipe leaves details untouched.
The responder ignores vertical scrolling, inner horizontal controls and multitouch,
and is inactive while a detail modal/PDF reader is open. This avoids UIKit moving
the screen before the shared transition measures it. The overlay's
back hit area/hardware Back remain
usable during the handoff. Reduce Motion, native screen readers, failed measurements,
backgrounding and early navigation cancel it safely. Only visible, matching
fragments travel; changed demographics discard the decorative handoff and show
the fresh values. Identity fragments are not placed in route params or persisted.
A successful server read supplies the final header; unavailable or renamed
records discard the preview. The detail
record's existing fresh authorization/ownership and report-release checks remain
authoritative.

`AppProvider` keeps an in-memory cache of 200 allowlisted demographic summaries
and 20 recently used full detail snapshots. Only current-session registry results
seed summaries; only successful authorized `getPatient` reads seed full details.
Fresh registry name/status fields override older detail demographics. The first
detail visit renders known demographics above the remaining-data brain loader;
repeat visits render cached details while a new server read runs without a page
loader or pull-to-refresh indicator. The latter is reserved for manual refresh.
Cache snapshots are presentation only: automatic file previews and report
passwords wait for the fresh detail read, while explicit file/upload actions keep
their existing fresh authorization, ownership and release checks. A null/deleted
record evicts both snapshots and removes the displayed record; a network failure
retains the snapshot with an inline retry. Latest-read/session guards still
prevent older reads or notification races from replacing newer results. Cache
scope follows the approved account's workspace key and UID, clears synchronously
on logout/access/account changes, and never persists to disk. Late writes from
previous sessions are ignored.

The synthetic harness can use `EXPO_PUBLIC_E2E_SIGNED_IN=1` for
native visual QA; this only selects its in-memory synthetic session and is
excluded from normal/release entry points.

Profile has a compact editable form for the same allowlisted fields as web:
`name`, `phoneNumber`, `designation`, `department` (Speciality), `hospitalName`
and `branch` (City). Save trims/bounds the values, requires a name, refreshes the
approved profile and preserves the current workspace. A Firestore transaction
rechecks approval, role and exact email binding before updating only those six
fields on the caller's existing user document. It cannot alter email, approval,
role, photo or storage plan, and it does not queue offline writes. The signed-in
auth user's email is authoritative and read-only. Failed saves retain the draft;
Settings pushes over Profile so unsaved edits survive the return trip.
GET `/api/storage-usage` provides current-account uploaded-patient bytes,
allowance and plan in a compact summary strip. Focus/session changes invalidate pending reads. Loading or
failed reads never display invented zero usage; failed reads can be retried.

Photos use the existing `profile-images/{uid}/{13-digit timestamp}_avatar-*`
Firebase Storage path, allowed image types and 5-MiB limit. Only public
`firebase.storageBucket` is added to Expo config; the matching validated Android
registration may supply that bucket when it is omitted. Uploading uses bounded
byte arrays and cancels on leaving the screen. Before committing only `photoURL`,
a Firestore transaction rechecks the current account's profile, approval, role
and exact email binding. It does not queue writes while offline. Session checks
discard old-account completions, and temporary native/web photo copies are
cleaned after selection/upload. A replaced photo is deleted only from the same
bucket and exact owner's profile-image leaf. An uncertain profile write retains
the new object because it may already be referenced. Production uploads are not
exercised by the synthetic harness; it keeps photo bytes in local fixture state.

Settings groups Update password, support actions and sign-out, without a push
notification preference. Support links use `https://wa.me/9677688959`,
`tel:+9677688959` and `mailto:support@neuroclarity.ai`. They open only on a user
tap and include no patient details or prefilled message. WhatsApp follows its
[official click-to-chat format](https://faq.whatsapp.com/5913398998672934/).
AppContext enforces current-account session boundaries and fresh authorizations.
Patient records, signed URLs, report passwords and registration drafts are not
persisted in application storage. Native auth uses encrypted SecureStore; web
preview authentication is memory-only. No public demo session is present.
The synthetic harness is a separate development-only
entry and never uploads photos to backend storage.

## Password update and screen actions

Settings opens a dedicated Update password form with old password, new password
and confirmation. Values remain masked, are never trimmed, and are cleared on
success or leaving the screen. The form requires at least eight characters,
matching confirmation and a password different from the old one. Firebase's
configured password policy remains authoritative. The provider uses
`reauthenticateWithCredential` with the current authenticated email and old
password, then rechecks the approved mobile session before `updatePassword`.
Account changes, revocation or cancellation stop the flow before a new write.
This follows the [Firebase password-update flow](https://firebase.google.com/docs/auth/web/manage-users#set_a_users_password).
Credentials never enter Firestore, application persistence, backend API bodies,
logs or test artifacts containing real credentials. Forgot-password recovery
on the signed-out screen remains a separate email-link flow.

Shared Screen footers keep main action buttons full-width at the bottom of the
viewport, outside scrolling content and above the keyboard, with bottom safe-area
spacing. They cover sign-in/recovery, account access, Patients (including iOS
bottom search), registration save, profile save, Settings sign-out, password
update and Inbox retry/pagination. Contextual file actions are stacked full-width
at the end of each file card; navigation icons remain in screen headers.

## APIs

Existing patient registry, file download, document upload/finalize and reset
contracts remain. The current-account gate is GET `/api/mobile/session`, which
includes current identity, client role and complete approval checks. A 403 for
an individual action rechecks this gate; only a successful check preserves the
workspace. Stale results cannot invalidate a replacement account.

Account-verification reads have a separate ordering counter from the stable
workspace key used by API requests and asynchronous work. Routine renewal for
the same approved user preserves that key. Sign-out, account replacement and
changes to approval, role or email binding invalidate old work. Provider-level
tests exercise token-observer callbacks as well as API retries.

- GET/PATCH `/api/mobile/notifications` reads and acknowledges server-persisted
  owner events, using bounded opaque pagination. The app no longer infers inbox
  events from loaded patient snapshots. Names are resolved from current owned
  patients; missing/deleting patients are not returned. No notification
  backfill or automatic retention policy is introduced.
- POST `/api/mobile/intake/extract` reads an already uploaded source photo or
  document and returns established clinical mapping plus transient review flags.
  The existing backend uses Claude for transcription and clinical mapping.
  Long requests use public `longRequestsBaseUrl`, the direct SSR HTTPS origin,
  to avoid Hosting's 60-second proxy timeout. Supported automatic formats are
  PDF/JPEG/PNG/WebP/TXT, bounded to 8 MiB/100,000 text characters. Unsupported or
  failed extraction still allows manual creation with the original retained.
- POST `/api/mobile/patients` forwards a forced-saved, allowlisted draft and
  original attachment to the existing createPatient function with the caller's
  token. The function remains authoritative for IDs, ownership, attestation,
  object claims and idempotency. Only the quick form's allowlisted identity and
  optional clinical fields are sent; imaging/submission remain website tasks.
  The backend's legacy `referral` source type is unchanged; registration labels
  use photo/document terminology.

A registration attempt retains its successful upload key and idempotency key on
retry. Confirmed rejection allows correction when no earlier uncertain write
exists; network/5xx uncertainty preserves the exact submitted attempt. Local
staging is cleaned on leaving the screen. No live patient writes occur in tests.

Home's **+ New Patient** opens a form with a left-aligned back arrow and a fixed
**Save** footer. Choose document, Take photo and Photos use single selection and
automatically upload/read the selected attachment. Upload percentage and reading
progress are distinct. Saving, editing and another selection wait for reading to
finish. Name, age and sex stay visible; the other four quick-form fields sit in
the collapsed **Clinical details (optional)** section. Manual registration also
works without an attachment.

Choosing a replacement attachment clears all previous patient details, including
manual corrections, and explains the reset before the automatic read/save.
Choosing the first attachment preserves existing manual entries. Cancelling or
rejecting a selection retains the existing source and fields. Late results are
ignored after leaving the screen or changing its source. Failed reading offers
retry or manual entry and still retains the original for saving. This prevents
details from one source being saved against another original document.

The patient registry reloads on navigation focus while preserving search and
status filters; blur invalidates/aborts the previous request. Inbox open actions
are scoped to the current focus period, so a delayed read acknowledgement
cannot redirect the user after they leave the screen.

## PDF and attachment behavior

PDF opening first refreshes the current patient and obtains a new authorized
link. react-native-pdf renders a temporary local copy, with TLS trust bypass
disabled, password support, page controls and native zoom. No external viewer
service receives the PDF. Original download/share and non-PDF opening retain platform
adapters. Closing removes the preview; a dedicated cache directory is also
swept before startup/account transitions, covering interrupted processes.
Persistent cache-cleanup failure blocks account entry. This is not an offline
patient vault. Browser preview embeds the authorized PDF directly.

Patient details pins compact demographics, a two-line clinical summary preview
and Inputs/Outputs tabs above the file list. Read more opens a scrollable clinical
details sheet with the full summary, clinical sections and case progress; Done
returns to the selected file tab. Long summaries do not grow the pinned preview.
Inputs has a fixed Add inputs action opening a category-review sheet. Documents
use the web categories clinical-profile, veeg, referral and other; videos use
eeg, veeg, semiology and other. A mixed batch validates every category and file
before traffic, then finalizes documents through POST
`/api/patients/{id}/documents` and videos through the existing POST
`/api/patients/{id}/videos` endpoint. Limits are 1–10 files per batch, 50 documents
and 10 videos per patient, 25 MiB per document/image, and 500 MiB per PPTX/video.
Supported videos are MP4, M4V, MOV, WebM, MKV and AVI. Native uploads stream from
temporary picker copies. Partial successes refresh the list; retry retains
successful PUT keys and skips finalized files. Leaving cancels pending tasks
and cleans local copies. Registration accepts documents and still photos; videos
remain a patient-input workflow after saving.

Outputs lists actual released PDFs and uploaded clinical reports, including
MELD/AID-HS reports when attached and the approved epiSOLVE report. No tool report
is synthesized. Doctors cannot upload admin-only clinical-report attachments.
Generated-report release checks are unchanged. Opening/downloading/sharing
rechecks the current account and fresh patient file membership; videos must
belong to that patient's videos array. Native Download / share uses the system
sheet (including Save to Files) after an authorized download and removes the
temporary file after dismissal. Browser builds download the original file.
Clinical details are available above either file tab. NC Studio and raw imaging remain outside mobile scope.

File galleries use a virtualized grid with All/PDFs/Photos/Videos filters. One
file-opening press target covers each preview/placeholder and its filename;
read-only thumbnail surfaces do not intercept native PDF/video touches. Failed
and not-yet-loaded previews retain the same open action. Opening feedback uses
the brain loader, and download/share remains a separate action on every file
card, including input photos and videos. The mobile card action uses the system
share sheet (and its available save destinations); gallery actions additionally
provide direct Photos/Gallery saving. All actions
continue through the existing fresh ownership and release checks. Settings
shows the configured version/build number to identify installed builds.
The Videos filter uses full-width thumbnails. Tapping a photo or video thumbnail
opens its full-screen gallery without an extra expand/open button. Photos
page horizontally through the patient's photos and start at the tapped item;
a counter and filename track the selected file. Photos support 1–5x pinch
zoom, double-tap zoom/Fit, bounded panning, plus/minus controls and Fit reset.
The pager yields one-finger drags to the photo while zoomed and restores
photo-swiping at Fit. Selecting another photo resets its view; exports keep
the original file bytes. Desktop viewers also support mouse dragging and
Control/Command + wheel zoom. Videos start playback after
that explicit tap. The top toolbar offers separate Share and Save actions. Only visible files in the focused,
foreground patient screen load automatic previews. Opening a modal, navigating
away, filtering or scrolling off a file disposes its preview/player. Video thumbnails
start paused and muted; opened videos use native controls/fullscreen, disable persistent
video caching and background/Picture-in-Picture playback. AVI and oversized
document/image files retain access to the original rather than auto-previewing.

`getFilePreview` shares an in-flight fresh-patient read across visible files,
then rechecks owner/release membership before each POST `/api/download-url`.
Every result remains bound to the current approved session. Stored bearer URLs
are never used for previews. Native image/PDF copies share the account-cleared
preview cache and are removed on preview disposal, including late downloads.
Web PDF previews embed the authorized document directly without a third-party
viewer; native PDFs use the existing renderer and disable link navigation.

The development-only fixture entry bundles demo PDFs, CC0 landscape photographs
and a silent H.264 clip under `e2e/fixtures/media/`; source/licensing notes are
in that directory's README. Samples never call patient APIs. Fixture-selected
files retain their actual bytes for preview and local save/share until logout
or fixture unmount, with no backend writes. Release builds exclude this entry.
Expo Video and Expo Asset are native dependencies; existing development clients
need a rebuild after installing these packages.

Gallery exports reauthorize the selected original before transfer and recheck
the account after every permission/download wait. Share opens the system file
share sheet; Save adds a copy to Photos/Gallery using Expo MediaLibrary's
`Asset.create`. iOS requests add-only permission only after Save; modern Android
uses app-owned MediaStore writes without library-read permissions. The Android
manifest blocks broad image/video/audio/location reads and keeps scoped
storage enabled via `config/withMediaSaving.cjs`, registered before other
plugins so its manifest action runs last. Temporary export copies are removed
after either action, including failures and stale/closed-gallery requests.

Browser Save downloads the original; browser Share uses the Web Share file API
when supported, never a bearer URL. Closing or backgrounding the gallery
cancels pending exports before any new external action. Swiping is locked
during an export so the action stays bound to the selected file.



## Notifications

Android registers a native FCM token through the existing revisioned device API
with `provider: fcm`; the server uses Firebase Admin Messaging directly. No Expo
account is needed. FCM unregistered devices are removed, transient errors retry,
and generic lockscreen content carries only opaque routing identifiers. Identity,
owner, expiry, revocation and patient availability are rechecked at delivery and
on tap. The same backend retains compatibility for legacy Expo-token devices.
Only successful server registration yields an enabled preference.

Production Android needs a production Firebase Android app/public registration
file and FCM sender IAM. iOS remote push requires paid membership and APNs setup;
a Personal Team binary cannot provide it. Do not copy development push config to
production or claim delivery was verified without a physical-device check.

## Rollout and verification

The new backend APIs/functions must be deployed before a production binary uses
them. No Firestore/Storage rule broadening is required: inbox data is server-only.
Backend deployment, production Android registration and operational push testing
require the intended environment and explicit deployment authorization.

Unit tests cover release/ownership, approval gates, source validation, retry
idempotency, PDF temporary-file lifecycle and auth/session races. Local Playwright
uses synthetic login/patients/inbox/registration and blocks external HTTP.
Native builds verify compilation; physical PDF rendering, crash-relaunch cleanup,
camera/provider uploads and push delivery need synthetic development-device QA.

## Form and keyboard behavior

Login and password reset trim surrounding email whitespace on blur and before
submission; passwords remain unchanged. The email keyboard's Next action moves
to Password. Password fields start masked and provide an accessible eye icon to
show or hide the unchanged value, including the native PDF password prompt.
Shared screens resize above the keyboard with safe-area offsets.
Fields notify their own screen of focus, and scrolling uses measured viewport
and keyboard bounds so long registration forms remain usable without moving
unrelated mounted screens. The native PDF password prompt has its own keyboard
avoidance and scrollable controls inside the modal.

Local Android checks on the Realme verified login, email trimming, patient
search, registration focus, multiline clinical fields and access to Save draft
using only the synthetic fixture harness. Browser checks cover compact phone
and desktop layouts, including a short viewport. Physical iPhone keyboard and
encrypted-PDF password behavior still need device verification.
