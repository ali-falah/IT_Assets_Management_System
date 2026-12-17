# Security verification checklist

Run these checks after the remediation changes are deployed to a test environment. Use disposable test accounts and do not commit credentials.

## Authentication and authorization

- `POST /auth/register` is removed or cannot create a privileged user. Attempting `role: "admin"` must never create an admin.
- `POST /users` requires an authenticated admin.
- Login rejects a user whose `isActive` value is `false`.
- A valid admin cannot delete their own account or the last remaining admin.
- Changing/deactivating a role cannot lock out the final administrator.
- Canonical system roles cannot be renamed.

## Password handling

- `GET /users`, `GET /users/:id`, `GET /assets`, `GET /assets/:id`, and dashboard responses contain no `passwordHash` field.
- Redis-cached asset responses contain no password hashes.
- Registration/admin-created-user responses contain no password hashes.
- `PATCH /users/:id` rejects unknown/mass-assignment fields.
- Change-password requires the current password and revokes or expires the old token.

## Logout and tokens

- A token works before `POST /auth/logout`.
- The same token receives `401` immediately after logout.
- Expired and malformed tokens are rejected by the API.
- The frontend guard redirects expired/malformed sessions to login.
- Logging out clears auth state, service-worker API caches, and offline session data.

## Stored XSS

Create an asset/user with a harmless HTML-looking test value such as `<b>test</b>` and verify it is displayed as text in:

- AG Grid serial/email/category/location/status cells.
- Delete and assignment confirmation dialogs.
- Toastr undo messages.
- Asset drawer assignment confirmation.
- Notifications and activity descriptions.

No markup should execute or render as HTML.

## Offline queue

- Login requests are never written to the offline queue.
- Plaintext passwords and Authorization headers are not present in localStorage.
- File/FormData uploads are not queued as JSON.
- Replaying a queued request does not duplicate a create operation.
- One 4xx response does not prevent later queued operations from being attempted.
- Offline login does not navigate into the app with an undefined token.

## Uploads and attachments

- Unauthorized roles cannot upload asset images or attachments.
- Files larger than 10 MB are rejected.
- Filenames are sanitized and cannot choose an arbitrary object key/path.
- Stored files are not publicly readable without an authenticated download request.
- Attachment download works for authorized users and is absent after deletion.

## Offline idempotency

- Replayed POST requests include an `Idempotency-Key`.
- Concurrent replays with the same key execute once.
- Replaying the same queued create returns the original result instead of creating a duplicate.
- Idempotency records are scoped by user, method, URL, and key and expire after 24 hours.
- Redis persistence is enabled so blacklists and idempotency records survive restarts.

## Token scope

- Authorization headers are attached only to the configured API origin.
- Attacker-controlled absolute image/file URLs never receive bearer tokens.

## Transport and configuration

- Production uses HTTPS at the trusted proxy or directly.
- The API refuses to start with a missing/default production JWT secret.
- CORS is restricted to configured origins.
- Login and registration are rate-limited.
- Swagger is disabled or protected in production according to policy.
- Security headers are present on the frontend and API.
