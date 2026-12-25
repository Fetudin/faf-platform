// DEMO ONLY. There is no public sign-up API yet, so nothing is saved.
// When the backend is ready, replace the body of this function with an api.post(...) call.
export const REGISTER_IS_DEMO = true;

export async function mockRegister(data) {
  await new Promise((r) => setTimeout(r, 900));
  return { ok: true, demo: true, name: data.fullName };
}