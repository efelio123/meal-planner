import { offlinePolicy } from './account-config.js';

// Only public identifiers belong here. The recipient and CAPTCHA secret stay at Formspree.
export function supportConfig(env = process.env) {
  const formId = env.WEB_PUBLIC_SUPPORT_FORM_ID || '';
  const captchaSiteKey = env.WEB_PUBLIC_SUPPORT_CAPTCHA_SITE_KEY || '';
  if (!formId && !captchaSiteKey) return { enabled: false };
  if (!/^[a-zA-Z0-9]{8,32}$/u.test(formId)) throw new Error('Support needs a valid public Formspree form ID');
  if (!/^[a-zA-Z0-9_-]{20,100}$/u.test(captchaSiteKey)) throw new Error('Support needs a public reCAPTCHA v2 site key');
  return { enabled: true, formId, captchaSiteKey };
}

export function supportPolicy(config) {
  if (!config.enabled) return offlinePolicy;
  return offlinePolicy
    .replace("script-src 'self'", "script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/")
    .replace("connect-src 'none'", 'connect-src https://formspree.io https://www.google.com/recaptcha/')
    + '; frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/';
}
