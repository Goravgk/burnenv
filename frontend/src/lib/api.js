
const API_BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:8000/api/secrets"
).replace(/\/+$/, "");

async function apiRequest(endpoint, options = {}) {
  let response;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new Error(
      "Unable to connect to Burnenv server. Check your connection."
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message =
      data.detail ||
      data.error ||
      `Request failed (${response.status}).`;

    const error = new Error(message);
    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
}

export async function createSecret({
  ciphertext,
  password,
  max_views = 1,
  ttl_minutes = 60,
}) {
  if (!ciphertext || typeof ciphertext !== "string") {
    throw new Error("Secret ciphertext is required.");
  }

  return apiRequest("/", {
    method: "POST",
    body: JSON.stringify({
      ciphertext,
      password: password || null,
      max_views,
      ttl_minutes,
    }),
  });
}

export async function getSecretStatus(id) {
  if (!id) {
    throw new Error("Secret ID is required.");
  }

  return apiRequest(
    `/${encodeURIComponent(id)}/`,
    {
      method: "GET",
    }
  );
}

export async function burnSecret(id, password = null) {
  if (!id) {
    throw new Error("Secret ID is required.");
  }

  return apiRequest(
    `/${encodeURIComponent(id)}/burn/`,
    {
      method: "POST",
      body: JSON.stringify({
        password: password || null,
      }),
    }
  );
}
