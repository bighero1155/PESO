import { useState, useEffect } from "react";
import spesHeroBg from "/assets/spesbg.png";
import spesLogo from "/assets/spes.png";
import PesoNavbar from "../pesolanding/PesoNavbar";

// ── Design tokens ─────────────────────────────────────────────────────────────

const COLORS = {
  red:       "#c0151a",
  redHover:  "#a01015",
  navy:      "#1a1d5e",
  gold:      "#f5c842",
  green:     "#3fae5a",
  greenText: "#2f8a48",
  bodyText:  "#5a5a7a",
  mutedText: "#9a9ab0",
  cream:     "#fdf8f0",
};

// ── Root page component ───────────────────────────────────────────────────────

export default function SpesPage() {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, []);

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes lbFadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes lbPopIn  { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } }
        * { box-sizing: border-box; }
        body { font-family: 'Source Sans 3', sans-serif; background: ${COLORS.cream}; margin: 0; }
      `}</style>

      <div style={{ minHeight: "100vh", background: COLORS.cream }}>

        {/* ── Navbar (shared site navbar, same as OJT page) ── */}
        <PesoNavbar />

        {/* ── Hero ── */}
        <section
          style={{
            marginTop: 58,
            minHeight: isMobile ? "calc(60vh - 58px)" : "calc(100vh - 58px)",
            position: "relative",
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <img
            src={spesHeroBg}
            alt="SPES Program"
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
              objectPosition: "center",
              zIndex: 0,
            }}
          />

          {/* Blue gradient overlay — sits directly in front of the background image */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: isMobile
                ? "linear-gradient(180deg, rgba(10,20,90,0.92) 0%, rgba(26,29,94,0.85) 55%, rgba(30,70,170,0.75) 100%)"
                : "linear-gradient(110deg, rgba(10,20,90,0.94) 0%, rgba(26,29,94,0.86) 45%, rgba(30,70,170,0.62) 100%)",
              zIndex: 1,
            }}
          />

          <div
            style={{
              position: "relative",
              zIndex: 2,
              width: "100%",
              maxWidth: 1180,
              margin: "0 auto",
              padding: isMobile ? "56px 24px" : "90px 28px",
              display: "flex",
              flexDirection: isMobile ? "column-reverse" : "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: isMobile ? 32 : 56,
              animation: "fadeUp 0.9s ease both",
            }}
          >
            {/* ── Left: text ── */}
            <div
              style={{
                flex: isMobile ? "none" : "1 1 0",
                minWidth: 0,
                textAlign: isMobile ? "center" : "left",
              }}
            >
              <div style={{
                display:      "inline-flex",
                alignItems:   "center",
                gap:          8,
                background:   "rgba(245,200,66,0.12)",
                border:       "1px solid rgba(245,200,66,0.25)",
                borderRadius: 99,
                padding:      "5px 14px",
                marginBottom: 22,
              }}>
                <span style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: 3, textTransform: "uppercase", color: COLORS.gold }}>
                  DOLE Program
                </span>
              </div>

              <h1
                style={{
                  fontFamily: "'Playfair Display', serif",
                  fontSize: "clamp(2.1rem, 5vw, 3.6rem)",
                  color: "white",
                  lineHeight: 1.15,
                  letterSpacing: 0.5,
                  textShadow: "0 2px 20px rgba(0,0,0,0.5)",
                  margin: "0 0 14px",
                }}
              >
                Special Program for<br />Employment of Students
              </h1>

              <p style={{
                fontSize: "0.72rem",
                fontWeight: 800,
                letterSpacing: 3,
                textTransform: "uppercase",
                color: COLORS.gold,
                margin: "0 0 26px",
                textShadow: "0 1px 6px rgba(0,0,0,0.4)",
              }}>
                SPES — P.E.S.O. Capiz
              </p>

              <div style={{ width: 100, height: 4, background: COLORS.red, borderRadius: 2, margin: isMobile ? "0 auto 28px" : "0 0 28px" }} />

              <p
                style={{
                  color: "rgba(255,255,255,0.88)",
                  fontSize: "clamp(0.95rem, 1.5vw, 1.1rem)",
                  lineHeight: 1.85,
                  fontWeight: 300,
                  maxWidth: 640,
                  margin: isMobile ? "0 auto" : 0,
                  textShadow: "0 1px 6px rgba(0,0,0,0.4)",
                }}
              >
                The Special Program for Employment of Students (SPES) youth employability program
                which aims to provide short-term employment to underprivileged students,
                out-of-school youth (OSY), and dependents of displaced or would-be displaced workers.
                The program helps in augmenting the family’s income and in ensuring that
                beneficiaries are able to pursue their education.
              </p>
            </div>

            {/* ── Right: logo ── */}
            <div
              style={{
                flex: isMobile ? "none" : "0 0 auto",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <img
                src={spesLogo}
                alt="SPES Logo"
                style={{
                  width: isMobile ? "min(260px, 70vw)" : "clamp(320px, 38vw, 480px)",
                  height: "auto",
                  objectFit: "contain",
                  display: "block",
                  filter: "drop-shadow(0 12px 32px rgba(0,0,0,0.45))",
                }}
              />
            </div>
          </div>
        </section>

        {/* ── Objective strip ── */}
        <section style={{ background: COLORS.red, padding: isMobile ? "28px 24px" : "32px 24px" }}>
          <div style={{ maxWidth: 1180, margin: "0 auto" }}>
            <p style={{
              color: "white", fontSize: isMobile ? "0.95rem" : "1.05rem", lineHeight: 1.7,
              margin: 0, textAlign: "center", maxWidth: 780, marginLeft: "auto", marginRight: "auto",
            }}>
              <strong>Program Objective:</strong> To provide temporary employment to poor but deserving students,
              augment their family income, and ensure that financial constraints will not prevent them from
              pursuing or finishing their education.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}