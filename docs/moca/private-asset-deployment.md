# Private Asset Deployment Package (Phase 11)

Tool: `scripts/package-private-assets.py` (stdlib zip + SHA-256 manifest).

## Build

```
python scripts/package-private-assets.py
# -> dist/moca-private-assets.zip  (12 files this phase, ~911 KB)
```

Contents (only these trees are collected):
- `uploads/moca-experimental/**` — naming stimuli + reconstructed cube (private)
- `uploads/moca-authorized/**` — empty until an authorized import exists
- `public/moca-assets/interface/*.webp` — public interface deliveries (for completeness)
- `MANIFEST.json` — per-file SHA-256 + sizes

Patient recordings (`uploads/<storedAs>` root files), transcripts and any identifiers are
**excluded by construction** (only the two asset trees are walked). A guard refuses to
package any `moca-experimental` file under a public path. `dist/` is gitignored;
`uploads/` was already gitignored, so protected assets cannot enter Git accidentally.

## Restore & verify (Linux or Windows)

```
python scripts/package-private-assets.py --verify dist/moca-private-assets.zip
unzip dist/moca-private-assets.zip -d <restore-root>
# then place moca-experimental/ + moca-authorized/ under the app's uploads/ dir
npm run moca:assets:check     # must report the assets AVAILABLE
```

Phase-11 verification result: `VERIFY OK` (12 files, all hashes match).

## Readiness gate

Deployment is ready only when `moca:assets:check` reports every required non-clinical asset
AVAILABLE **and** the package verifies. Clinical readiness additionally requires the
authorized-content gates in clinical-release-gates.md — a package containing only
experimental/demo assets never satisfies them. The package is never uploaded or deployed
automatically by any script in this repository.
