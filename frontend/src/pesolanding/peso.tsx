import { useState, useEffect, useRef, useCallback } from "react";
import pesoLogo from "/assets/peso-logo.png";
import heroBg from "/assets/bg.jpg";
import capizSeal from "/assets/sealofcapiz.png";
import dpoDpsLogo from "/assets/dpodps1.jpg";
import PesoNavbar from "../pesolanding/PesoNavbar";

// ── Types ────────────────────────────────────────────────────────────────────

interface ServiceCard {
  icon: string;
  title: string;
  description: string;
}

interface MVMCard {
  icon: string;
  label: string;
  text: string;
}

/**
 * A trust-badge slot. `image`/`alt`/`label` are optional so a slot can be
 * text-only — the PESO Act description below has no logo of its own, it
 * just occupies the position where the Capiz Seal badge used to sit.
 */
interface TrustBadge {
  image?: string;
  alt?: string;
  label?: string;
  text: string;
}

// ── Shared hook ──────────────────────────────────────────────────────────────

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

// ── Data ─────────────────────────────────────────────────────────────────────

const SERVICES: ServiceCard[] = [
  { icon: "💼", title: "Job Placement", description: "Matching qualified applicants with local and national employers through our extensive job referral network." },
  { icon: "✈️", title: "Overseas Employment", description: "Facilitation and pre-departure orientation for Filipinos seeking opportunities abroad through legal channels." },
  { icon: "📋", title: "Job Fairs", description: "Regular job fair events bringing together hundreds of employers and thousands of job seekers in one venue." },
  { icon: "🎓", title: "Skills Training", description: "Coordination with TESDA and other agencies to provide vocational and technical training for improved employability." },
  { icon: "🤝", title: "Career Counseling", description: "One-on-one guidance for job seekers on career choices, resume writing, and interview preparation." },
  { icon: "📊", title: "Labor Market Info", description: "Providing up-to-date labor market information to help job seekers make informed career decisions." },
];

const SERVICE_IMAGES: Record<string, string> = {
  "Job Placement": "/assets/Job_Placement.png",
  "Overseas Employment": "/assets/Overseas_Employment.png",
  "Job Fairs": "/assets/Job_Fairs.png",
  "Skills Training": "/assets/Skills_Training.png",
  "Career Counseling": "/assets/Career_Counseling.png",
  "Labor Market Info": "/assets/Labor_Market_Info.png",
};

const MARQUEE_ITEMS = [
  "Referral and Placement", "Labor Market Information",
  "Career Development Support Program", "Job Fairs",
  "Overseas Employment", "Career Counseling","Local Recruitment Activity",
  "Special Recruitment Activity","Special Program for Employment of Students",
  "Government Internship Program","JobStart","OJT/Immersion/Apprenticeship Facilitation",
  "Tulong Panghanapbuhay sa Ating Disadvantaged/Displaced Workers",
];

const FEATURED_VIDEOS = [
  {
    embedSrc: "https://www.facebook.com/plugins/video.php?height=476&href=https%3A%2F%2Fwww.facebook.com%2Freel%2F4299528403639822%2F&show_text=false&width=267&t=0",
    url: "https://www.facebook.com/reel/4299528403639822/",
    title: "PESO Capiz Reel",
    description: "Employment services and community programs.",
  },
  {
    embedSrc: "https://www.facebook.com/plugins/video.php?height=476&href=https%3A%2F%2Fwww.facebook.com%2Freel%2F908486105525091%2F&show_text=false&width=267&t=0",
    url: "https://www.facebook.com/reel/908486105525091/",
    title: "Employment Highlights",
    description: "Connecting job seekers with opportunities across Capiz.",
  },
  {
    embedSrc: "https://www.facebook.com/plugins/video.php?height=476&href=https%3A%2F%2Fwww.facebook.com%2Freel%2F1861885151449641%2F&show_text=false&width=267&t=0",
    url: "https://www.facebook.com/reel/844936451407285/",
    title: "Community Programs",
    description: "DOLE programs supporting displaced and disadvantaged workers.",
  },
];

const MVM_CARDS: MVMCard[] = [
  { icon: "📜", label: "Mandate", text: "Public Employment Service Office provides full and productive employment and decent work for all, and for this purpose, strengthens and expands existing employment facilitation service machinery of the government particularly at the local levels." },
  { icon: "🌅", label: "Vision", text: "Poverty alleviation through full, decent and gainful employment." },
  { icon: "🎯", label: "Mission", text: "We are committed to ensure prompt, timely and efficient delivery of employment services and provision of employment related information that will contribute to the poverty alleviation program of the Capiz Provincial Government." },
];

