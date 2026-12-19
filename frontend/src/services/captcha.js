const KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY;
let loading = null;

function load() {
  if (!loading) {
    loading = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = `https://www.google.com/recaptcha/api.js?render=${KEY}`;
      s.onload = resolve;
      document.head.appendChild(s);
    });
  }
  return loading;
}

// Returns undefined when reCAPTCHA is not configured (the backend then skips the check too)
export async function getCaptchaToken(action) {
  if (!KEY) return undefined;
  await load();
  return new Promise((resolve) => window.grecaptcha.ready(() => window.grecaptcha.execute(KEY, { action }).then(resolve)));
}