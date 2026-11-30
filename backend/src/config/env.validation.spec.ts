import { validateEnv } from './env.validation';

describe('environment validation', () => {
  const base = {
    DB_HOST: 'localhost',
    DB_USER: 'postgres',
    DB_NAME: 'it_assets',
    MINIO_ACCESS_KEY: 'production-access-key',
    MINIO_SECRET_KEY: 'production-secret-key',
  };

  it('requires a JWT secret in production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow(/JWT_SECRET is required/);
  });

  it('rejects the example JWT secret in production', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'super_secret_jwt_key_please_change_in_production',
    })).toThrow(/changed from the example value/);
  });

  it('rejects the current JWT placeholder in production', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'replace_with_at_least_16_characters',
    })).toThrow(/JWT_SECRET must be changed/);
  });

  it.each(['replace_me', 'minioadmin'])('rejects the MinIO placeholder %s in production', (secret) => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'a-secure-production-secret-value',
      MINIO_ACCESS_KEY: secret,
    })).toThrow(/MINIO_ACCESS_KEY must be changed/);
  });

  it('requires explicit MinIO credentials in production', () => {
    expect(() => validateEnv({
      ...base,
      NODE_ENV: 'production',
      JWT_SECRET: 'a-secure-production-secret-value',
      MINIO_ACCESS_KEY: '',
      MINIO_SECRET_KEY: '',
    })).toThrow(/MINIO_ACCESS_KEY must be changed/);
  });

  it('generates a development secret when none is provided', () => {
    const config = validateEnv({ ...base, NODE_ENV: 'development' });
    expect(config.JWT_SECRET).toEqual(expect.any(String));
    expect(String(config.JWT_SECRET).length).toBeGreaterThanOrEqual(32);
  });
});
