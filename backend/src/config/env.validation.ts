import { randomBytes } from 'crypto';

function parseBoolean(value: unknown, name: string): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  if (value === 'true' || value === 'false') return value === 'true';
  throw new Error(`${name} must be "true" or "false"`);
}

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const required = ['DB_HOST', 'DB_USER', 'DB_NAME'];

  for (const key of required) {
    if (!config[key] || String(config[key]).trim() === '') {
      errors.push(`${key} is required`);
    }
  }

  const dbPort = config.DB_PORT ?? 5432;
  if (!Number.isInteger(Number(dbPort)) || Number(dbPort) < 1 || Number(dbPort) > 65535) {
    errors.push('DB_PORT must be an integer between 1 and 65535');
  }

  if (config.JWT_SECRET && String(config.JWT_SECRET).length < 16) {
    errors.push('JWT_SECRET must contain at least 16 characters');
  }
  if (config.NODE_ENV === 'production') {
    const placeholderSecrets = new Set([
      'super_secret_jwt_key_please_change_in_production',
      'replace_with_at_least_16_characters',
    ]);
    if (placeholderSecrets.has(String(config.JWT_SECRET ?? ''))) {
      errors.push('JWT_SECRET must be changed from the example value in production');
    }

    for (const key of ['MINIO_ACCESS_KEY', 'MINIO_SECRET_KEY']) {
      if (!config[key] || ['replace_me', 'minioadmin'].includes(String(config[key]))) {
        errors.push(`${key} must be changed from its placeholder value in production`);
      }
    }
  }

  try {
    parseBoolean(config.HTTPS_ENABLED, 'HTTPS_ENABLED');
    parseBoolean(config.MINIO_USE_SSL, 'MINIO_USE_SSL');
  } catch (error) {
    errors.push((error as Error).message);
  }

  const port = config.PORT ?? 3000;
  if (!Number.isInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration: ${errors.join('; ')}`);
  }

  if (!config.JWT_SECRET) {
    if (config.NODE_ENV === 'production') {
      throw new Error('Invalid environment configuration: JWT_SECRET is required in production');
    }
    config.JWT_SECRET = randomBytes(32).toString('hex');
  }

  return config;
}
