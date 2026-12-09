const endpoint = import.meta.env.DEV
  ? "/api/system"
  : "https://wdbmlxdqrwopzbykhxsu.supabase.co/functions/v1/spark-system";
const sessionKey = "spark-demo-session-v2";
const rememberedTeacherKey = sessionKey + "-remember-teacher";
function clearSession() {
  localStorage.removeItem(sessionKey);
  localStorage.removeItem(rememberedTeacherKey);
  sessionStorage.removeItem(sessionKey);
}
export async function apiFetch(options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  const token =
    sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey);
  const body =
    typeof options.body === "string"
      ? (JSON.parse(options.body) as Record<string, unknown>)
      : {};
  if (token) headers.set("Authorization", "Bearer " + token);
  const response = await fetch(endpoint, {
    ...options,
    headers,
    cache: "no-store",
  });
  const data = (await response.json()) as Record<string, unknown>;
  if (response.ok && typeof data.sessionToken === "string") {
    clearSession();
    const teacher =
      (data.user as { role?: string } | undefined)?.role === "teacher";
    if (teacher && body.rememberMe !== true) {
      sessionStorage.setItem(sessionKey, data.sessionToken);
    } else {
      localStorage.setItem(sessionKey, data.sessionToken);
      if (teacher) localStorage.setItem(rememberedTeacherKey, "true");
    }
    delete data.sessionToken;
  }
  // Existing teacher sessions have not opted into persistent sign-in.
  if (
    response.ok &&
    (data.user as { role?: string } | undefined)?.role === "teacher" &&
    localStorage.getItem(sessionKey) &&
    localStorage.getItem(rememberedTeacherKey) !== "true"
  ) {
    sessionStorage.setItem(sessionKey, localStorage.getItem(sessionKey)!);
    localStorage.removeItem(sessionKey);
  }
  if (response.ok && data.ok === true && body.action === "logout")
    clearSession();
  if (
    data.user === null ||
    (response.status === 401 && body.action !== "login")
  )
    clearSession();
  return { ok: response.ok, status: response.status, json: async () => data };
}
