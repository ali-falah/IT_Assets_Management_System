# Audit remediation summary

## Scope adjustment

At the user's request, the pre-change database backup was restored. Maintenance UI/lifecycle tracking, warranty alerts, warranty data, and inventory/maintenance reports were removed full-stack. Retained migrations were reapplied for notifications, attachments, profile/security, purchase fields, and the other remaining fixes. The existing `maintenance` status master-data row is preserved because 10 assets reference it. Defensive activity filters and generic status colors may still recognize that legacy status, but no maintenance lifecycle code, UI, API, entity, warranty field, alert, or report remains.

## Database safety

- PostgreSQL backup created before changes: `backups/it_assets_20261126_113915.dump`.
- SHA-256: `821d061a58a429a1b23c53af785e4c288870f95d7007e3dc0f3b01065eeb6a21`.
- Backup verified with `pg_restore --list`; file permissions are `0600`.
- Post-remediation backup: `backups/it_assets_post_remediation_20261126_125528.dump` (SHA-256 `a54535a3ee011298808f1c872217b3cc1bc58f7dc28263645da1bc9b123c0189`).
- Post-removal backup: `backups/it_assets_post_removal_20261126_131643.dump` (SHA-256 `b1d6e9f746862fb543d1790751dfa716e44b8a1901c49977b018298518ab7315`).
- Idempotent schema and role/status seed migrations were applied successfully. No migrations are pending.

## Security

- Removed public registration; user creation is admin-only.
- Password hashes are excluded from selection and serialization.
- Logout now revokes JWTs; password/role/deactivation changes invalidate existing sessions.
- Inactive users cannot log in.
- Self-deletion and last-admin protections use the correct JWT identity.
- Added Helmet, strict CORS allowlisting, login/user-creation throttling, environment validation, and production fail-closed TLS configuration.
- Removed stored-XSS sinks in grid renderers, dialogs, toastr messages, assignment confirmations, and labels.
- Private MinIO storage with authenticated image/attachment downloads, upload validation, and sanitized object keys.
- Offline queue excludes auth, credentials, and file uploads; supports idempotent replay and clears session data on logout/401.
- Authenticated API responses are no longer cached by the service worker.

## Data integrity and auditing

- Strict user update DTOs replace mass assignment.
- Assignment creation no longer duplicates history or leaves orphan records before asset validation.
- Asset create/update/delete and user delete handle related records safely.
- Master-data deletion returns clear conflicts for in-use records.
- Serial numbers are normalized and have an explicit lookup endpoint.
- Actor-aware activity logs and in-app notifications cover asset, assignment, attachment, and user events.
- Reviewed regressions were fixed: same-origin bearer-token attachment, Express 5 file downloads, activity query validation, unconditional logout cleanup, atomic idempotency locks, persistent Redis, compiled Docker migration/seed commands, canonical-role rename protection, dotenv-before-HTTPS loading, and configurable proxy trust.
- Pagination/page-size caps and database indexes were added.

## Product features

- Profile/change-password flow.
- Purchase, cost, vendor, and model fields.
- Assignment history in the asset drawer.
- In-app notification center.
- Asset attachments up to 10 MB.
- Authenticated private asset-image previews.
- ExcelJS-based import/export with file/row/column limits; SheetJS removed.

## Engineering baseline

- Backend and frontend unit tests added.
- GitHub Actions CI workflow added.
- Backend/frontend Dockerfiles, Compose stack, and container nginx config added.
- README, backend README, environment example, backup/restore guide, security checklist, and dependency notes updated.

## Verification

- Backend TypeScript: passed.
- Backend Jest: 15 suites, 29 tests passed.
- Frontend application/spec TypeScript: passed.
- Angular template compiler: passed with one known false-positive warning for the TS-referenced AG Grid cell editor.
- Frontend Karma: 37/37 tests passed. Brave/Karma does not self-exit, so the local wrapper times out after printing `TOTAL: 37 SUCCESS`.
- Runtime smoke tests: login, logout revocation, inactive-user rejection, idempotent user creation, password-hash exclusion, attachment roundtrip, activity-log querying, private-image wildcard downloads, wrong-password 403 handling, removed routes/fields, and notifications passed.
- `git diff --check`: passed.
- Frontend `npm audit --omit=dev`: 0 vulnerabilities.
- Backend `npm audit --omit=dev`: 5 moderate transitive findings remain in TypeORM glob/minimatch and MinIO stream-json; forced fixes are breaking and are documented in `DEPENDENCY_SECURITY.md`.
- Docker Compose configuration validated with a test JWT secret; images were not built.

## Intentionally skipped

- Soft delete/restore was skipped by user choice.
