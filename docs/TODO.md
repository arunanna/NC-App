# Mobile app TODO

## Device verification and release follow-up — 19 December 2026

- [ ] Legacy PDF passwords — deferred: user confirmed that passwords are supplied automatically; existing files remain protected. Remove passwords from stored PDFs and update obsolete password metadata/labels in a later authorized task. No production file changes are authorized by this TODO.
- [x] Basic Android PDF/image viewing and uploading — confirmed by the user.
- [ ] Android push: permission, real delivery and notification-to-patient navigation using synthetic development data.
- [ ] iPhone push: paid Apple Developer membership and APNs configuration.
- [x] Basic iPhone PDF uploading and viewing, and image uploading — confirmed by the user. The rejected file was an unsupported Apple Pages document, not a PDF.
- [ ] Remaining iPhone hands-on checks: image viewing, keyboard visibility and password visibility control.
- [ ] PDF reader: native zoom/page controls and temporary-file cleanup after close, account changes and process termination on both platforms.
- [x] Basic patient quick registration — confirmed working by the user.
- [x] Referral PDF reading: user confirmed iPhone reading works but takes time. Android native selection, device upload and field population passed with a synthetic PDF and development service (extraction approximately 14 seconds for the small test PDF).
- [ ] Improve referral-reading progress/latency feedback; retain as a later improvement per user.
- [ ] Verify interrupted-network registration retries using synthetic development data.
- [ ] Upload resilience: interrupted uploads, retries and camera/provider paths beyond the basic Android flow confirmed above.
- [ ] Distribution: store signing and Android/iOS release distribution, including TestFlight where applicable.
- [ ] Anonymize the screenshot set before external sharing.

## Code-review findings — fixed

See `code-review-2026-12-19.md` for evidence, source references and verification.

- [x] P1: prevent referral A's extracted details from being saved with replacement referral B. Replacement clears the previous details with an explanatory notice.
- [x] P2: separate stable account/workspace identity from token-verification revisions so token renewal does not interrupt its own API retry. Logout, account changes and access revocations still invalidate old work.
- [x] P2: refresh/invalidate patient list on return after registration or detail updates, preserving search and status filters.
- [x] P2: invalidate delayed Inbox open operations when leaving the tab.