// Trust badges shown above Mandate/Vision/Mission.
const TRUST_BADGES: TrustBadge[] = [
  {
    text: "The Public Employment Service Office (PESO) is a non-fee charging multi-employment service facility or entity established or accredited pursuant to Republic Act No. 8759, otherwise known as the PESO Act of 1999. The Act provides that in order to carry out full employment and equality of employment opportunities for all, and to strengthen and expand the existing employment facilitation service machinery of the government particularly at the local levels, there shall be established in all capital towns of provinces, key cities, and other strategic areas a Public Employment Service Office.",
  },
  {
    image: dpoDpsLogo,
    alt: "Data Privacy Officer / Data Privacy Seal",
    label: "Data Privacy Compliance",
    text: "Our Data Privacy Officer (DPO) oversees how this office collects, uses, and protects your personal information, in line with the Data Privacy Act of 2012 (RA 10173) — so applicant data submitted here is handled responsibly and securely.",
  },
];

// ── Hero ──────────────────────────────────────────────────────────────────────

// Tweak these to taste.
const LOGO_OPACITY = 0.35;       // 1 = solid, lower = more see-through
const HERO_OVERLAY = 0.2;        // dark tint over the photo (0 = none)

function Hero() {
  const isMobile = useMediaQuery("(max-width: 768px)");

  // Original sizes. The PESO file has more empty padding around its art, so it's set larger to look the same size as the seal.
  const SEAL_SIZE = isMobile ? "clamp(96px, 30vw, 150px)" : "clamp(142px, 26.8vw, 310px)";
  const PESO_SIZE = isMobile ? "clamp(110px, 34vw, 170px)" : "clamp(180px, 34vw, 393px)";

  // No glow or pulsing: just the logo, slightly transparent so the Capitol shows through.
  const logoImgStyle: React.CSSProperties = {
    maxWidth: "100%",
    maxHeight: "100%",
    width: "auto",
    height: "auto",
    objectFit: "contain",
    display: "block",
    opacity: LOGO_OPACITY,
  };

  const logoBox = (size: string): React.CSSProperties => ({
    flexShrink: 0,
    width: size,
    height: size,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    animation: "fadeIn 0.8s ease both",
  });

  return (
    <section
      style={{
        marginTop: 58,
        minHeight: isMobile ? 320 : "max(calc(100vh - 56px), 480px)",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <img src={heroBg} alt="PESO Office" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", zIndex: 0 }} />
      <div style={{ position: "absolute", inset: 0, background: `rgba(0,0,0,${HERO_OVERLAY})`, zIndex: 2 }} />
      <div
        style={{
          position: "relative",
          zIndex: 3,
          display: "flex",
          alignItems: "center",
          // Desktop: logos spread to opposite sides (side padding sets how far from the edges).
          justifyContent: isMobile ? "center" : "space-between",
          gap: isMobile ? 40 : 48,
          width: "100%",
          padding: isMobile ? "32px 16px" : "40px clamp(12px, 2.5vw, 48px)",
          boxSizing: "border-box",
        }}
      >
        <div style={logoBox(SEAL_SIZE)}>
          <img src={capizSeal} alt="Seal of Capiz" style={logoImgStyle} />
        </div>
        {/* Negative right margin pushes the PESO logo further out (its image has empty padding on the right). Raise the 3vw / 44px to push more. */}
        <div style={{ ...logoBox(PESO_SIZE), marginRight: isMobile ? 0 : "calc(-1 * clamp(0px, 3vw, 44px))" }}>
          <img src={pesoLogo} alt="PESO Official Seal" style={logoImgStyle} />
        </div>
      </div>
    </section>
  );
}

// ── Marquee ───────────────────────────────────────────────────────────────────

function MarqueeBar() {
  const doubled = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  return (
    <div style={{ background: "#e8a800", padding: "12px 0", overflow: "hidden", whiteSpace: "nowrap" }}>
      <div className="marquee-track" style={{ display: "inline-block", animation: "marquee 30s linear infinite" }}>
        {doubled.map((item, i) => (
          <span key={i} style={{ fontSize: "0.82rem", fontWeight: 600, color: "#1a1d5e", letterSpacing: 1, textTransform: "uppercase", padding: "0 32px" }}>★&nbsp;&nbsp;{item}</span>
        ))}
      </div>
    </div>
  );
}

// ── Trust Badges (PESO Act description + DPO/DPS) ─────────────────────────────

function TrustBadges() {
  const isMobile = useMediaQuery("(max-width: 640px)");

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))",
        gap: isMobile ? 8 : 24,
        marginBottom: isMobile ? 28 : 44,
      }}
    >
      {TRUST_BADGES.map((badge, i) => (
        <div
          key={badge.label ?? `badge-${i}`}
          style={{
            display: "flex",
            // Stack the logo above the text on phones instead of squeezing both side by side.
            flexDirection: isMobile ? "column" : "row",
            alignItems: isMobile ? "flex-start" : "center",
            gap: isMobile ? 14 : 22,
            borderRadius: 14,
            padding: isMobile ? "14px 4px" : "22px 26px",
          }}
        >
          {badge.image && (
            <img
              src={badge.image}
              alt={badge.alt}
              style={{
                width: isMobile ? "min(160px, 50vw)" : 200,
                height: isMobile ? "min(160px, 50vw)" : 200,
                objectFit: "contain",
                flexShrink: 0,
                borderRadius: 8,
                alignSelf: isMobile ? "center" : undefined,
              }}
            />
          )}
          <div>
            {badge.label && (
              <h4 style={{ fontFamily: "'Playfair Display', serif", fontSize: "0.98rem", color: "#1a1d5e", marginBottom: 6, letterSpacing: 0.2 }}>
                {badge.label}
              </h4>
            )}
            <p style={{ fontSize: "0.86rem", color: "#5a5a7a", lineHeight: 1.7, margin: 0 }}>{badge.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Mandate / Vision / Mission ─────────────────────────────────────────────────

function MandateVisionMission() {
  const isMobile = useMediaQuery("(max-width: 640px)");
  return (
    <section style={{ padding: isMobile ? "44px 16px 0" : "70px 24px 0", background: "white" }}>
      <div style={container}>
        <TrustBadges />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 20 }}>
          {MVM_CARDS.map((c) => (
            <div key={c.label} style={{ background: "white", borderRadius: 12, padding: isMobile ? "20px 18px" : "26px 24px", border: "1px solid rgba(26,29,94,0.08)", borderTop: "4px solid #c0151a", boxShadow: "0 4px 20px rgba(26,29,94,0.06)", textAlign: "left" }}>
              <div style={{ width: 44, height: 44, borderRadius: "50%", background: "rgba(192,21,26,0.08)", border: "2px solid rgba(192,21,26,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.3rem", marginBottom: 14 }}>{c.icon}</div>
              <h4 style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.05rem", color: "#1a1d5e", marginBottom: 8, letterSpacing: 0.3 }}>{c.label}</h4>
              <p style={{ fontSize: "0.86rem", color: "#5a5a7a", lineHeight: 1.65, margin: 0 }}>{c.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Services (Full-image Carousel) ────────────────────────────────────────────

function Services() {
  const [current, setCurrent] = useState(0);
  const [fade, setFade] = useState<"visible" | "fading">("visible");
  const isMobile = useMediaQuery("(max-width: 640px)");
  const total = SERVICES.length;
  const pendingIndex = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const goTo = useCallback((index: number) => {
    if (index === current) return;
    pendingIndex.current = index;
    setFade("fading");
  }, [current]);

  const handleTransitionEnd = () => {
    if (fade === "fading" && pendingIndex.current !== null) {
      setCurrent(pendingIndex.current);
      pendingIndex.current = null;
      setFade("visible");
    }
  };

  useEffect(() => {
    const timer = setInterval(() => {
      goTo((current + 1) % total);
    }, 7000);
    return () => clearInterval(timer);
  }, [current, total, goTo]);

  const prev = () => goTo((current - 1 + total) % total);
  const next = () => goTo((current + 1) % total);

  // Swipe left/right on touch screens.
  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 40) return;
    if (dx < 0) next(); else prev();
  };

  const service = SERVICES[current];
  const imgSrc = SERVICE_IMAGES[service.title];

  const arrowBase: React.CSSProperties = {
    position: "absolute",
    top: "50%",
    transform: "translateY(-50%)",
    width: isMobile ? 40 : 48,
    height: isMobile ? 40 : 48,
    borderRadius: "50%",
    background: "#c0151a",
    border: "none",
    color: "white",
    fontSize: isMobile ? "1.2rem" : "1.6rem",
    cursor: "pointer",
    boxShadow: "0 4px 16px rgba(192,21,26,0.45)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    transition: "background 0.2s, transform 0.15s",
    zIndex: 10,
  };

  return (
    <section id="services" style={{ padding: isMobile ? "56px 16px" : "90px 24px", background: "white" }}>
      <div style={container}>
        <span style={sectionLabel}>What We Offer</span>
        <h2 style={sectionTitle}>Our Program and Services</h2>
        <p style={sectionSub}>We provide a comprehensive range of employment facilitation services to help every Filipino find decent and productive work.</p>

        <div style={{ marginTop: isMobile ? 32 : 52, position: "relative" }}>
          <div
            onTransitionEnd={handleTransitionEnd}
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
            style={{
              position: "relative", borderRadius: isMobile ? 12 : 16, overflow: "hidden",
              boxShadow: "0 8px 40px rgba(26,29,94,0.18)",
              maxWidth: isMobile ? "100%" : 800,
              margin: "0 auto", background: "#1a1d5e",
              opacity: fade === "visible" ? 1 : 0,
              transition: "opacity 0.45s ease",
              touchAction: "pan-y",
            }}
          >
            <img
              src={imgSrc}
              alt={service.title}
              style={{ width: "100%", height: "auto", display: "block", objectFit: "contain" }}
            />
          </div>

          <button onClick={prev} aria-label="Previous service" style={{ ...arrowBase, left: isMobile ? 6 : -20 }} onMouseEnter={e => { e.currentTarget.style.background = "#a01015"; e.currentTarget.style.transform = "translateY(-50%) scale(1.1)"; }} onMouseLeave={e => { e.currentTarget.style.background = "#c0151a"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}>‹</button>

          <button onClick={next} aria-label="Next service" style={{ ...arrowBase, right: isMobile ? 6 : -20 }} onMouseEnter={e => { e.currentTarget.style.background = "#a01015"; e.currentTarget.style.transform = "translateY(-50%) scale(1.1)"; }} onMouseLeave={e => { e.currentTarget.style.background = "#c0151a"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}>›</button>

          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 20 }}>
            {SERVICES.map((_, i) => (
              // The visible dot stays small; the padding gives a comfortable tap target.
              <button
                key={i}
                onClick={() => goTo(i)}
                aria-label={`Go to slide ${i + 1}`}
                style={{ background: "none", border: "none", padding: isMobile ? "10px 3px" : "0", cursor: "pointer", display: "flex", alignItems: "center" }}
              >
                <span style={{ display: "block", width: i === current ? 28 : 10, height: 10, borderRadius: 5, background: i === current ? "#c0151a" : "rgba(26,29,94,0.18)", transition: "width 0.35s ease, background 0.25s" }} />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Featured Videos ───────────────────────────────────────────────────────────

function FeaturedVideos() {
  const isMobile = useMediaQuery("(max-width: 640px)");
  return (
    <section id="videos" style={{ padding: isMobile ? "56px 16px" : "90px 24px", background: "#f4f4f6" }}>
      <div style={container}>
        <span style={sectionLabel}>On Social Media</span>
        <h2 style={sectionTitle}>Featured Videos</h2>
        <p style={sectionSub}>Watch our latest reels directly from our Facebook page — no redirect needed.</p>
        <div style={{ display: "flex", gap: isMobile ? 20 : 28, marginTop: isMobile ? 32 : 48, justifyContent: "center", flexWrap: "wrap", alignItems: "flex-start" }}>
          {FEATURED_VIDEOS.map((video, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                background: "white",
                borderRadius: 16,
                overflow: "hidden",
                boxShadow: "0 4px 24px rgba(26,29,94,0.10)",
                // Never wider than the screen; still 267px on larger displays.
                width: "min(267px, 100%)",
                flexShrink: 0,
              }}
            >
              <div style={{ position: "relative", width: "100%", aspectRatio: "267 / 476" }}>
                <iframe
                  src={video.embedSrc}
                  title={video.title}
                  loading="lazy"
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", overflow: "hidden", display: "block" }}
                  scrolling="no"
                  frameBorder={0}
                  allowFullScreen
                  allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                />
              </div>
              <div style={{ padding: "14px 16px 16px", width: "100%" }}>
                <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: "0.98rem", color: "#1a1d5e", marginBottom: 4 }}>{video.title}</h3>
                <p style={{ color: "#5a5a7a", fontSize: "0.82rem", lineHeight: 1.55, margin: "0 0 10px" }}>{video.description}</p>
                <a href={video.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#1877f2", fontSize: "0.78rem", fontWeight: 700, textDecoration: "none", padding: "6px 0" }}>
                  <span style={{ width: 16, height: 16, borderRadius: "50%", background: "#1877f2", color: "white", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "0.62rem", fontWeight: 900, flexShrink: 0 }}>f</span>
                  Open on Facebook ↗
                </a>
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 40, textAlign: "center" }}>
          <a href="https://www.facebook.com/PESOCapiz" target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 10, background: "#1877f2", color: "white", padding: "12px 28px", borderRadius: 8, textDecoration: "none", fontWeight: 700, fontSize: "0.9rem", boxShadow: "0 4px 16px rgba(24,119,242,0.35)", transition: "background 0.2s" }} onMouseEnter={e => (e.currentTarget.style.background = "#1464d8")} onMouseLeave={e => (e.currentTarget.style.background = "#1877f2")}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(255,255,255,0.2)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 900, fontSize: "0.85rem" }}>f</span>
            Follow Us on Facebook
          </a>
        </div>
      </div>
    </section>
  );
}

// Footer "Government Links" — edit the label / href here.
const GOVERNMENT_LINKS: { label: string; href: string }[] = [
  { label: "Province of Capiz", href: "https://capiz.gov.ph/" },
  { label: "Department of Labor and Employment", href: "https://dole.gov.ph/" },
  { label: "TESDA", href: "https://www.tesda.gov.ph/" },
  { label: "Department of Migrant Workers", href: "https://dmw.gov.ph/" },
  { label: "Overseas Workers Welfare Administration", href: "https://owwa.gov.ph/" },
];

// ── Footer ────────────────────────────────────────────────────────────────────

function Footer() {
  const isMobile = useMediaQuery("(max-width: 640px)");
  return (
    <footer id="about" style={{ background: "#1a1d5e", color: "rgba(255,255,255,0.6)", padding: isMobile ? "40px 16px 24px" : "48px 24px 28px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: isMobile ? 32 : 40, marginBottom: isMobile ? 28 : 40 }}>
        <div>
          <div style={{ display: "flex", flexDirection: isMobile ? "row" : "column", alignItems: isMobile ? "center" : "flex-start", gap: 14 }}>
            <img src={pesoLogo} alt="PESO" style={{ width: isMobile ? 80 : 120, height: isMobile ? 80 : 120, objectFit: "contain", display: "block", flexShrink: 0 }} />
            <div style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: "1.1rem", lineHeight: 1.3 }}>Public Employment<br />Service Office</div>
          </div>
        </div>
        <div>
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", marginBottom: 14 }}>Government Links</h5>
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
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", marginBottom: 14 }}>Contact</h5>
          <p style={{ fontSize: "0.9rem", lineHeight: 1.8, overflowWrap: "anywhere" }}>
            Room 208, 2nd Floor, Provincial Capitol, Taft St., Brgy. III, Roxas City, Capiz.<br />Philippines 5800<br /><br />
            📞 <a href="tel:+63366203550" style={{ color: "inherit", textDecoration: "none" }}>(036) 620 3550</a><br />
            ✉️ <a href="mailto:pesocapiz@gmail.com" style={{ color: "inherit", textDecoration: "none" }}>pesocapiz@gmail.com</a><br />
            🕐 Mon–Fri, 8:00 AM – 5:00 PM
          </p>
        </div>
      </div>
      <div style={{ maxWidth: 1100, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 24, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontSize: "0.82rem" }}>© 2026 Public Employment Service Office Capiz. All rights reserved.</p>
      </div>
    </footer>
  );
}

// ── Shared styles ─────────────────────────────────────────────────────────────

const container: React.CSSProperties = { maxWidth: 1100, margin: "0 auto" };
const sectionLabel: React.CSSProperties = { display: "inline-block", fontSize: "0.72rem", fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", color: "#c0151a", marginBottom: 12 };
const sectionTitle: React.CSSProperties = { fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.6rem, 6vw, 2.8rem)", color: "#1a1d5e", lineHeight: 1.2, marginBottom: 16 };
const sectionSub: React.CSSProperties = { color: "#5a5a7a", fontSize: "clamp(0.95rem, 2.6vw, 1.05rem)", lineHeight: 1.7, maxWidth: 560, fontWeight: 300, margin: 0 };

// ── Root ──────────────────────────────────────────────────────────────────────

export default function PesoLanding() {

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes marquee {
          from { transform: translateX(0); }
          to   { transform: translateX(-50%); }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
        body {
          font-family: 'Source Sans 3', sans-serif;
          background: #fdf8f0;
          overflow-x: hidden; /* guards against any stray horizontal scroll on phones */
        }
        img { max-width: 100%; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: #f1f1f1; }
        ::-webkit-scrollbar-thumb { background: #c0151a; border-radius: 3px; }

        /* Slightly slower marquee on small screens so it stays readable. */
        @media (max-width: 640px) {
          .marquee-track { animation-duration: 40s !important; }
        }
      `}</style>

      <PesoNavbar />
      <Hero />
      <MarqueeBar />
      <MandateVisionMission />
      <Services />
      <FeaturedVideos />
      <Footer />
    </>
  );
}