import { readFileSync, existsSync } from 'node:fs';

// Minimal .env loader (no dependency). Real environment variables win.
if (existsSync(new URL('../.env', import.meta.url))) {
  for (const line of readFileSync(new URL('../.env', import.meta.url), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const env = (k: string, d = '') => process.env[k] ?? d;
const bool = (k: string, d: boolean) => (process.env[k] === undefined ? d : ['1', 'true', 'yes'].includes(process.env[k]!.toLowerCase()));

export const config = {
  port: Number(env('PORT', '4000')),
  /** Public HTTPS origin of this server, used for payment page links and Apple Pay. */
  publicUrl: env('PUBLIC_URL', 'http://localhost:4000'),
  dbPath: env('DB_PATH', 'data/fastride.db'),
  /** Comma-separated origins allowed to call the API from a browser (Expo web). */
  corsOrigins: env('CORS_ORIGINS', 'http://localhost:8081,http://localhost:8099').split(',').map((s) => s.trim()),
  /** Dev only: accept code 000000 and log codes instead of sending SMS. */
  devAuth: bool('DEV_AUTH', !process.env.TWILIO_ACCOUNT_SID),
  /** Dev only: seeded "simulated" chauffeurs drive themselves once ops assigns them. */
  simulateDrivers: bool('SIMULATE_DRIVERS', true),
  simSpeed: Number(env('SIM_SPEED', '1')),
  twilio: { accountSid: env('TWILIO_ACCOUNT_SID'), authToken: env('TWILIO_AUTH_TOKEN'), verifySid: env('TWILIO_VERIFY_SERVICE_SID') },
  apple: { bundleId: env('APPLE_BUNDLE_ID', 'com.fastride.rider'), merchantDomainFile: env('APPLE_PAY_DOMAIN_FILE') },
  googleMapsKey: env('GOOGLE_MAPS_API_KEY'),
  payanywhere: {
    /** mock: no real charges (default). sandbox / production: call North's gateway. */
    mode: env('PAYANYWHERE_MODE', 'mock') as 'mock' | 'sandbox' | 'production',
    mid: env('PAYANYWHERE_MID'),
    gatewayPublicKey: env('PAYANYWHERE_GATEWAY_PUBLIC_KEY'),
    appSource: env('PAYANYWHERE_APPSOURCE'),
    /** JSON body for POST /auth exactly as North specifies for your API account. */
    authBody: env('PAYANYWHERE_AUTH_JSON'),
    sdkUrl: env('PAYANYWHERE_SDK_URL', 'https://sdk.paymentshub.dev/pay-now.min.js'),
  },
};

export const payanywhereBaseUrl = () => (config.payanywhere.mode === 'production' ? 'https://proxy.payanywhere.com' : 'https://proxy.payanywhere.dev');
