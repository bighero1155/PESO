import { useState, useEffect } from "react";
import pesoLogo from "/assets/peso-logo.png";

// ── Footer ────────────────────────────────────────────────────────────────────
// Shared footer for every PESO page. Self-contained: it has its own media-query
// hook and sets its own margins, so it looks the same whether or not the page
// has a global CSS reset. Usage:  <Footer />

// "Government Links" — edit the label / href here and it updates on every page.
const GOVERNMENT_LINKS: { label: string; href: string }[] = [
  { label: "Province of Capiz", href: "https://capiz.gov.ph/" },
  { label: "Department of Labor and Employment", href: "https://dole.gov.ph/" },
  { label: "Technical Education and Skills Development Authority", href: "https://www.tesda.gov.ph/" },
  { label: "Department of Migrant Workers", href: "https://dmw.gov.ph/" },
  { label: "Overseas Workers Welfare Administration", href: "https://owwa.gov.ph/" },
];

/**
 * Tracks a media query. The initial value is read synchronously so mobile
 * visitors don't get a flash of the desktop layout on first paint.
 */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(query).matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [query]);

  return matches;
}

export default function Footer() {
  const isMobile = useMediaQuery("(max-width: 640px)");
  return (
    <footer
      id="about"
      style={{
        background: "#1a1d5e",
        color: "rgba(255,255,255,0.6)",
        padding: isMobile ? "40px 16px 24px" : "48px 24px 28px",
        boxSizing: "border-box",
        fontFamily: "'Source Sans 3', sans-serif",
      }}
    >
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: isMobile ? 32 : 40, marginBottom: isMobile ? 28 : 40 }}>
        <div>
          <div style={{ display: "flex", flexDirection: isMobile ? "row" : "column", alignItems: isMobile ? "center" : "flex-start", gap: 14 }}>
            <img src={pesoLogo} alt="PESO" style={{ width: isMobile ? 80 : 120, height: isMobile ? 80 : 120, objectFit: "contain", display: "block", flexShrink: 0 }} />
            <div style={{ fontFamily: "'Playfair Display', Georgia, serif", color: "white", fontSize: "1.1rem", lineHeight: 1.3 }}>Public Employment<br />Service Office</div>
          </div>
        </div>
        <div>
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", margin: "0 0 14px" }}>Government Links</h5>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: isMobile ? 4 : 8 }}>
            {GOVERNMENT_LINKS.map(link => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  // Taller hit area on phones so links are easy to tap.
                  style={{ display: "inline-block", padding: isMobile ? "6px 0" : 0, color: "rgba(255,255,255,0.55)", textDecoration: "none", fontSize: "0.9rem" }}
                  onMouseEnter={e => (e.currentTarget.style.color = "white")}
                  onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.55)")}
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", margin: "0 0 14px" }}>Contact</h5>
          <p style={{ fontSize: "0.9rem", lineHeight: 1.8, overflowWrap: "anywhere", margin: 0 }}>
            Room 208, 2nd Floor, Provincial Capitol, Taft St., Brgy. III, Roxas City, Capiz.<br />Philippines 5800<br /><br />
            ☎️ <a href="tel:+63366203550" style={{ color: "inherit", textDecoration: "none" }}>(036) 620 3550</a><br />
            📱 <a href="tel:+639171228172" style={{ color: "inherit", textDecoration: "none" }}>0917 122 8172</a><br />
            ✉️ <a href="mailto:pesocapiz@gmail.com" style={{ color: "inherit", textDecoration: "none" }}>pesocapiz@gmail.com</a><br />
            🕐 Mon–Fri, 8:00 AM – 5:00 PM
          </p>
        </div>
      </div>
      <div style={{ maxWidth: 1100, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 24, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontSize: "0.82rem", margin: 0 }}>© 2026 Public Employment Service Office Capiz. All rights reserved.</p>
      </div>
    </footer>
  );
}