# NeuroClarity mobile code review — 19 December 2026

Reviewed mobile commit `865c695`, including application state/session handling,
screens/navigation, domain logic, native/web file and notification services,
configuration/build entry points and existing tests. No application source was
changed during the review. The findings below record the original review;
the resolution section records the subsequent fixes.

## Confirmed findings

### P1 — A replacement referral can retain another referral's patient details

`src/screens/RegisterPatientScreen.jsx:25` replaces the source file without
clearing its previously extracted values. At line 36, all nonempty existing
fields override the next extraction. Read synthetic referral A, select and read
B, then save: A's demographics are paired with B's original referral. The local
component-callback reproduction confirmed this exact payload mismatch.

Track extracted versus manually edited values and explicitly reset or reconcile
them when the source changes. Add a regression covering A → B and the saved
payload. This should be fixed before relying on replacement-source extraction.

### P2 — Same-user token refresh interrupts its own API retry

`src/state/AppContext.jsx:66` uses the account-verification revision as the API
session key. `loadSession` increments it at line 75 even for the same user; the
token observer invokes that path at line 100. When the API refreshes an expired
token after a 401, the observer changes the revision and the API client rejects
the request as a changed session before sending its retry. Foreground
revalidation can also invalidate operations already in flight.

The reproduction executed the actual provider and API client with a synthetic
token observer: the first request returned 401, refresh notified the same user,
and only one fetch occurred before a session-changed error. Separate stable
workspace identity from verification-request ordering, while retaining account
switch and approval-revocation protections. Add provider-level coverage; the
existing API-client tests do not wire in the provider's token observer.

### P2 — Patient list does not refresh when returning after registration

`src/screens/PatientsScreen.jsx:43` loads only when query dependencies change.
The list remains mounted while registration replaces its route with patient
detail (`RegisterPatientScreen.jsx:15`). Returning to the list does not fetch the
new saved patient or refreshed status/report counts. The local reproduction
confirmed an unchanged list and no second request after a simulated return.

Refresh or invalidate on navigation focus while preserving filters and existing
request cancellation. Cover save → detail → back and changed detail → back.

### P2 — Delayed inbox open can redirect after the user changes tabs

`src/screens/InboxScreen.jsx:20` navigates after awaiting the read acknowledgement
and checks only whether the component is mounted. Bottom tabs retain the Inbox
component, so a delayed response can move the user away from Account or another
patient. A deferred-acknowledgement reproduction confirmed the late navigation.

Cancel/invalidate open operations on blur and verify the active operation before
navigating. Add a delayed-response/tab-switch regression.

## Verification

- `EXPO_NO_DOTENV=1 npm test`: 77 passed, no failures or skips.
- `EXPO_NO_DOTENV=1 npm run lint`: passed.
- `npm run export:web` with dotenv/telemetry disabled and Expo offline: passed.
- `npm run export:native` with the same environment: Android/iOS bundles passed.
- Local Playwright synthetic workflow: 2 passed (phone and desktop), external
  HTTP blocked. Executed from the matching isolated mobile staging source.
- `/private/tmp/nc-app-audit-repros.cjs`: four targeted reproductions confirmed
  the findings. These execute application callbacks using synthetic hook/native
  stubs; they do not substitute for native rendering/device tests.

No additional material security issue was confirmed in the assigned domain and
service review. This is a bounded source review, not a security certification.
No production test requests, deployment or real-patient mutations were performed.
Legacy PDF password removal is explicitly deferred by the user.

User-confirmed checks: basic Android PDF/image uploads and viewing; iPhone PDF
uploads/viewing and image uploads; basic quick registration; iPhone referral
reading works but is slow. PDF cleanup, push delivery, interrupted retries and
store distribution retain the remaining device/release gaps in `docs/TODO.md`.

## Android referral device check

On the connected Realme, a temporary local debug harness exercised the actual
native Choose referral picker, attachment upload and registration screen using
a synthetic PDF. The local bridge used a temporary approved account only in
`nc-web-dev`; it rejected any filename except the designated synthetic source.
The PDF was selected from Downloads, uploaded from the device, and read through
the development extraction API. HTTP 200 returned the expected synthetic name,
age 21 and sex; these values populated the native fields. Upload URL setup took
7.4 seconds and extraction took 13.8 seconds for the small one-page PDF.

This verifies the native picker/upload/extraction path, not the production
authentication/foreground lifecycle implicated in the token-revision finding.
No clinical draft was submitted in the device check. Synthetic server resources
were cleaned using the existing owner deletion path; normal release app and
the original local test fixture were restored afterward. A temporary synthetic
cleanup record was used solely to delete the uploaded development object.

## Resolution — 19 December 2026

All four findings were subsequently fixed in the mobile source:

- Replacing an existing referral clears all patient fields, including manual
  corrections, with an explicit notice. First-source manual entries and
  rejected/cancelled selections retain their existing behavior.
- API and callback guards use the stable workspace key, while the verification
  counter orders account reads. Access changes rotate the key; logout and
  account replacement still reject stale results. Added 11 tests that execute
  the actual provider callbacks with mocked Firebase/native boundaries.
- Registry loads on navigation focus and invalidates/aborts old reads on blur,
  preserving search and status filters.
- Inbox read acknowledgement can no longer navigate after the originating
  focus period ends, and reopening the tab resets its local pending state.

Verification: 88 unit tests passed, lint passed, and all eight synthetic browser
cases passed across phone and desktop. Regression cases cover saved-patient
visibility on return, detail/server updates with filters, replacement-source
payload isolation and rejected selection, and delayed inbox acknowledgements.
Android and iPhone release builds succeeded. Release bundles were checked to
exclude the synthetic fixture hooks. Final read-only review found no remaining
material findings in these changes. No backend deployment or production test
mutations were performed. The separate legacy PDF password-removal task remains
deferred.
