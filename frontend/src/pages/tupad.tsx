import { useState, useEffect } from "react";
import tupadHeroBg from "/assets/TUPAD/tupad.png";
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

export default function TupadPage() {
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

        {/* ── Navbar (shared site navbar, same as OJT/SPES/GIP pages) ── */}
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
            src={tupadHeroBg}
            alt="TUPAD Program"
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
          <div style={{ position: "absolute", inset: 0, background: "rgba(10,12,50,0.62)", zIndex: 1 }} />

          <div
            style={{
              position: "relative",
              zIndex: 2,
              maxWidth: 1000,
              margin: "0 auto",
              padding: isMobile ? "72px 24px" : "90px 28px",
              textAlign: "center",
              animation: "fadeUp 0.9s ease both",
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
                DOLE Emergency Employment Program
              </span>
            </div>

            <h1
              style={{
                fontFamily: "'Playfair Display', serif",
                fontSize: "clamp(2.3rem, 6vw, 4.6rem)",
                color: "white",
                lineHeight: 1.12,
                letterSpacing: 1,
                textShadow: "0 2px 20px rgba(0,0,0,0.5)",
                marginBottom: 14,
              }}
            >
              TUPAD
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
              Tulong Panghanapbuhay sa Ating Disadvantaged/Displaced Workers
            </p>

            <div style={{ width: 100, height: 4, background: COLORS.red, borderRadius: 2, margin: "0 auto 28px" }} />

            <p
              style={{
                color: "rgba(255,255,255,0.88)",
                fontSize: "clamp(0.95rem, 1.6vw, 1.15rem)",
                lineHeight: 1.85,
                fontWeight: 300,
                maxWidth: 700,
                margin: "0 auto 34px",
                textShadow: "0 1px 6px rgba(0,0,0,0.4)",
              }}
            >
              A DOLE community-based program that provides short-term emergency employment to
              displaced, disadvantaged, and underemployed workers in the informal sector, engaging
              them in socially and economically useful community projects while they get back on
              their feet.
            </p>
          </div>
        </section>

        {/* ── Objective strip ── */}
        <section style={{ background: COLORS.red, padding: isMobile ? "28px 24px" : "32px 24px" }}>
          <div style={{ maxWidth: 1180, margin: "0 auto" }}>
            <p style={{
              color: "white", fontSize: isMobile ? "0.95rem" : "1.05rem", lineHeight: 1.7,
              margin: 0, textAlign: "center", maxWidth: 780, marginLeft: "auto", marginRight: "auto",
            }}>
              <strong>Program Objective:</strong> To provide immediate, short-term wage employment to
              disadvantaged and displaced workers whose livelihoods have been affected by crises or
              economic disruption, while engaging them in community projects that benefit their own
              neighborhoods.
            </p>
          </div>
        </section>

      </div>
    </>
  );
}