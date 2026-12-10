import { useEffect, useRef, useState } from "react";

/**
 * Google's official "Sign in with Google" button (Google Identity Services).
 * It hands back a signed ID token ("credential"); the server checks it with Google,
 * so nothing from the browser is trusted on its own.
 * Hidden when VITE_GOOGLE_CLIENT_ID is not set.
 */

export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || "";

interface GsiButtonOptions {
  theme?: "outline" | "filled_blue" | "filled_black";
  size?: "large" | "medium" | "small";
  text?: "signin_with" | "signup_with" | "continue_with";
  shape?: "rectangular" | "pill";
  logo_alignment?: "left" | "center";
  width?: number;
  locale?: string;
}

interface Gsi {
  initialize: (o: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: "popup"; cancel_on_tap_outside?: boolean; auto_select?: boolean }) => void;
  renderButton: (el: HTMLElement, o: GsiButtonOptions) => void;
  disableAutoSelect?: () => void;
}

declare global {
  interface Window { google?: { accounts?: { id?: Gsi } } }
}

let loader: Promise<Gsi> | null = null;

function loadGsi(): Promise<Gsi> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
  if (loader) return loader;
  loader = new Promise<Gsi>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client?hl=en";
    s.async = true;
    s.defer = true;
    s.onload = () => (window.google?.accounts?.id ? resolve(window.google.accounts.id) : reject(new Error("Google sign-in did not load.")));
    s.onerror = () => { loader = null; reject(new Error("Google sign-in could not load. Check your connection.")); };
    document.head.appendChild(s);
  });
  return loader;
}

export default function GoogleSignInButton({ onCredential, text = "continue_with", disabled }: {
  onCredential: (credential: string) => void;
  text?: GsiButtonOptions["text"];
  disabled?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!GOOGLE_CLIENT_ID) return;
    let alive = true;
    loadGsi()
      .then(gsi => {
        if (!alive || !box.current) return;
        gsi.initialize({
          client_id: GOOGLE_CLIENT_ID,
          ux_mode: "popup",
          cancel_on_tap_outside: true,
          // Shared computers (job fair tables, PESO office, internet cafés): never sign
          // anyone in automatically. The person must click the button and pick an account.
          auto_select: false,
          callback: r => { if (r.credential) cb.current(r.credential); },
        });
        gsi.disableAutoSelect?.();
        box.current.innerHTML = "";
        gsi.renderButton(box.current, {
          theme: "outline",
          size: "large",
          text,
          shape: "rectangular",
          logo_alignment: "left",
          locale: "en_US",   // same language as the rest of the site
          width: Math.max(200, Math.min(400, box.current.offsetWidth || 320)),
        });
      })
      .catch((e: Error) => { if (alive) setLoadError(e.message); });
    return () => { alive = false; };
  }, [text]);

  if (!GOOGLE_CLIENT_ID) return null;

  return (
    <div>
      <div
        ref={box}
        aria-busy={disabled}
        style={{ width: "100%", minHeight: 44, display: "flex", justifyContent: "center", opacity: disabled ? 0.5 : 1, pointerEvents: disabled ? "none" : "auto" }}
      />
      {loadError && <p style={{ color: "#c0151a", fontSize: "0.8rem", margin: "6px 0 0", textAlign: "center" }}>{loadError}</p>}
    </div>
  );
}
