import { existsSync } from 'fs';
import { config } from 'dotenv';

/**
 * Env files in priority order (first wins). Development loads
 * `.env.development.local`, so local work can point at its own database
 * without changing the production `.env`.
 */
export function envFileCandidates(): string[] {
  const environment = process.env.NODE_ENV || 'development';
  return [
    `.env.${environment}.local`,
    '.env.local',
    `.env.${environment}`,
    '.env',
  ];
}

/** Load the same env files for CLI scripts (migrations, seeds) as the app. */
export function loadEnvFiles(): void {
  for (const file of envFileCandidates()) {
    if (existsSync(file)) {
      config({ path: file, override: false });
    }
  }
}
