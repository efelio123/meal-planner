export const topics = { help: 'Help', problem: 'Report a problem', privacy: 'Privacy or data request' };
export const unavailableMessage = 'The contact form is not accepting messages during this private preview. You can still browse the help below.';

export function validateMessage(values) {
  const fields = Object.fromEntries(['name', 'email', 'topic', 'message', '_gotcha'].map(key => [key, typeof values[key] === 'string' ? values[key].trim() : '']));
  const errors = {};
  if (fields.name.length > 80 || /[\u0000-\u001f\u007f]/u.test(fields.name)) errors.name = 'Use a name of up to 80 characters.';
  if (fields.email.length > 254 || /[\u0000-\u001f\u007f]/u.test(fields.email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(fields.email)) errors.email = 'Enter an email address so I can reply.';
  if (!Object.hasOwn(topics, fields.topic)) errors.topic = 'Choose what you need help with.';
  if (fields.message.length < 10 || fields.message.length > 5000) errors.message = 'Write a message between 10 and 5,000 characters.';
  if (fields._gotcha) errors.form = 'Your message could not be submitted. Please try again.';
  return { fields, errors };
}

export function supportEndpoint(config) {
  if (!config?.enabled || !/^[a-zA-Z0-9]{8,32}$/u.test(config.formId ?? '')
    || !/^[a-zA-Z0-9_-]{20,100}$/u.test(config.captchaSiteKey ?? '')) throw new Error('Support is unavailable');
  return `https://formspree.io/f/${config.formId}`;
}

export function createSupportSender(config, fetcher = globalThis.fetch, timeoutMs = 20000) {
  const endpoint = supportEndpoint(config);
  return async (fields, captcha) => {
    const body = new FormData();
    for (const key of ['name', 'email', 'topic', 'message']) body.set(key, fields[key]);
    body.set('subject', `Meal Planner — ${topics[fields.topic]}`);
    body.set('g-recaptcha-response', captcha);
    body.set('_gotcha', '');
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), timeoutMs);
    try {
      const response = await fetcher(endpoint, { method: 'POST', body, headers: { Accept: 'application/json' },
        signal: abort.signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
      const data = await response.json().catch(() => null);
      return { ok: response.ok && data?.ok === true, status: response.status,
        fields: Array.isArray(data?.errors) ? data.errors.map(item => item?.field).filter(key => ['name', 'email', 'message', 'g-recaptcha-response'].includes(key)) : [] };
    } finally { clearTimeout(timeout); }
  };
}

export function createSupportController({ config, send, onChange = () => {} }) {
  let pending = false;
  let state = { phase: config.enabled ? 'idle' : 'unavailable', message: config.enabled ? '' : unavailableMessage, errors: {} };
  const update = value => { state = value; onChange(state); };
  return {
    get state() { return state; },
    async submit(values, captcha) {
      if (pending) return false;
      if (!config.enabled) { update({ phase: 'unavailable', message: unavailableMessage, errors: {} }); return false; }
      const { fields, errors } = validateMessage(values);
      if (!captcha) errors.captcha = 'Complete the spam check before sending.';
      if (Object.keys(errors).length) { update({ phase: 'invalid', message: errors.form || 'Check the highlighted fields.', errors }); return false; }
      pending = true;
      update({ phase: 'sending', message: 'Submitting your message…', errors: {} });
      try {
        const result = await send(fields, captcha);
        if (result.ok) {
          update({ phase: 'submitted', message: 'Message submitted. Thank you for getting in touch. I’ll reply to the email you provided.', errors: {} });
          return true;
        }
        const fieldErrors = {};
        for (const key of result.fields ?? []) {
          if (key === 'g-recaptcha-response') fieldErrors.captcha = 'Complete a new spam check and try again.';
          else fieldErrors[key] = `Check your ${key} and try again.`;
        }
        update({ phase: 'error', message: result.status === 429
          ? 'Messages are temporarily limited. Your text is still here; please try again later.'
          : 'Your message was not confirmed. Your text is still here; check the form and try again.', errors: fieldErrors });
      } catch {
        update({ phase: 'error', message: 'We couldn’t confirm your submission. Your text is still here. It may have reached us; check your connection before trying again.', errors: {} });
      } finally { pending = false; }
      return false;
    },
  };
}
