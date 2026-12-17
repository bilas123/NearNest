// Shared fetch helper: attaches JSON headers, JWT token (or custom token), and parses errors
export async function apiFetch(url, options = {}) {
  const { token: customToken, ...fetchOptions } = options;
  const token = customToken !== undefined ? customToken : localStorage.getItem("token");
  const headers = {
    ...(fetchOptions.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...fetchOptions.headers,
  };

  const res = await fetch(url, {
    ...fetchOptions,
    headers,
    body: fetchOptions.body && typeof fetchOptions.body !== "string"
      ? JSON.stringify(fetchOptions.body)
      : fetchOptions.body,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || "Request failed");
    err.status = res.status;
    throw err;
  }
  return data;
}
