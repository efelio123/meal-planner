import config from './config.js';
import { createSupportController, createSupportSender } from './model.js';

const form = document.querySelector('#support-form');
const button = form.querySelector('[type="submit"]');
const fields = form.querySelector('fieldset');
const feedback = document.querySelector('#support-feedback');
const availability = document.querySelector('#support-availability');
const captchaContainer = document.querySelector('#support-captcha');
const captchaNotice = document.querySelector('#captcha-notice');
const errorKeys = ['name', 'email', 'topic', 'message', 'captcha'];
let widget;
let captchaReady = false;
const controller = createSupportController({ config,
  send: config.enabled ? createSupportSender(config) : undefined,
  onChange(state) {
    const busy = state.phase === 'sending';
    form.setAttribute('aria-busy', String(busy));
    fields.disabled = busy;
    button.disabled = busy || !config.enabled || !captchaReady;
    button.textContent = busy ? 'Submitting…' : 'Send message';
    feedback.textContent = state.message;
    feedback.dataset.phase = state.phase;
    for (const key of errorKeys) {
      document.querySelector(`#support-${key}-error`).textContent = state.errors[key] || '';
      form.elements.namedItem(key)?.setAttribute('aria-invalid', String(Boolean(state.errors[key])));
    }
    if (state.phase === 'invalid') {
      const first = errorKeys.find(key => state.errors[key]);
      if (first === 'captcha') captchaContainer.focus();
      else if (first) form.elements.namedItem(first).focus();
      else feedback.focus();
    } else if (state.phase === 'error' || state.phase === 'submitted') feedback.focus();
  },
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  const token = captchaReady ? window.grecaptcha.getResponse(widget) : '';
  const accepted = await controller.submit(values, token);
  if (accepted) form.reset();
  if (config.enabled && captchaReady && controller.state.phase !== 'sending') window.grecaptcha.reset(widget);
});

if (config.enabled) {
  availability.hidden = true;
  captchaNotice.hidden = false;
  function challengeError() {
    captchaReady = false;
    button.disabled = true;
    document.querySelector('#support-captcha-error').textContent = 'The spam check could not load. Check your connection and reload this page to try again. Your message has not been sent.';
  }
  function renderChallenge() {
    try {
      widget = window.grecaptcha.render(captchaContainer, { sitekey: config.captchaSiteKey, size: 'compact',
        callback: () => { document.querySelector('#support-captcha-error').textContent = ''; },
        'expired-callback': () => { document.querySelector('#support-captcha-error').textContent = 'The spam check expired. Please complete it again.'; },
        'error-callback': challengeError,
      });
      captchaReady = true;
      button.disabled = false;
    } catch { challengeError(); }
  }
  // Explicit rendering is supported by reCAPTCHA v2; no inline callbacks or extra library.
  if (window.grecaptcha?.render) renderChallenge();
  else {
    const script = document.createElement('script');
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
    script.async = true;
    script.onload = () => window.grecaptcha?.ready ? window.grecaptcha.ready(renderChallenge) : challengeError();
    script.onerror = challengeError;
    document.head.append(script);
  }
}
