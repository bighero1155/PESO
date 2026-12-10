import { useEffect, useRef, useState } from "react";
import pesoLogo from "/assets/peso-logo.png";

/**
 * Data Privacy Act (RA 10173) notice, shown EVERY time the home page is opened.
 * - Nothing is remembered: "I Understand & Acknowledge" only closes it for this view.
 * - There is no close button: acknowledging is the only way to dismiss it.
 */

// Fill these in once the Data Protection Officer's details are final. Empty = row is hidden.
const DPO_LANDLINE: string = "";
const DPO_EMAIL: string = "pesocapiz@gmail.com";

const C = {
  navy: "#1a1d5e",
  navyDeep: "#0f1240",
  red: "#c0151a",
  gold: "#e8a800",
  goldLight: "#f5c842",
  cream: "#fdf8f0",
  muted: "#5a5a7a",
  border: "rgba(26,29,94,0.12)",
};

export default function PrivacyNotice() {
  const [open, setOpen] = useState(true);   // opens every time the home page loads
  const ackRef = useRef<HTMLButtonElement>(null);

  const acknowledge = () => setOpen(false);

  // Lock page scroll and focus the acknowledge button while open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ackRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="pn-backdrop" role="presentation">
      <div className="pn-card" role="dialog" aria-modal="true" aria-labelledby="pn-title">
        {/* Header band */}
        <div className="pn-head">
          <div className="pn-dots" />
          <img src={pesoLogo} alt="PESO Capiz logo" className="pn-logo" />
          <div style={{ position: "relative" }}>
            <div className="pn-kicker">Republic of the Philippines · Province of Capiz</div>
            <div className="pn-office">Public Employment Service Office</div>
          </div>
        </div>

        {/* Title row */}
        <div className="pn-titlebar">
          <div className="pn-shield" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 id="pn-title" className="pn-title">Privacy Notice</h2>
            <div className="pn-sub">Data Privacy Act of 2012 — Republic Act No. 10173</div>
          </div>
        </div>

        {/* Body */}
        <div className="pn-body">
          <p>
            The <strong>Public Employment Service Office (PESO)</strong> of the Capiz Provincial Government is committed to
            protecting your personal information in accordance with <strong>Republic Act No. 10173</strong>, or the Data
            Privacy Act of 2012, and its Implementing Rules and Regulations.
          </p>
          <p>
            When you visit this website or use our online services, we may collect personal information that you
            voluntarily provide, as well as technical information needed to maintain and improve the website.
          </p>
          <p>
            The personal information collected through this website shall be processed solely for legitimate government
            purposes, including the delivery of public services, handling of inquiries and requests, processing of
            transactions, communication with clients and stakeholders, compliance with legal requirements, and
            improvement of service delivery.
          </p>
          <p>
            On our forms, you may verify your email address with <strong>Google</strong> instead of a one-time code.
            When you do, we receive only your <strong>name and email address</strong> from Google. We do not receive your
            Google password or any other information from your Google account, and you are not kept signed in on this website.
          </p>
          <p>
            PESO Capiz takes appropriate measures to protect your personal information against unauthorized access,
            disclosure, misuse, alteration, or loss.
          </p>
          <p>
            By using this website, you acknowledge that you have read and understood this Privacy Notice. The collection
            and processing of your personal information will be handled in accordance with applicable data privacy laws
            and regulations.
          </p>

          <hr className="pn-rule" />

          <p>For questions or concerns about data privacy and your rights as a data subject, you may contact:</p>

          <div className="pn-dpo">
            <div className="pn-dpo-icon" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
              </svg>
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="pn-dpo-name">Capiz Provincial Government Data Protection Officer</div>
              {DPO_LANDLINE && (
                <div className="pn-dpo-row">
                  <span>Landline:</span> <a href={`tel:${DPO_LANDLINE.replace(/[^0-9+]/g, "")}`}>{DPO_LANDLINE}</a>
                </div>
              )}
              {DPO_EMAIL && (
                <div className="pn-dpo-row">
                  <span>Email:</span> <a href={`mailto:${DPO_EMAIL}`}>{DPO_EMAIL}</a>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pn-foot">
          <button ref={ackRef} type="button" className="pn-ack" onClick={acknowledge}>
            I Understand &amp; Acknowledge
          </button>
        </div>
      </div>

      <style>{`
        .pn-backdrop {
          position: fixed; inset: 0; z-index: 10000;
          background: rgba(15,18,64,0.55); backdrop-filter: blur(3px);
          display: flex; align-items: center; justify-content: center;
          padding: 16px; animation: pnFade .25s ease;
        }
        .pn-card {
          width: 100%; max-width: 680px; max-height: calc(100vh - 32px);
          background: white; border-radius: 18px; overflow: hidden;
          display: flex; flex-direction: column;
          box-shadow: 0 24px 70px rgba(15,18,64,0.35);
          font-family: 'Source Sans 3', sans-serif;
          animation: pnPop .3s cubic-bezier(.2,.9,.3,1.2);
        }
        .pn-head {
          position: relative; display: flex; align-items: center; justify-content: center; gap: 14px;
          padding: 18px 24px;
          background: linear-gradient(135deg, ${C.navy} 0%, ${C.navyDeep} 100%);
          border-bottom: 4px solid ${C.gold};
        }
        .pn-dots {
          position: absolute; inset: 0; pointer-events: none;
          background-image: radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px);
          background-size: 20px 20px;
        }
        .pn-logo {
          position: relative; width: 54px; height: 54px; object-fit: contain;
          background: white; border-radius: 50%; padding: 3px;
          box-shadow: 0 0 0 2px ${C.gold};
        }
        .pn-kicker {
          color: ${C.goldLight}; font-size: .68rem; font-weight: 700;
          letter-spacing: 2.5px; text-transform: uppercase;
        }
        .pn-office {
          color: white; font-family: 'Playfair Display', serif; font-weight: 700;
          font-size: 1.1rem; margin-top: 2px;
        }
        .pn-titlebar {
          display: flex; align-items: center; gap: 14px;
          padding: 18px 24px; border-bottom: 1.5px solid ${C.border};
        }
        .pn-shield {
          width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px;
          display: flex; align-items: center; justify-content: center;
          color: ${C.red}; background: rgba(192,21,26,0.08); border: 1.5px solid rgba(192,21,26,0.2);
        }
        .pn-title {
          font-family: 'Playfair Display', serif; color: ${C.navy};
          font-size: 1.4rem; font-weight: 900; margin: 0; line-height: 1.1;
        }
        .pn-sub { color: ${C.muted}; font-size: .82rem; margin-top: 3px; }
        .pn-body {
          overflow-y: auto; padding: 20px 28px; color: #3d3d5c;
          font-size: .95rem; line-height: 1.75; background: ${C.cream};
        }
        .pn-body p { margin: 0 0 14px; text-align: justify; }
        .pn-body strong { color: ${C.navy}; font-weight: 700; }
        .pn-rule { border: 0; border-top: 1.5px dashed rgba(26,29,94,0.18); margin: 18px 0; }
        .pn-dpo {
          display: flex; gap: 14px; align-items: flex-start;
          background: white; border: 1.5px solid ${C.border}; border-left: 4px solid ${C.red};
          border-radius: 12px; padding: 16px 18px; margin-bottom: 4px;
        }
        .pn-dpo-icon {
          width: 40px; height: 40px; flex-shrink: 0; border-radius: 10px;
          display: flex; align-items: center; justify-content: center;
          background: ${C.navy}; color: ${C.goldLight};
        }
        .pn-dpo-name { color: ${C.navy}; font-weight: 700; font-size: .98rem; margin-bottom: 4px; }
        .pn-dpo-row { font-size: .9rem; color: ${C.muted}; }
        .pn-dpo-row span { font-weight: 700; color: ${C.navy}; }
        .pn-dpo-row a { color: ${C.red}; text-decoration: none; word-break: break-all; }
        .pn-dpo-row a:hover { text-decoration: underline; }
        .pn-foot {
          padding: 16px 24px; border-top: 1.5px solid ${C.border}; background: white;
          display: flex; justify-content: center;
        }
        .pn-ack {
          padding: 13px 34px; border-radius: 10px; cursor: pointer;
          border: none; background: ${C.red}; color: white;
          font-family: inherit; font-weight: 700; font-size: .95rem; letter-spacing: .3px;
          box-shadow: 0 6px 18px rgba(192,21,26,0.3); transition: all .2s;
        }
        .pn-ack:hover { background: ${C.navy}; transform: translateY(-2px); box-shadow: 0 8px 22px rgba(26,29,94,0.3); }
        .pn-ack:focus-visible { outline: 3px solid ${C.gold}; outline-offset: 2px; }
        @keyframes pnFade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pnPop { from { opacity: 0; transform: translateY(14px) scale(.97); } to { opacity: 1; transform: none; } }
        @media (max-width: 560px) {
          .pn-head { justify-content: flex-start; padding: 14px 16px; }
          .pn-logo { width: 44px; height: 44px; }
          .pn-kicker { font-size: .6rem; letter-spacing: 1.5px; }
          .pn-office { font-size: .95rem; }
          .pn-titlebar { padding: 14px 16px; }
          .pn-title { font-size: 1.2rem; }
          .pn-body { padding: 16px 18px; font-size: .9rem; }
          .pn-body p { text-align: left; }
          .pn-ack { width: 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          .pn-backdrop, .pn-card { animation: none; }
        }
      `}</style>
    </div>
  );
}
