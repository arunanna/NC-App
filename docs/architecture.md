# Architecture and backend contracts

The app owns mobile presentation, Firebase client authentication and adapters.
The shared web/Firebase repo owns APIs, rules, workflow transitions and storage.
Navigation uses a root stack for Patients (registry/detail/registration), Inbox
and Account, with Settings opened from Profile. The registry has fixed top-right notification and profile icons
and a full-width bottom registration button. iOS search is docked above that
button with keyboard avoidance and bottom safe-area spacing; Android/web search
remains above the list. Inbox and Account return to the preserved patient stack.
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
- POST `/api/mobile/intake/extract` reads an already uploaded ordinary referral
  key and returns established clinical mapping plus transient review flags.
  Long requests use public `longRequestsBaseUrl`, the direct SSR HTTPS origin,
  to avoid Hosting's 60-second proxy timeout. Supported automatic formats are
  PDF/JPEG/PNG/WebP/TXT, bounded to 8 MiB/100,000 text characters. Unsupported or
  failed extraction still allows manual creation with the original retained.
- POST `/api/mobile/patients` forwards a forced-saved, allowlisted draft and
  original referral to the existing createPatient function with the caller's
  token. The function remains authoritative for IDs, ownership, attestation,
  object claims and idempotency. Only core fields actually reviewed on the
  quick form are sent; imaging/submission remain website tasks.

A registration attempt retains its successful upload key and idempotency key on
retry. Confirmed rejection allows correction when no earlier uncertain write
exists; network/5xx uncertainty preserves the exact submitted attempt. Local
staging is cleaned on leaving the screen. No live patient writes occur in tests.

Choosing a replacement referral clears all previous patient details, including
manual corrections, and explains the reset before the next read/save. Choosing
the first referral preserves existing manual entries. Cancelling or rejecting a
selection retains the existing source and fields. This prevents details from
one referral being saved against another original document.

The patient registry reloads on navigation focus while preserving search and
status filters; blur invalidates/aborts the previous request. Inbox open actions
are scoped to the current focus period, so a delayed read acknowledgement
cannot redirect the user after they leave the screen.

## PDF and attachment behavior

PDF opening first refreshes the current patient and obtains a new authorized
link. react-native-pdf renders a temporary local copy, with TLS trust bypass
disabled, password support, page controls and native zoom. No external viewer
service receives the PDF. Original Save and non-PDF opening retain platform
adapters. Closing removes the preview; a dedicated cache directory is also
swept before startup/account transitions, covering interrupted processes.
Persistent cache-cleanup failure blocks account entry. This is not an offline
patient vault. Browser preview embeds the authorized PDF directly.

Attachments retain existing ownership, types, limits and retry semantics:
1–10 files per batch, 50 per patient, 25 MiB per ordinary file and 500 MiB for
PPTX. Native upload streams from temporary picker copies. Doctors cannot upload
admin-only clinical-report attachments; existing uploaded clinical reports
appear under Reports. Generated report release restrictions are unchanged.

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
