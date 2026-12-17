module.exports = {
  apps: [
    {
      name: 'it-assets-backend',
      script: 'dist/main.js',
      cwd: __dirname,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HTTPS_ENABLED: 'true',
        HTTPS_KEY_PATH: 'secrets/dev.key',
        HTTPS_CERT_PATH: 'secrets/dev.crt',
        CORS_ORIGINS: [
          'https://192.168.0.102',
          'https://192.168.0.103',
          'https://192.168.41.170',
          'http://192.168.0.102',
          'http://192.168.41.170',
          'https://localhost',
          'http://localhost',
        ].join(','),
      },
    },
  ],
};
