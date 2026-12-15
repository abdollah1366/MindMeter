# Upload Security Report (Phase 13 remediation)

## F3 remediated: bounded streaming upload

Before: recordings route trusted `Content-Length`, then `req.formData()` buffered the whole
body before the 25 MB storage check — an authenticated patient could force unbounded memory
pressure with a lying/absent header.
After: `readBodyWithLimit` (`src/lib/moca/upload-guard.ts`) streams the body counting real
bytes and aborts past 30 MB (413); the bounded buffer is then parsed. Unit-tested
(stream under cap passes; over cap throws `BodyTooLargeError`).

## Malicious/malformed file behavior (verified by tests/probes)

| Case | Result |
|---|---|
| Oversized body (streamed) | 413 before parsing |
| Non-audio bytes with audio name | rejected by magic-byte sniff (saveMocaAudio) |
| SVG with script/handlers (admin upload) | sanitized before write; invalid SVG rejected outright |
| Path traversal in filenames | stored names are server-generated; admin uploads use registered filenames only |
| Wrong extension vs actual format | rejected (admin path) / re-typed from sniff (recordings path) |
| Session-stimulus files | never writable via upload; served only via authorized route |

## Verification summary

- Sniffing: magic bytes for audio (WebM/Ogg/WAV/MP3/M4A) and images (PNG/WebP/SVG).
- Size caps: recordings 30 MB transport / 25 MB storage; admin images 10 MB.
- Storage isolation: patient audio under private `uploads/` with `MOCA_AUDIO` kind and
  session scope; authorized/experimental trees separate; public tree holds only
  interface/practice deliveries.
- Audit: recording uploads, asset uploads (with SHA-256), stimulus views, exports logged.
- Residual LOW items carried from Phase 6: session-existence redirect oracle in reviewer
  actions; review-list titles for stale specialists. No independent certification claimed.
