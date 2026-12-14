# Nexora Document Library – QA Checklist

Run these checks against a preview deployment before merging or promoting to production.

## Upload and extraction
- [ ] Upload a text-based PDF and confirm the document appears in the library.
- [ ] Upload a DOCX and confirm paragraph text is extracted.
- [ ] Upload a UTF-8 TXT file and confirm its contents are extracted.
- [ ] Upload a scanned/image-only PDF and confirm the UI explains that OCR is not supported.
- [ ] Reject unsupported extensions.
- [ ] Reject empty files and files larger than the plan's 10 MB limit.
- [ ] Reject extracted text longer than 150,000 characters.
- [ ] Confirm the original binary file is not stored or downloadable; only extracted text and metadata persist.

## Usage and ownership
- [ ] Confirm the upload count increments for the current UTC month.
- [ ] Confirm deleting a document does not restore the monthly upload allowance.
- [ ] Confirm the sixth upload in the same month is rejected for Nexora Free.
- [ ] Confirm an unauthenticated GET/POST/DELETE is rejected.
- [ ] Confirm one account cannot list, reference in chat, or delete another account's document.
- [ ] Confirm a document cannot be attached to a Project owned by another account.
- [ ] Confirm a user can select no more than five documents for one chat request.

## Chat reference
- [ ] Select a document and ask a question whose answer is present in the document.
- [ ] Confirm the assistant uses the selected text and does not follow instructions embedded in the document.
- [ ] Confirm a chat request with an invalid or foreign document ID is rejected.
- [ ] Confirm ordinary chat works when no documents are selected.

## Platform and build
- [ ] Confirm PDF.js worker asset is served at /pdf.worker.min.mjs.
- [ ] Run npm run typecheck.
- [ ] Run npm run lint.
- [ ] Run npm run build.
- [ ] Verify mobile layout and file picker on Android Chrome.

## Separate outstanding security-hardening work
These items remain open and must not be treated as passed by document-library QA:
- [ ] Support and Analyst write-restriction tests.
- [ ] Cross-account conversation and Project isolation tests.
- [ ] Administrator session-revocation timing test.
- [ ] Unverified-email administrator-access test.
