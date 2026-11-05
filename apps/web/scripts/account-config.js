// This configuration is public. Never accept Clerk secret keys or credentials.
export const CLERK_JS_VERSION = '6.42.2';
export const CLERK_UI_VERSION = '1.42.3';
export const offlinePolicy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
export function accountConfig(env = process.env) {
  const key = env.WEB_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
  const api = env.WEB_PUBLIC_API_BASE_URL || '';
  if (!key && !api) return { enabled: false };
  if (!/^pk_(test|live)_[A-Za-z0-9+/=]+$/u.test(key)) throw new Error('Invalid public Clerk key');
  const host = Buffer.from(key.split('_')[2], 'base64').toString('utf8').replace(/\$$/u, '');
  if (!/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/u.test(host)) throw new Error('Invalid Clerk host');
  const url = new URL(api);
  if (url.origin !== api || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) throw new Error('API must be an exact HTTPS origin (HTTP allowed only for localhost)');
  return { enabled: true, publishableKey: key, clerkOrigin: `https://${host}`, apiOrigin: api, clerkVersion: CLERK_JS_VERSION, uiVersion: CLERK_UI_VERSION };
}
export function accountPolicy(config) {
  if (!config.enabled) return offlinePolicy;
  return `default-src 'self'; script-src 'self' ${config.clerkOrigin}; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: ${config.clerkOrigin} https://img.clerk.com; connect-src 'self' ${config.clerkOrigin} ${config.apiOrigin}; frame-src 'self' ${config.clerkOrigin}; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self' ${config.clerkOrigin}`;
}
