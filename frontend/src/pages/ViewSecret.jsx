import { useEffect, useState } from "react";

import {
  decryptSecret,
  validateFragmentKey,
} from "../lib/crypto";

import {
  getSecretStatus,
  burnSecret,
} from "../lib/api";

export default function ViewSecret({ secretId }) {
  const [fragmentKey, setFragmentKey] = useState("");

  const [status, setStatus] = useState(null);
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(true);
  const [revealing, setRevealing] = useState(false);

  const [plaintext, setPlaintext] = useState(null);
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      setPlaintext(null);
      setPassword("");
      setFragmentKey("");
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchStatus() {
      try {
        const key = window.location.hash
          .slice(1)
          .trim();

        if (!key) {
          throw new Error(
            "Invalid secret link. The decryption key is missing."
          );
        }

        await validateFragmentKey(key);

        if (cancelled) return;

        setFragmentKey(key);

        const result = await getSecretStatus(secretId);

        if (!cancelled) {
          setStatus(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err.status === 404
              ? "This secret has expired, been destroyed, or is no longer available."
              : err.message ||
                "Unable to retrieve secret status."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchStatus();

    return () => {
      cancelled = true;
    };
  }, [secretId]);

  const handleReveal = async (event) => {
    event.preventDefault();

    if (
      revealing ||
      plaintext !== null ||
      !fragmentKey
    ) {
      return;
    }

    setError("");
    setCopied(false);
    setRevealing(true);

    try {
      await validateFragmentKey(fragmentKey);

      const result = await burnSecret(
        secretId,
        password || null
      );

      const decrypted = await decryptSecret(
        result.ciphertext,
        fragmentKey
      );

      setPlaintext(decrypted);
      setVisible(false);
      setPassword("");

      setStatus((previous) => ({
        ...previous,
        remaining_views: result.remaining_views,
      }));

      window.history.replaceState(
        null,
        "",
        window.location.pathname
      );

      setFragmentKey("");
    } catch (err) {
      if (err.status === 400) {
        setError(
          "An access password is required to unlock this secret."
        );
      } else if (err.status === 403) {
        setError(
          "Incorrect password. Your secret was not consumed."
        );
      } else if (err.status === 404) {
        setError(
          "This secret has expired, been destroyed, or is no longer available."
        );
      } else if (err.name === "OperationError") {
        setError(
          "Decryption failed. The key may be invalid or the encrypted data modified. A view may already have been consumed."
        );
      } else {
        setError(
          err.message || "Unable to reveal this secret."
        );
      }
    } finally {
      setRevealing(false);
    }
  };
  const handleCopy = async () => {
    if (plaintext === null || plaintext.length === 0) {
      return;
    }

    setCopied(false);

    try {
      await navigator.clipboard.writeText(plaintext);
      setCopied(true);

      window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      setError("Unable to copy secret to clipboard.");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[45vh] flex-col items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-emerald-500/20 border-t-emerald-400" />
        <p className="mt-4 font-mono text-xs text-zinc-400">
          Checking secret status...
        </p>
      </div>
    );
  }

  if (error && !status && plaintext === null) {
    return (
      <div className="mx-auto w-full min-w-0 max-w-[540px]">
        <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#1D212A] p-6 shadow-[0_12px_40px_rgba(0,0,0,0.22)]">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
            <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-red-400">
              Unavailable
            </span>
          </div>

          <h2 className="mt-3 text-[20px] font-semibold tracking-tight text-zinc-100">
            Secret expired or already burned
          </h2>

          <p className="mt-2 text-[13px] leading-5 text-zinc-400">
            {error}
          </p>

          <a
            href="/"
            className="mt-6 flex h-10 w-full items-center justify-center rounded-md bg-[#10B981] px-4 text-[13px] font-semibold text-[#022C22] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:bg-[#34D399]"
          >
            Create a new secret
          </a>
        </div>
      </div>
    );
  }

  if (plaintext !== null) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-[760px] flex-col overflow-x-hidden font-sans text-zinc-100 antialiased selection:bg-emerald-500/30">
        <section className="mb-6 flex min-w-0 flex-col gap-1.5">
          <h1 className="text-[23px] font-semibold tracking-[-0.8px] text-zinc-100 sm:text-[25px]">
            Secret decrypted
          </h1>
          <p className="max-w-lg text-[13px] leading-5 text-zinc-400">
            Decrypted locally in your browser. Copy your payload before closing this tab.
          </p>
        </section>

        <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#1D212A] shadow-[0_12px_40px_rgba(0,0,0,0.22)]">
          <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">

            <section className="min-w-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#12151B]">
              <header className="flex min-h-11 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#252A35] px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  <span className="font-mono text-[12px] font-medium text-zinc-200">
                    secret.env
                  </span>
                </div>

                <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  {status?.remaining_views > 0
                    ? `${status.remaining_views} ${status.remaining_views === 1 ? "view" : "views"} remaining`
                    : "Destroyed on server"}
                </span>
              </header>

              <pre className="min-h-[180px] min-w-0 max-w-full max-h-[460px] overflow-x-auto overflow-y-auto whitespace-pre-wrap break-words px-4 py-4 font-mono text-[12px] leading-[21px] text-zinc-200">
                {visible
                  ? plaintext
                  : plaintext.replace(/[^\n]/g, "•")}
              </pre>
            </section>

            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => setVisible((previous) => !previous)}
                className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-md border border-white/[0.1] bg-[#252A35] px-4 text-[13px] font-medium text-zinc-200 transition hover:border-white/[0.2] hover:text-white"
              >
                {visible ? "Mask Secret" : "Unmask Secret"}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!plaintext.length}
                className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-md bg-[#10B981] px-4 text-[13px] font-semibold text-[#022C22] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:bg-[#34D399] disabled:opacity-50"
              >
                {copied ? "✓ Copied to clipboard" : "Copy Secret"}
              </button>
            </div>

            <div className="rounded-md border border-amber-500/15 bg-amber-500/[0.04] p-3.5">
              <p className="text-xs leading-5 text-zinc-400">
                <span className="font-medium text-amber-400">
                  Security notice:
                </span>{" "}
                This retrieval consumed one view. Once you leave or refresh this page, the decrypted secret cannot be recovered.
              </p>
            </div>

            <div className="border-t border-white/[0.06] pt-4">
              <a
                href="/"
                className="font-mono text-xs text-zinc-400 transition hover:text-emerald-400"
              >
                + Create another secret
              </a>
            </div>

          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[540px] flex-col font-sans text-zinc-100 antialiased selection:bg-emerald-500/30">
      <section className="mb-6 flex min-w-0 flex-col gap-1.5">
        <h1 className="text-[23px] font-semibold tracking-[-0.8px] text-zinc-100 sm:text-[25px]">
          Encrypted secret
        </h1>
        <p className="text-[13px] leading-5 text-zinc-400">
          Review the details below and unlock the payload in your browser.
        </p>
      </section>

      <div className="min-w-0 overflow-hidden rounded-xl border border-white/[0.08] bg-[#1D212A] shadow-[0_12px_40px_rgba(0,0,0,0.22)]">
        <div className="flex min-w-0 flex-col gap-5 p-4 sm:p-6">

          <header className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="font-mono text-[11px] font-medium text-zinc-200">
                Ready to decrypt
              </span>
            </div>

            <span className="font-mono text-[11px] text-zinc-400">
              {status?.remaining_views}{" "}
              {status?.remaining_views === 1 ? "view" : "views"} left
            </span>
          </header>

          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 rounded-md border border-white/[0.07] bg-[#12151B] p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Expires at
              </p>
              <p className="mt-1.5 font-mono text-xs text-zinc-200">
                {status?.expires_at
                  ? new Date(status.expires_at).toLocaleString()
                  : "Unknown"}
              </p>
            </div>

            <div className="min-w-0 rounded-md border border-white/[0.07] bg-[#12151B] p-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                Protection
              </p>
              <p className={`mt-1.5 font-mono text-xs ${status?.requires_password ? "text-emerald-400" : "text-zinc-300"}`}>
                {status?.requires_password ? "Passphrase required" : "URL key only"}
              </p>
            </div>
          </div>

          <form onSubmit={handleReveal} className="flex min-w-0 flex-col gap-4 border-t border-white/[0.06] pt-5">
            {status?.requires_password && (
              <label className="flex flex-col gap-2">
                <span className="text-[11px] font-medium text-zinc-300">
                  Access passphrase
                </span>

                <input
                  id="secretPassword"
                  type="password"
                  value={password}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setError("");
                  }}
                  placeholder="Enter the secret passphrase"
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  disabled={revealing}
                  className="h-10 w-full rounded-md border border-white/[0.08] bg-[#252A35] px-3 text-[12px] text-zinc-200 outline-none transition placeholder:text-zinc-500 hover:border-white/[0.16] focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 disabled:opacity-50"
                />
              </label>
            )}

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
              disabled={revealing || !fragmentKey}
              className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-[#10B981] px-5 text-[13px] font-semibold text-[#022C22] shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] transition hover:bg-[#34D399] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-zinc-500 disabled:shadow-none"
            >
              {revealing ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#022C22]/30 border-t-[#022C22]" />
                  Decrypting...
                </>
              ) : (
                <>
                  Reveal &amp; Burn View
                  <span>→</span>
                </>
              )}
            </button>

            <p className="text-center text-[11px] leading-5 text-zinc-500">
              Viewing the payload consumes 1 view on the server and decrypts locally.
            </p>
          </form>

        </div>
      </div>
    </div>
  );
}
