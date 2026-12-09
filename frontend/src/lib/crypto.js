
const IV_LENGTH = 12;
const KEY_LENGTH = 256;
const RAW_KEY_LENGTH = 32;
const TAG_LENGTH = 16;
const MAX_CIPHERTEXT_LENGTH = 100000;

function encodeBase64Url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64Url(value) {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value) ||
    value.length % 4 === 1
  ) {
    throw new Error("Invalid Base64URL data.");
  }

  const base64 = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = base64.padEnd(
    Math.ceil(base64.length / 4) * 4,
    "="
  );

  const binary = atob(padded);

  const bytes = Uint8Array.from(
    binary,
    (char) => char.charCodeAt(0)
  );

  if (encodeBase64Url(bytes) !== value) {
    throw new Error("Invalid Base64URL encoding.");
  }

  return bytes;
}

function ensureCryptoAvailable() {
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Web Crypto API unavailable. Use HTTPS or localhost."
    );
  }
}

export async function encryptSecret(plaintext) {
  ensureCryptoAvailable();

  if (
    typeof plaintext !== "string" ||
    !plaintext.length
  ) {
    throw new Error("Secret cannot be empty.");
  }

  const encodedPlaintext = new TextEncoder().encode(
    plaintext
  );

  const key = await crypto.subtle.generateKey(
    {
      name: "AES-GCM",
      length: KEY_LENGTH,
    },
    true,
    ["encrypt", "decrypt"]
  );

  const iv = crypto.getRandomValues(
    new Uint8Array(IV_LENGTH)
  );

  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
    },
    key,
    encodedPlaintext
  );

  const rawKey = await crypto.subtle.exportKey(
    "raw",
    key
  );

  const combined = new Uint8Array(
    IV_LENGTH + encrypted.byteLength
  );

  combined.set(iv, 0);
  combined.set(new Uint8Array(encrypted), IV_LENGTH);

  const ciphertext = encodeBase64Url(combined);

  if (ciphertext.length > MAX_CIPHERTEXT_LENGTH) {
    throw new Error(
      "Encrypted payload exceeds server limit."
    );
  }

  return {
    ciphertext,
    fragmentKey: encodeBase64Url(
      new Uint8Array(rawKey)
    ),
  };
}

export async function validateFragmentKey(fragmentKey) {
  ensureCryptoAvailable();

  if (
    typeof fragmentKey !== "string" ||
    !fragmentKey
  ) {
    throw new Error("Missing decryption key.");
  }

  const rawKey = decodeBase64Url(fragmentKey);

  if (rawKey.length !== RAW_KEY_LENGTH) {
    throw new Error("Invalid AES-256 key length.");
  }

  await crypto.subtle.importKey(
    "raw",
    rawKey,
    {
      name: "AES-GCM",
    },
    false,
    ["decrypt"]
  );

  return true;
}

export async function decryptSecret(
  ciphertextBase64Url,
  fragmentKey
) {
  ensureCryptoAvailable();

  if (
    typeof ciphertextBase64Url !== "string" ||
    !ciphertextBase64Url
  ) {
    throw new Error("Invalid encrypted payload.");
  }

  if (
    ciphertextBase64Url.length >
    MAX_CIPHERTEXT_LENGTH
  ) {
    throw new Error(
      "Encrypted payload exceeds limit."
    );
  }

  const combined = decodeBase64Url(
    ciphertextBase64Url
  );

  const rawKey = decodeBase64Url(fragmentKey);

  if (rawKey.length !== RAW_KEY_LENGTH) {
    throw new Error("Invalid encryption key.");
  }

  if (
    combined.length <= IV_LENGTH + TAG_LENGTH
  ) {
    throw new Error("Invalid encrypted payload.");
  }

  const iv = combined.slice(0, IV_LENGTH);
  const encrypted = combined.slice(IV_LENGTH);

  const key = await crypto.subtle.importKey(
    "raw",
    rawKey,
    {
      name: "AES-GCM",
    },
    false,
    ["decrypt"]
  );

  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      tagLength: 128,
    },
    key,
    encrypted
  );

  return new TextDecoder("utf-8", {
    fatal: true,
  }).decode(decrypted);
}
