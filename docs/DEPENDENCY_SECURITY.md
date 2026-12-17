# Dependency security notes

## SheetJS (`xlsx`)

The community SheetJS package has unpatched prototype-pollution and ReDoS advisories. It was removed from the project. Excel import/export now uses `exceljs`, with client-side limits of 10 MB, 10,000 rows, and 100 columns per imported workbook.

## Backend audit

`npm audit fix` was run and a direct `body-parser` dependency was declared. The critical `proxy-addr` advisory and the `decode-uri-component` chain were resolved. A targeted `decode-uri-component` override is retained because MinIO's transitive dependency otherwise selects a vulnerable release.

The remaining production audit findings are moderate advisories in transitive build/CLI dependencies:

- `typeorm` -> `glob` / `minimatch`
- `minio` -> `stream-json`

The suggested forced fixes would install TypeORM 1.x or downgrade MinIO, both breaking changes. They were not applied. Re-evaluate when compatible patched releases are available.

## Frontend audit

`npm audit --omit=dev` currently reports **0 production vulnerabilities**.

- Angular framework packages are aligned on patched `21.2.26`; CLI/build tooling is on `21.2.31`.
- Zone.js is aligned to `0.16.3`.
- A targeted `uuid@11.1.1` override keeps ExcelJS on a patched UUID implementation without downgrading ExcelJS.
- The remaining full-audit findings are moderate development-tooling advisories (glob/minimatch and related npm tooling); forced fixes would move the Angular CLI to a new major.

Run:

```bash
cd frontend
npm audit --omit=dev
```

Do not reintroduce SheetJS.

## Operational policy

- Run `npm audit --omit=dev` in both packages before deployment.
- Review advisories and apply compatible fixes.
- Do not use `npm audit fix --force` without testing and explicit approval.
- Keep lockfiles committed and use `npm ci` in CI and images.
