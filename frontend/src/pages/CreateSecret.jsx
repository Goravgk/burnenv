
import { useRef, useState } from "react";

import { encryptSecret } from "../lib/crypto";
import { createSecret } from "../lib/api";

const MAX_PLAINTEXT_BYTES = 74972;
const MAX_CIPHERTEXT_LENGTH = 100000;
const MAX_PASSWORD_LENGTH = 128;

const VIEW_OPTIONS = [1, 2, 3, 5, 10];

const TTL_OPTIONS = [
  { label: "5 minutes", short: "5m", value: 5 },
  { label: "15 minutes", short: "15m", value: 15 },
  { label: "30 minutes", short: "30m", value: 30 },
  { label: "1 hour", short: "1h", value: 60 },
  { label: "6 hours", short: "6h", value: 360 },
  { label: "12 hours", short: "12h", value: 720 },
  { label: "24 hours", short: "24h", value: 1440 },
  { label: "3 days", short: "3d", value: 4320 },
  { label: "7 days", short: "7d", value: 10080 },
];

export default function CreateSecret() {
  const fileInputRef = useRef(null);

  const [secret, setSecret] = useState("");
  const [password, setPassword] = useState("");
  const [fileName, setFileName] = useState("");

  const [maxViews, setMaxViews] = useState(1);
  const [ttlMinutes, setTtlMinutes] = useState(60);

  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [createdLink, setCreatedLink] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [copied, setCopied] = useState(false);

  const plaintextBytes = new TextEncoder().encode(secret).length;
  const lineCount = Math.max(8, secret.split("\n").length);

  const selectedTTL = TTL_OPTIONS.find(
    (option) => option.value === ttlMinutes
  );

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();

      setSecret(text);
      setFileName("");
      setError("");
    } catch {
      setError(
        "Unable to access clipboard. Please paste directly into the editor."
      );
    }
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
      const text = await file.text();

      setSecret(text);
      setFileName(file.name);
      setError("");
    } catch {
      setError("Unable to read the selected file.");
    } finally {
      event.target.value = "";
    }
  };

  const handleCreateSecret = async (event) => {
    event.preventDefault();

    if (loading) return;

    setError("");
    setCreatedLink("");
    setCopied(false);

    if (!secret.trim()) {
      setError("Please enter a secret before continuing.");
      return;
    }

    if (plaintextBytes > MAX_PLAINTEXT_BYTES) {
      setError(
        "Secret is too large. Maximum plaintext size is approximately 75 KB."
      );
      return;
    }

    if (password.length > MAX_PASSWORD_LENGTH) {
      setError("Password cannot exceed 128 characters.");
      return;
    }

    if (!VIEW_OPTIONS.includes(Number(maxViews))) {
      setError("Please select a valid maximum view count.");
      return;
    }

    if (
      !TTL_OPTIONS.some(
        (option) => option.value === Number(ttlMinutes)
      )
    ) {
      setError("Please select a valid expiration period.");
      return;
    }

    setLoading(true);

    try {
      const { ciphertext, fragmentKey } =
        await encryptSecret(secret);

      if (ciphertext.length > MAX_CIPHERTEXT_LENGTH) {
        throw new Error(
          "Encrypted payload exceeds the server size limit."
        );
      }

      const result = await createSecret({
        ciphertext,
        password: password || null,
        max_views: Number(maxViews),
        ttl_minutes: Number(ttlMinutes),
      });

      if (!result?.id) {
        throw new Error(
          "Server returned an invalid secret response."
        );
      }

      const link =
        `${window.location.origin}/s/${encodeURIComponent(result.id)}#${fragmentKey}`;

      setCreatedLink(link);
      setExpiresAt(result.expires_at || "");

      setSecret("");
      setFileName("");
      setPassword("");
      setShowPassword(false);

    } catch (err) {
      setError(
        err.message ||
        "Unable to create secret. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!createdLink) return;

    setCopied(false);
    setError("");

    try {
      await navigator.clipboard.writeText(createdLink);
      setCopied(true);
    } catch {
      setError(
        "Unable to copy automatically. Select the link above to copy manually."
      );
    }
  };

  const handleReset = () => {
    setSecret("");
    setFileName("");
    setPassword("");
    setMaxViews(1);
    setTtlMinutes(60);
    setShowPassword(false);
    setCreatedLink("");
    setExpiresAt("");
    setCopied(false);
    setError("");
  };

  const handleEditorKeyDown = (event) => {
    if (
      (event.metaKey || event.ctrlKey) &&
      event.key === "Enter"
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  const formatExpiration = () => {
    if (expiresAt) {
      const date = new Date(expiresAt);

      if (!Number.isNaN(date.getTime())) {
        return date.toLocaleString();
      }
    }

    return selectedTTL?.label || "Not available";
  };

    return (
    <div className="mx-auto flex w-full min-w-0 max-w-[760px] flex-col overflow-x-hidden font-sans text-zinc-100 antialiased selection:bg-emerald-500/30">

      <section className="mb-6 flex flex-col gap-1.5">
        <h1 className="text-[23px] font-semibold tracking-[-0.8px] text-zinc-100 sm:text-[25px]">
          New encrypted secret
        </h1>

        <p className="max-w-lg text-[13px] leading-5 text-zinc-500">
          Encrypt sensitive data in your browser and share it
          through a self-destructing link.
        </p>
      </section>

      {!createdLink && (
        <form
          onSubmit={handleCreateSecret}
          className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E0E11] shadow-[0_12px_40px_rgba(0,0,0,0.22)]"
        >
          <div className="flex flex-col gap-6 p-4 sm:p-6">

            <section className="overflow-hidden rounded-lg border border-white/[0.08] bg-[#070709] transition-colors focus-within:border-emerald-500/50">

              <header className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] bg-[#111114] px-3 py-2.5 sm:px-4">

                <div className="flex min-w-0 items-center gap-2">
                  {secret ? (
                    <>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span className="truncate font-mono text-[12px] font-medium text-zinc-300">
                        {fileName || "Untitled"}
                      </span>
                    </>
                  ) : (
                    <span className="text-[12px] text-zinc-500">
                      No file selected
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">

                  <span className={`whitespace-nowrap font-mono text-[10px] tabular-nums ${
                    plaintextBytes > MAX_PLAINTEXT_BYTES
                      ? "text-red-400"
                      : "text-zinc-500"
                  }`}>
                    {plaintextBytes.toLocaleString("en-US")} / 74,972 B
                  </span>

                  <span className="hidden h-4 w-px bg-white/[0.08] sm:block" />

                  <button
                    type="button"
                    onClick={handlePaste}
                    disabled={loading}
                    className="cursor-pointer rounded px-1.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100 disabled:opacity-40"
                  >
                    Paste
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={loading}
                    className="cursor-pointer rounded px-1.5 py-1 text-[11px] font-medium text-zinc-400 transition hover:bg-white/[0.05] hover:text-zinc-100 disabled:opacity-40"
                  >
                    Upload .env
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".env,.txt,text/plain"
                    className="hidden"
                    onChange={handleFileUpload}
                  />
                </div>
              </header>

              <div className="flex min-h-[230px] min-w-0 items-stretch bg-[#070709] sm:min-h-[250px]">

                {secret && (
                  <div
                    aria-hidden="true"
                    className="min-w-[40px] select-none border-r border-white/[0.06] bg-[#070709] px-3 py-4 text-right font-mono text-[12px] leading-[21px] tabular-nums text-[#52525B] sm:min-w-[48px]"
                  >
                    {Array.from(
                      { length: lineCount },
                      (_, index) => (
                        <div key={index}>{index + 1}</div>
                      )
                    )}
                  </div>
                )}

                <textarea
                  id="secret"
                  value={secret}
                  onChange={(event) => {
                    setSecret(event.target.value);
                    setFileName("");
                    setError("");
                  }}
                  onKeyDown={handleEditorKeyDown}
                  placeholder="Paste your environment variables or upload an .env file..."
                  rows={10}
                  spellCheck={false}
                  autoComplete="off"
                  autoCapitalize="off"
                  disabled={loading}
                  aria-label="Environment variables payload"
                  className="min-h-[230px] w-full min-w-0 flex-1 resize-none overscroll-auto touch-pan-x touch-pan-y border-0 bg-transparent px-4 py-4 font-mono text-[12px] leading-[21px] text-zinc-200 outline-none placeholder:text-zinc-700 focus:ring-0 disabled:opacity-50 sm:min-h-[250px]"
                />
              </div>
            </section>
            <section className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3 sm:gap-4">

              <label className="flex min-w-0 flex-col gap-2">
                <span className="text-[11px] font-medium text-zinc-400">
                  Expires after
                </span>

                <select
                  value={ttlMinutes}
                  onChange={(event) =>
                    setTtlMinutes(Number(event.target.value))
                  }
                  disabled={loading}
                  className="h-10 w-full rounded-md border border-white/[0.08] bg-[#111114] px-3 font-mono text-[12px] text-zinc-200 outline-none transition hover:border-white/[0.16] focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 disabled:opacity-50"
                >
                  {TTL_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.short}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex min-w-0 flex-col gap-2">
                <span className="text-[11px] font-medium text-zinc-400">
                  Max views
                </span>

                <div
                  role="radiogroup"
                  aria-label="Maximum views"
                  className="flex h-10 w-full items-center gap-0.5 rounded-md border border-white/[0.08] bg-[#111114] p-1"
                >
                  {VIEW_OPTIONS.map((value) => {
                    const active = maxViews === value;

                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={loading}
                        onClick={() => setMaxViews(value)}
                        className={`flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[4px] font-mono text-[11px] transition-all duration-150 disabled:opacity-40 ${
                          active
                            ? "border border-emerald-500/20 bg-[#12352B] text-emerald-400 shadow-sm"
                            : "border border-transparent text-zinc-500 hover:bg-white/[0.05] hover:text-zinc-200"
                        }`}
                      >
                        {value}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="flex min-w-0 flex-col gap-2">
                <span className="text-[11px] font-medium text-zinc-400">
                  Passphrase
                  <span className="ml-1.5 font-normal text-zinc-600">
                    Optional
                  </span>
                </span>

                <div className="relative flex items-center">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    maxLength={MAX_PASSWORD_LENGTH}
                    autoComplete="new-password"
                    placeholder="Optional secret"
                    disabled={loading}
                    className="h-10 w-full rounded-md border border-white/[0.08] bg-[#111114] py-2 pl-3 pr-14 text-[12px] text-zinc-200 outline-none transition placeholder:text-zinc-700 hover:border-white/[0.16] focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 disabled:opacity-50"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword((previous) => !previous)}
                    aria-label={showPassword ? "Hide passphrase" : "Show passphrase"}
                    className="absolute right-1.5 flex h-7 cursor-pointer items-center justify-center rounded px-2 text-[11px] font-medium text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </label>
            </section>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-red-500/20 bg-red-500/[0.06] px-3 py-2.5 text-xs leading-5 text-red-400"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={
                loading ||
                !secret.trim() ||
                plaintextBytes > MAX_PLAINTEXT_BYTES
              }
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#10B981] px-5 text-[13px] font-semibold text-[#022C22] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition-all duration-150 hover:bg-[#34D399] focus:outline-none focus:ring-2 focus:ring-emerald-400/50 focus:ring-offset-2 focus:ring-offset-[#0E0E11] active:scale-[0.995] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-zinc-500 disabled:shadow-none"
            >
              {loading ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#022C22]/30 border-t-[#022C22]" />
                  Encrypting...
                </>
              ) : (
                <>
                  Encrypt &amp; Generate Link
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
                    <path d="M5 12h14m-6-6 6 6-6 6" />
                  </svg>
                  <kbd className="ml-2 hidden rounded border border-current/20 bg-current/10 px-1.5 py-0.5 font-mono text-[10px] sm:inline-flex">
                    ⌘ ↵
                  </kbd>
                </>
              )}
            </button>
            <section className="grid grid-cols-1 gap-4 border-t border-white/[0.06] pt-5 sm:grid-cols-3 sm:gap-4">

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 text-emerald-500/70">
                    <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
                    <path d="m9 12 2 2 4-4" />
                  </svg>
                  <h3 className="text-[11px] font-medium text-zinc-300">
                    Client-side encryption
                  </h3>
                </div>
                <p className="text-[11px] leading-[18px] text-zinc-500">
                  AES-256-GCM encryption in your browser.
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 text-emerald-500/70">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v5l3 2" />
                  </svg>
                  <h3 className="text-[11px] font-medium text-zinc-300">
                    Automatic expiration
                  </h3>
                </div>
                <p className="text-[11px] leading-[18px] text-zinc-500">
                  Secrets expire with configurable access limits.
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4 text-emerald-500/70">
                    <rect x="3" y="11" width="18" height="10" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                  <h3 className="text-[11px] font-medium text-zinc-300">
                    Password protection
                  </h3>
                </div>
                <p className="text-[11px] leading-[18px] text-zinc-500">
                  An additional server-side access check.
                </p>
              </div>

            </section>
          </div>
        </form>
      )}

      {createdLink && (
        <section className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#0E0E11] shadow-[0_12px_40px_rgba(0,0,0,0.22)]">
          <div className="flex flex-col gap-5 p-4 sm:p-6">

            <header className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <h2 className="font-mono text-[11px] font-medium text-zinc-200">
                  Link active · Burns after {maxViews}{" "}
                  {maxViews === 1 ? "view" : "views"}
                </h2>
              </div>

              <span className="font-mono text-[10px] text-zinc-500">
                Expires in {selectedTTL?.short}
              </span>
            </header>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0 rounded-md border border-white/[0.07] bg-[#070709] p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Expires at
                </p>
                <p className="mt-2 text-xs text-zinc-300">
                  {formatExpiration()}
                </p>
              </div>

              <div className="min-w-0 rounded-md border border-white/[0.07] bg-[#070709] p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                  Maximum views
                </p>
                <p className="mt-2 text-xs text-zinc-300">
                  {maxViews} {maxViews === 1 ? "view" : "views"}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 flex-col gap-2">
              <label htmlFor="generated-url" className="font-mono text-[10px] tracking-wider text-zinc-500">
                SECURE SHARING LINK
              </label>

              <input
                id="generated-url"
                type="text"
                readOnly
                value={createdLink}
                onFocus={(event) => event.target.select()}
                aria-label="Generated encrypted secret URL"
                className="h-11 w-full min-w-0 max-w-full overflow-x-auto rounded-md border border-white/[0.08] bg-[#070709] px-3 font-mono text-xs text-emerald-400 outline-none focus:border-emerald-500/50"
              />
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#10B981] text-xs font-semibold text-[#022C22] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:bg-[#34D399]"
            >
              {copied ? "✓ Copied!" : "Copy Secure Link"}
            </button>

            {error && (
              <p role="alert" className="text-xs text-red-400">
                {error}
              </p>
            )}

            <div className="rounded-md border border-amber-500/15 bg-amber-500/[0.04] p-3">
              <p className="text-xs leading-5 text-zinc-400">
                <span className="font-semibold text-amber-400">
                  Important:
                </span>{" "}
                The decryption key lives after the # fragment
                and is never sent to the server. Anyone with
                the complete sharing link can decrypt your
                secret. Share it only with your intended
                recipient.
              </p>
            </div>

            <div className="border-t border-white/[0.06] pt-4">
              <button
                type="button"
                onClick={handleReset}
                className="cursor-pointer font-mono text-xs text-zinc-500 transition hover:text-emerald-400"
              >
                + Create another secret
              </button>
            </div>

          </div>
        </section>
      )}

    </div>
  );
}
