import { useState, useEffect } from "react";
import jobstartHeroBg from "/assets/JOBSTART/jobstart.png";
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

export default function JobStartPage() {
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
            src={jobstartHeroBg}
            alt="JobStart Philippines"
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
                DOLE Program · RA 10869
              </span>
            </div>

            <h1
              style={{
                fontFamily: "'Playfair Display', serif",
                fontSize: "clamp(2.1rem, 5.5vw, 4rem)",
                color: "white",
                lineHeight: 1.15,
                letterSpacing: 0.5,
                textShadow: "0 2px 20px rgba(0,0,0,0.5)",
                marginBottom: 14,
              }}
            >
              JobStart<br />Philippines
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
              JobStart — P.E.S.O. Capiz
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
              A DOLE youth employment facilitation program that helps Filipinos aged 18–24 bridge
              the gap between school and work through career coaching, life skills and technical
              training, and paid internships with private-sector employers.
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
              <strong>Program Objective:</strong> To improve the employability of at-risk youth who are
              out of school, out of work, and not in training, through free life skills and technical
              training, one-on-one career coaching, and paid internships that lead to full-cycle
              employment facilitation.
            </p>
          </div>
        </section>

        {/* ── Qualifications strip ── */}
        <section style={{ padding: isMobile ? "40px 24px 0" : "56px 24px 0" }}>
          <div style={{ maxWidth: 1180, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: isMobile ? 28 : 36 }}>
              <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 4, textTransform: "uppercase", color: COLORS.red, display: "block", marginBottom: 10 }}>
                Who Can Apply
              </span>
              <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: isMobile ? "1.7rem" : "2.2rem", color: COLORS.navy, margin: "0 0 12px" }}>
                Trainee Qualifications
              </h2>
            </div>
            <div style={{
              display:             "grid",
              gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(240px, 1fr))",
              gap:                 16,
              marginBottom:        isMobile ? 40 : 56,
            }}>
              {[
                { icon: "🇵🇭", text: "Filipino citizen" },
                { icon: "🎂", text: "18 to 24 years old (17-year-olds may register if they turn 18 by the technical training stage)" },
                { icon: "🎓", text: "At least reached high school level" },
                { icon: "📋", text: "Not currently employed, studying, or undergoing training" },
              ].map((item, i) => (
                <div key={i} style={{
                  display:      "flex",
                  alignItems:   "flex-start",
                  gap:          12,
                  background:   "white",
                  border:       "1.5px solid rgba(26,29,94,0.10)",
                  borderRadius: 12,
                  padding:      "18px 18px",
                }}>
                  <span style={{ fontSize: "1.3rem" }}>{item.icon}</span>
                  <span style={{ fontSize: "0.86rem", color: COLORS.bodyText, lineHeight: 1.5 }}>{item.text}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

      </div>
    </>
  );
}