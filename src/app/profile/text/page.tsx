"use client";

import { useEffect, useState } from "react";
import SubPageShell from "@/components/layout/SubPageShell";
import { useToast } from "@/components/ui/Toast";
import { BUTTER, CREAM_WARM, DISPLAY, HAND, INK, INK_SOFT, LIME, MONO, PAPER, TOMATO } from "@/lib/theme";

const DISP = DISPLAY;
const SANS = "system-ui, -apple-system, sans-serif";

export default function TextMarcoPage() {
  const { showToast } = useToast();
  const [linked, setLinked] = useState<boolean | null>(null);
  const [account, setAccount] = useState("");
  const [marcoNumber, setMarcoNumber] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function request(method: "GET" | "POST" | "DELETE" = "GET") {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/imessage/link", { method, cache: "no-store" });
      const v = await r.json();
      if (!r.ok) throw new Error(v.error || "Could not reach Text Marco.");
      if (typeof v.linked === "boolean") setLinked(v.linked);
      if (v.account) setAccount(v.account);
      if (typeof v.marcoNumber === "string") setMarcoNumber(v.marcoNumber);
      setCode(v.code || "");
      if (method === "DELETE") showToast("Unlinked from Text Marco.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void request("GET");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(`link ${code}`);
      showToast("Copied link code!");
    } catch {
      showToast("Select and copy the code below.");
    }
  }

  const smsHref = marcoNumber
    ? `sms:${marcoNumber}?&body=${encodeURIComponent(code ? `link ${code}` : "")}`
    : null;

  return (
    <SubPageShell title="Text Marco">
      <div className="space-y-4">
        {/* Main iMessage Link Card */}
        <div
          style={{
            background: PAPER,
            borderRadius: 18,
            border: `2.5px solid ${INK}`,
            boxShadow: `4px 5px 0 ${INK}`,
            padding: 18,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 style={{ fontFamily: DISP, fontWeight: 800, fontSize: 20, color: INK, margin: 0 }}>
                Text Marco anytime
              </h2>
              <p style={{ fontFamily: SANS, fontSize: 13.5, color: INK_SOFT, margin: "4px 0 0", lineHeight: 1.45 }}>
                Text Marco any recipe link (TikTok, Instagram, web) to save it straight to your Kitchen — or ask what to cook &amp; add meals to your week.
              </p>
            </div>
            <span
              className="shrink-0"
              style={{
                background: linked ? LIME : CREAM_WARM,
                color: INK,
                border: `2px solid ${INK}`,
                borderRadius: 99,
                padding: "3px 10px",
                fontFamily: MONO,
                fontSize: 10,
                fontWeight: 700,
                textTransform: "uppercase",
              }}
            >
              {linked === null ? "…" : linked ? "✓ Linked" : "Not linked"}
            </span>
          </div>

          {/* Mini 1:1 chat preview */}
          <div
            style={{
              marginTop: 14,
              background: "#fff",
              border: `2px solid ${INK}`,
              borderRadius: 14,
              padding: "10px 12px",
            }}
          >
            <div className="flex justify-end">
              <span
                style={{
                  background: "#007AFF",
                  color: "#fff",
                  fontFamily: SANS,
                  fontSize: 12.5,
                  padding: "6px 11px",
                  borderRadius: 15,
                }}
              >
                tiktok.com/@chef/spicy-vodka-rigatoni
              </span>
            </div>
            <div className="flex justify-start" style={{ marginTop: 6 }}>
              <span
                style={{
                  background: CREAM_WARM,
                  color: INK,
                  fontFamily: SANS,
                  fontSize: 12.5,
                  padding: "6px 11px",
                  borderRadius: 15,
                }}
              >
                Saved Spicy Vodka Rigatoni to your Kitchen 👨‍🍳
              </span>
            </div>
          </div>

          {error && (
            <p
              role="alert"
              style={{
                marginTop: 12,
                background: "#FEF2F2",
                color: TOMATO,
                border: `1.5px solid ${TOMATO}`,
                borderRadius: 10,
                padding: "8px 10px",
                fontFamily: SANS,
                fontSize: 12.5,
                fontWeight: 600,
              }}
            >
              {error}
            </p>
          )}

          {account && (
            <p style={{ fontFamily: MONO, fontSize: 11, color: INK_SOFT, marginTop: 12 }}>
              ACCOUNT · {account}
            </p>
          )}

          {/* Primary actions */}
          {linked !== null && !code && (
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {linked ? (
                <>
                  {marcoNumber && (
                    <a
                      href={`sms:${marcoNumber}`}
                      className="flex-1 text-center active:scale-[0.98] transition-transform"
                      style={{
                        background: TOMATO,
                        color: PAPER,
                        border: `2px solid ${INK}`,
                        borderRadius: 13,
                        padding: "11px 16px",
                        fontFamily: DISP,
                        fontWeight: 800,
                        fontSize: 15,
                        textDecoration: "none",
                        boxShadow: `2.5px 2.5px 0 ${INK}`,
                      }}
                    >
                      Open Messages →
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => request("DELETE")}
                    className="active:scale-95 transition-transform disabled:opacity-50"
                    style={{
                      background: PAPER,
                      color: TOMATO,
                      border: `2px solid ${INK}`,
                      borderRadius: 13,
                      padding: "11px 14px",
                      fontFamily: DISP,
                      fontWeight: 700,
                      fontSize: 13.5,
                    }}
                  >
                    {busy ? "…" : "Unlink"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => request("POST")}
                  className="w-full active:scale-[0.98] transition-transform disabled:opacity-50"
                  style={{
                    background: TOMATO,
                    color: PAPER,
                    border: `2.5px solid ${INK}`,
                    borderRadius: 14,
                    padding: "12px 18px",
                    fontFamily: DISP,
                    fontWeight: 800,
                    fontSize: 16,
                    boxShadow: `3px 3px 0 ${INK}`,
                  }}
                >
                  {busy ? "Generating code…" : "Link my number via Messages →"}
                </button>
              )}
            </div>
          )}

          {/* Active link code step */}
          {code && (
            <div
              className="relative mt-4"
              style={{
                background: "#FFFBF2",
                border: `2px solid ${INK}`,
                borderRadius: 14,
                padding: "16px 14px 14px",
                boxShadow: `3px 3px 0 ${INK}`,
              }}
            >
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  top: -9,
                  left: "50%",
                  marginLeft: -32,
                  width: 64,
                  height: 18,
                  background: BUTTER,
                  transform: "rotate(-3deg)",
                  border: `1.5px solid ${INK}`,
                }}
              />
              <p style={{ fontFamily: SANS, fontSize: 13.5, color: INK, lineHeight: 1.45, margin: 0 }}>
                Send this private code to Marco in a <b>direct text</b> within 10 minutes:
              </p>

              {smsHref && (
                <a
                  href={smsHref}
                  className="block text-center mt-3 active:scale-[0.98] transition-transform"
                  style={{
                    background: TOMATO,
                    color: PAPER,
                    border: `2px solid ${INK}`,
                    borderRadius: 13,
                    padding: "11px 16px",
                    fontFamily: DISP,
                    fontWeight: 800,
                    fontSize: 15,
                    textDecoration: "none",
                    boxShadow: `2.5px 2.5px 0 ${INK}`,
                  }}
                >
                  Open Messages &amp; Send →
                </a>
              )}

              <div className="flex items-center gap-2 mt-3">
                <code
                  className="flex-1 break-all select-all"
                  style={{
                    fontFamily: MONO,
                    fontSize: 13,
                    color: INK,
                    background: "#fff",
                    border: `2px dashed ${INK}`,
                    borderRadius: 10,
                    padding: "8px 10px",
                  }}
                >
                  link {code}
                </code>
                <button
                  type="button"
                  onClick={copyCode}
                  className="shrink-0 active:scale-95 transition-transform"
                  style={{
                    background: LIME,
                    color: INK,
                    border: `2px solid ${INK}`,
                    borderRadius: 10,
                    padding: "8px 12px",
                    fontFamily: DISP,
                    fontWeight: 700,
                    fontSize: 12.5,
                  }}
                >
                  Copy
                </button>
              </div>

              {marcoNumber && (
                <p style={{ fontFamily: MONO, fontSize: 11, color: INK_SOFT, marginTop: 8 }}>
                  MARCO&apos;S NUMBER · {marcoNumber}
                </p>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => request("GET")}
                className="mt-3 w-full active:scale-95 transition-transform"
                style={{
                  background: PAPER,
                  color: INK,
                  border: `2px solid ${INK}`,
                  borderRadius: 11,
                  padding: "8px 12px",
                  fontFamily: DISP,
                  fontWeight: 700,
                  fontSize: 13.5,
                }}
              >
                {busy ? "Checking…" : "I sent it — check connection ↻"}
              </button>
            </div>
          )}
        </div>

        {/* Save Marco Contact Card */}
        {marcoNumber && (
          <a
            href="/api/marco/contact"
            className="flex items-center justify-between gap-3 active:scale-[0.99] transition-transform"
            style={{
              background: BUTTER,
              border: `2.5px solid ${INK}`,
              borderRadius: 16,
              padding: "13px 16px",
              boxShadow: `3px 4px 0 ${INK}`,
              textDecoration: "none",
              color: INK,
            }}
          >
            <div>
              <div style={{ fontFamily: DISP, fontWeight: 800, fontSize: 15 }}>
                📇 Save Marco to Contacts
              </div>
              <div style={{ fontFamily: HAND, fontSize: 14.5, color: INK_SOFT }}>
                {marcoNumber} · one-tap vCard
              </div>
            </div>
            <span style={{ fontFamily: DISP, fontWeight: 800, fontSize: 16 }}>→</span>
          </a>
        )}
      </div>
    </SubPageShell>
  );
}
