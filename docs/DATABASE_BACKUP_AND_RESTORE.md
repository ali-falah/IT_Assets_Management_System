# Database backup and restore

## Backup

From the repository root:

```bash
set -a
source backend/.env
set +a

mkdir -p backups
stamp=$(date +%Y%m%d_%H%M%S)
file="backups/it_assets_${stamp}.dump"

PGPASSWORD="$DB_PASS" pg_dump \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --format=custom \
  --no-owner \
  --no-acl \
  --file="$file"

PGPASSWORD="$DB_PASS" pg_restore --list "$file" >/dev/null
sha256sum "$file"
```

`pg_dump --format=custom` creates a portable archive that can be restored with `pg_restore`. Always verify the archive and keep the SHA-256 checksum with it.

The repository ignores the `backups/` directory so database contents are never committed.

## Restore

Restoring is destructive. Stop the backend first, use an empty target database (or a confirmed restore target), and keep the pre-restore backup.

```bash
set -a
source backend/.env
set +a

PGPASSWORD="$DB_PASS" pg_restore \
  --host="$DB_HOST" \
  --port="$DB_PORT" \
  --username="$DB_USER" \
  --dbname="$DB_NAME" \
  --clean --if-exists \
  --no-owner --no-acl \
  "backups/it_assets_YYYYMMDD_HHMMSS.dump"
```

Do not restore into a database that contains data you need unless you have made another backup.

If you must recreate an empty database and PostgreSQL reports a `template1` collation mismatch, create it from `template0`:

```bash
createdb --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" --template=template0 "$DB_NAME"
```

## Collation warning

If PostgreSQL reports:

```text
database "it_assets" has a collation version mismatch
```

the backup is still valid, but the database was created with a different OS collation version. Rebuild affected indexes on a maintenance window, or recreate the database on the matching PostgreSQL/OS image before applying migrations.
