// Resolve hook for the email v4 end-to-end harness (tests/email-v4-e2e.test.ts):
// every firebase-admin entry point the senders import is served by the
// in-memory fake next to this file. Nothing else is touched.
const FAKE = new URL('./fake-firebase.mjs', import.meta.url).href;
const REDIRECT = new Set(['firebase-admin/app', 'firebase-admin/firestore', 'firebase-admin/messaging', 'firebase-admin']);
export async function resolve(specifier, context, next) {
  if (REDIRECT.has(specifier)) return { url: FAKE, shortCircuit: true };
  return next(specifier, context);
}
