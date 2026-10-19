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

interface Program {
  num: string;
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
  "Job Placement":       "/assets/Job_Placement.png",
  "Overseas Employment": "/assets/Overseas_Employment.png",
  "Job Fairs":           "/assets/Job_Fairs.png",
  "Skills Training":     "/assets/Skills_Training.png",
  "Career Counseling":   "/assets/Career_Counseling.png",
  "Labor Market Info":   "/assets/Labor_Market_Info.png",
};

// History text shown in the hero (under the heading).
const HISTORY_TITLE = "The PUBLIC EMPLOYMENT SERVICE OFFICE";
const HISTORY_PARAGRAPHS: string[] = [
  "Since its inception in 2011 by virtue of Ordinance No. 028, Series of 2011 entitled “An Ordinance Establishing the Public Employment Service Office (PESO) of the Provincial Government of Capiz and Enumerating its Objectives, Functions and Services,” then Governor Victor A. Tanco designated then Vice Governor Esteban Evan B. Contreras as PESO Manager. PESO back then implemented only two notable programs, a Job Fair during the annual Capiztahan and the Special Program for Employment of Students or SPES. Budget allocation then was included in the Gender and Development (GAD) Plan and Budget of the Office of the Vice Governor.",
  "In 2016, upon the assumption to office of then Governor Antonio A. Del Rosario, he placed PESO under the Office of the Governor and designated, as PESO Manager, John Leo Marco D. Beldia who is now the Provincial Government Department Head (PESO Manager) whose appointment took effect last March, 2024.",
  "Governor Del Rosario’s appreciation of the PESO gave rise to its evolution into becoming a true and productive frontline office of the Capiz Provincial Government. For the first time, PESO was provided its own budget allocation included in the LGU’s 2017 Performance Budget giving way to the implementation of more programs. A total of 663,200.00 for its MOOE under the General fund and 505,000.00 under the GAD Plan and Budget for its two other programs were approved for PESO that year. The year after, Labor and Employment Officer III became the first PESO Plantilla that was created paving the way for continuity. This Plantilla position was given to PESO’s first PESO Manager-designate.",
  "Five years later, in 2023, now under the visionary leadership of Governor Fredenil H. Castro, PESO was granted its third plantilla position and its second permanent employee. In 2025, two more plantilla positions were created bringing to four the total of permanent employees now manning PESO’s operation. Budget allocation under the General Fund increased to more than 4,000,000.00 while that under the GAD Plan and Budget also increased to 2,000,000.00 compared to 2017.",
  "Putting it in the words of Governor Castro, ten years after it was placed under its first non-politician leader, PESO has become a true “work horse” of the Capiz Provincial Government, providing more employment opportunities to the People of Capiz.",
];

const PROGRAMS: Program[] = [
  { num: "01", title: "TUPAD – Tulong Panghanapbuhay sa Ating Disadvantaged/Displaced Workers", description: "Community-based package of assistance for informal economy workers, displaced or underemployed individuals." },
  { num: "02", title: "SPES – Special Program for Employment of Students", description: "Helping poor but deserving students by providing temporary employment during summer or Christmas break." },
  { num: "03", title: "Government Internship Program (GIP)", description: "Providing college students with government internship experience and exposure to public service." },
  { num: "04", title: "Livelihood and Self-Employment Assistance", description: "Supporting displaced workers and underprivileged community members with livelihood kits and financial assistance." },
];

const MARQUEE_ITEMS = [
  "Job Placement Assistance", "Livelihood Programs", "Overseas Employment",
  "Skills Training", "Job Fairs", "Makakahanap Ng Trabaho",
  "Special Hiring", "Career Counseling",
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
//
// The first slot used to show the Capiz Seal + a short blurb — that logo has
// moved up into the Hero (next to the PESO logo), so this slot now carries
// the official PESO Act description instead (text-only, no image).
//
// The second slot is unchanged: the DPO/DPS mark signals Data Privacy Act
// compliance for applicants submitting personal information through this
// portal.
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

function Hero() {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Small vertical-nudge knobs, kept around in case the source art ever
  // needs a manual correction — 0 means no nudge, since alignItems: "center"
  // on the row already keeps both boxes' centers level with each other.
  const PESO_LOGO_OFFSET_Y = 0;
  const CAPIZ_SEAL_OFFSET_Y = 0;

  const SEAL_SIZE = "clamp(142px, 26.8vw, 310px)";
  const PESO_SIZE = "clamp(180px, 34vw, 393px)";

  // ── Desktop placement ──────────────────────────────────────────────────────
  // On desktop the two logos sit in the top corners of the hero (Province seal
  // top-left, PESO logo top-right). Each one is centred on its target point,
  // given as a share of the hero's width / height, but is never allowed to
  // leave the hero: EDGE is the minimum gap to the hero's edges. Because the
  // logos are big, that keeps them as close to the target as they can get
  // while staying fully visible. Mobile keeps its original stacked layout.
  const EDGE = 16; // px
  const SEAL_AT = { x: 9.61,  y: 12.4 }; // % of hero width / height
  const PESO_AT_X = 89.55;

  // The PESO logo is vertically aligned to the Province seal: its visible circle
  // is centred level with the seal's. The PESO artwork has a little transparent
  // padding, so its visible circle sits about PESO_ART_PAD (a share of the logo's
  // size) above its box centre; that is corrected for here. PESO_NUDGE is an
  // extra manual adjustment in px (negative = up / left); 0 = none.
  const PESO_ART_PAD = 0.0254;
  // Same idea sideways: the artwork has transparent space on its right, so the
  // box is pushed right by this share of the logo's size. That puts the visible
  // circle the same distance from the right edge as the seal is from the left.
  const PESO_ART_PAD_X = 0.104;
  const PESO_NUDGE = { x: 0, y: 0 };

  const sealTop = `max(${EDGE}px, calc(${SEAL_AT.y}% - ${SEAL_SIZE} / 2))`;

  const sealPos: React.CSSProperties = isMobile ? {} : {
    position: "absolute",
    left: `max(${EDGE}px, calc(${SEAL_AT.x}% - ${SEAL_SIZE} / 2))`,
    top:  sealTop,
  };
  const pesoPos: React.CSSProperties = isMobile ? {} : {
    position: "absolute",
    left: `calc(min(calc(100% - ${EDGE}px - ${PESO_SIZE}), calc(${PESO_AT_X}% - ${PESO_SIZE} / 2)) + ${PESO_SIZE} * ${PESO_ART_PAD_X} + ${PESO_NUDGE.x}px)`,
    top:  `calc(${sealTop} + ${SEAL_SIZE} / 2 - ${PESO_SIZE} / 2 + ${PESO_SIZE} * ${PESO_ART_PAD} + ${PESO_NUDGE.y}px)`,
  };

  const capizSealLogo = (
    <div
      style={{
        flexShrink: 0,
        width: SEAL_SIZE,
        height: SEAL_SIZE,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "visible",
        animation: "fadeIn 0.8s ease both",
        transform: `translateY(${CAPIZ_SEAL_OFFSET_Y}px)`,
        ...sealPos,
      }}
    >
      <img
        src={capizSeal}
        alt="PESO Official Seal"
        style={{
          maxWidth: "100%",
          maxHeight: "100%",
          width: "auto",
          height: "auto",
          objectFit: "contain",
          display: "block",
          filter: "drop-shadow(0 0 30px rgba(255,255,255,0.3)) drop-shadow(0 4px 20px rgba(0,0,0,0.6))",
          animation: "pulseGlow 4s ease-in-out infinite",
        }}
      />
    </div>
  );

  const pesoLogoBox = (
    <div
      style={{
        flexShrink: 0,
        width: PESO_SIZE,
        height: PESO_SIZE,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "visible",
        animation: "fadeIn 0.8s ease both",
        transform: `translateY(${PESO_LOGO_OFFSET_Y}px)`,
        ...pesoPos,
      }}
    >
      <img
        src={pesoLogo}
        alt="PESO Official Seal"
        style={{
          maxWidth: "100%",
          maxHeight: "100%",
          width: "auto",
          height: "auto",
          objectFit: "contain",
          display: "block",
          filter: "drop-shadow(0 0 30px rgba(255,255,255,0.3)) drop-shadow(0 4px 20px rgba(0,0,0,0.6))",
          animation: "pulseGlow 4s ease-in-out infinite",
        }}
      />
    </div>
  );

  // Outlined text so it stays readable over the busy background photo.
  const OUTLINE = "-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000, 0 0 8px rgba(0,0,0,0.9), 0 2px 10px rgba(0,0,0,0.8)";
  const OUTLINE_HEAD = "-2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 2px 2px 0 #000, 0 -2px 0 #000, 0 2px 0 #000, -2px 0 0 #000, 2px 0 0 #000, 0 0 12px rgba(0,0,0,0.9)";

  // Desktop: the text scrolls upward like the Star Wars opening crawl, in the
  // lower part of the hero. CRAWL_TOP is where that area starts (share of the
  // hero's height) — it is kept below the corner logos. CRAWL_SECONDS is the
  // time for one full pass: raise it for slower, lower it for faster.
  const [crawlPaused, setCrawlPaused] = useState(false);
  const CRAWL_TOP = 42;      // %
  const CRAWL_SECONDS = 110; // s
  const CRAWL_TILT = 16;     // deg — how far the text leans back
  const crawlH = `calc(max(calc(100vh - 56px), 480px) * ${(100 - CRAWL_TOP) / 100})`;

  const historyText = (
    <div
      style={{
        position: "relative",
        zIndex: 3,
        width: "100%",
        maxWidth: isMobile ? undefined : 1000,
        margin: "0 auto",
        boxSizing: "border-box",
        padding: isMobile ? "0" : "0 24px",
        animation: isMobile ? "fadeUp 0.9s ease both" : undefined,
      }}
    >
      <h1
        style={{
          fontFamily: "'Playfair Display', serif",
          fontWeight: 900,
          color: "#f5c842",
          fontSize: isMobile ? "1.5rem" : "clamp(1.5rem, 2.6vw, 2.5rem)",
          lineHeight: 1.2,
          letterSpacing: 1,
          textAlign: "center",
          margin: "0 0 24px",
          textShadow: OUTLINE_HEAD,
        }}
      >
        {HISTORY_TITLE}
      </h1>
      {HISTORY_PARAGRAPHS.map((para, i) => (
        <p
          key={i}
          style={{
            color: "white",
            fontSize: isMobile ? "0.95rem" : "clamp(0.92rem, 1.05vw, 1.05rem)",
            fontWeight: 600,
            lineHeight: 1.75,
            textAlign: "justify",
            margin: "0 0 16px",
            textShadow: OUTLINE,
          }}
        >
          {para}
        </p>
      ))}
    </div>
  );

  return (
    <section style={{ marginTop: 58, minHeight: isMobile ? "auto" : "max(calc(100vh - 56px), 480px)", position: "relative", overflow: "hidden", display: "flex", alignItems: "center" }}>
      <img src={heroBg} alt="PESO Office" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "center", zIndex: 0 }} />
      <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,0.52)", zIndex: 2 }} />
      {isMobile ? (
        <div
          style={{
            position: "relative",
            zIndex: 3,
            maxWidth: 1100,
            margin: "0 auto",
            padding: "56px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            flexWrap: "wrap",
            gap: 28,
            width: "100%",
          }}
        >
          {capizSealLogo}
          {pesoLogoBox}
          {historyText}
        </div>
      ) : (
        // Desktop: the logos position themselves absolutely inside the hero.
        <>
          <div style={{ position: "absolute", inset: 0, zIndex: 3, pointerEvents: "none" }}>
            {capizSealLogo}
            {pesoLogoBox}
          </div>
          <div
            onMouseEnter={() => setCrawlPaused(true)}
            onMouseLeave={() => setCrawlPaused(false)}
            className="crawl-stage"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${CRAWL_TOP}%`,
              bottom: 0,
              zIndex: 3,
              overflow: "hidden",
              perspective: 700,
              perspectiveOrigin: "50% 100%",
              // Text fades out as it recedes into the distance.
              WebkitMaskImage: "linear-gradient(to bottom, transparent 0%, #000 38%)",
              maskImage: "linear-gradient(to bottom, transparent 0%, #000 38%)",
              ["--crawl-h" as string]: crawlH,
            }}
          >
            <div style={{ position: "absolute", inset: 0, transformOrigin: "50% 100%", transform: `rotateX(${CRAWL_TILT}deg)` }}>
              <div
                className="crawl-inner"
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: 0,
                  paddingTop: "var(--crawl-h)",
                  paddingBottom: 40,
                  animation: `crawlUp ${CRAWL_SECONDS}s linear infinite`,
                  animationPlayState: crawlPaused ? "paused" : "running",
                }}
              >
                {historyText}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

// ── Marquee ───────────────────────────────────────────────────────────────────

function MarqueeBar() {
  const doubled = [...MARQUEE_ITEMS, ...MARQUEE_ITEMS];
  return (
    <div style={{ background: "#e8a800", padding: "12px 0", overflow: "hidden", whiteSpace: "nowrap" }}>
      <div style={{ display: "inline-block", animation: "marquee 30s linear infinite" }}>
        {doubled.map((item, i) => (
          <span key={i} style={{ fontSize: "0.82rem", fontWeight: 600, color: "#1a1d5e", letterSpacing: 1, textTransform: "uppercase", padding: "0 32px" }}>★&nbsp;&nbsp;{item}</span>
        ))}
      </div>
    </div>
  );
}

// ── Trust Badges (PESO Act description + DPO/DPS) ─────────────────────────────
// Sits at the very top of the Mandate/Vision/Mission section, above the MVM
// cards. The first slot is text-only (the official PESO Act description);
// the second still carries the DPO/DPS logo and blurb.

function TrustBadges() {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: 24, marginBottom: 44 }}>
      {TRUST_BADGES.map((badge, i) => (
        <div
          key={badge.label ?? `badge-${i}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 22,
            borderRadius: 14,
            padding: "22px 26px",
          }}
        >
          {badge.image && (
            <img
              src={badge.image}
              alt={badge.alt}
              style={{
                width: 200,
                height: 200,
                objectFit: "contain",
                flexShrink: 0,
                borderRadius: 8,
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
  return (
    <section style={{ padding: "70px 24px 0", background: "white" }}>
      <div style={container}>
        <TrustBadges />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 20 }}>
          {MVM_CARDS.map((c) => (
            <div key={c.label} style={{ background: "white", borderRadius: 12, padding: "26px 24px", border: "1px solid rgba(26,29,94,0.08)", borderTop: "4px solid #c0151a", boxShadow: "0 4px 20px rgba(26,29,94,0.06)", textAlign: "left" }}>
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
  const [isMobile, setIsMobile] = useState(false);
  const total = SERVICES.length;
  const pendingIndex = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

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

  const service = SERVICES[current];
  const imgSrc = SERVICE_IMAGES[service.title];

  return (
    <section id="services" style={{ padding: "90px 24px", background: "white" }}>
      <div style={container}>
        <span style={sectionLabel}>What We Offer</span>
        <h2 style={sectionTitle}>Our Core Services</h2>
        <p style={sectionSub}>We provide a comprehensive range of employment facilitation services to help every Filipino find decent and productive work.</p>

        <div style={{ marginTop: 52, position: "relative" }}>
          <div
            onTransitionEnd={handleTransitionEnd}
            style={{
              position: "relative", borderRadius: 16, overflow: "hidden",
              boxShadow: "0 8px 40px rgba(26,29,94,0.18)",
              maxWidth: isMobile ? "100%" : 800,
              margin: "0 auto", background: "#1a1d5e",
              opacity: fade === "visible" ? 1 : 0,
              transition: "opacity 0.45s ease",
            }}
          >
            <img
              src={imgSrc}
              alt={service.title}
              style={{ width: "100%", height: "auto", display: "block", objectFit: "contain" }}
            />
          </div>

          <button onClick={prev} aria-label="Previous service" style={{ position: "absolute", top: "50%", left: isMobile ? 4 : -20, transform: "translateY(-50%)", width: isMobile ? 36 : 48, height: isMobile ? 36 : 48, borderRadius: "50%", background: "#c0151a", border: "none", color: "white", fontSize: isMobile ? "1.2rem" : "1.6rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(192,21,26,0.45)", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s, transform 0.15s", zIndex: 10 }} onMouseEnter={e => { e.currentTarget.style.background = "#a01015"; e.currentTarget.style.transform = "translateY(-50%) scale(1.1)"; }} onMouseLeave={e => { e.currentTarget.style.background = "#c0151a"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}>‹</button>

          <button onClick={next} aria-label="Next service" style={{ position: "absolute", top: "50%", right: isMobile ? 4 : -20, transform: "translateY(-50%)", width: isMobile ? 36 : 48, height: isMobile ? 36 : 48, borderRadius: "50%", background: "#c0151a", border: "none", color: "white", fontSize: isMobile ? "1.2rem" : "1.6rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(192,21,26,0.45)", display: "flex", alignItems: "center", justifyContent: "center", transition: "background 0.2s, transform 0.15s", zIndex: 10 }} onMouseEnter={e => { e.currentTarget.style.background = "#a01015"; e.currentTarget.style.transform = "translateY(-50%) scale(1.1)"; }} onMouseLeave={e => { e.currentTarget.style.background = "#c0151a"; e.currentTarget.style.transform = "translateY(-50%) scale(1)"; }}>›</button>

          <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 20 }}>
            {SERVICES.map((_, i) => (
              <button key={i} onClick={() => goTo(i)} aria-label={`Go to slide ${i + 1}`} style={{ width: i === current ? 28 : 10, height: 10, borderRadius: 5, border: "none", background: i === current ? "#c0151a" : "rgba(26,29,94,0.18)", cursor: "pointer", padding: 0, transition: "width 0.35s ease, background 0.25s" }} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Featured Videos ───────────────────────────────────────────────────────────

function FeaturedVideos() {
  return (
    <section id="videos" style={{ padding: "90px 24px", background: "#f4f4f6" }}>
      <div style={container}>
        <span style={sectionLabel}>On Social Media</span>
        <h2 style={sectionTitle}>Featured Videos</h2>
        <p style={sectionSub}>Watch our latest reels directly from our Facebook page — no redirect needed.</p>
        <div style={{ display: "flex", gap: 28, marginTop: 48, justifyContent: "center", flexWrap: "wrap", alignItems: "flex-start" }}>
          {FEATURED_VIDEOS.map((video, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", background: "white", borderRadius: 16, overflow: "hidden", boxShadow: "0 4px 24px rgba(26,29,94,0.10)", width: 267, flexShrink: 0 }}>
              <iframe src={video.embedSrc} width="267" height="476" style={{ border: "none", overflow: "hidden", display: "block" }} scrolling="no" frameBorder={0} allowFullScreen allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" />
              <div style={{ padding: "14px 16px 16px", width: "100%" }}>
                <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: "0.98rem", color: "#1a1d5e", marginBottom: 4 }}>{video.title}</h3>
                <p style={{ color: "#5a5a7a", fontSize: "0.82rem", lineHeight: 1.55, margin: "0 0 10px" }}>{video.description}</p>
                <a href={video.url} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "#1877f2", fontSize: "0.78rem", fontWeight: 700, textDecoration: "none" }}>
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

// ── Programs ──────────────────────────────────────────────────────────────────

function Programs() {
  return (
    <section id="programs" style={{ padding: "90px 24px", background: "#f4f4f6" }}>
      <div style={container}>
        <span style={sectionLabel}>Government Programs</span>
        <h2 style={sectionTitle}>Special Employment Programs</h2>
        <p style={sectionSub}>We implement various DOLE programs designed to address specific employment needs across different sectors.</p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 20, marginTop: 52 }}>
          {PROGRAMS.map((p) => (<ProgramItem key={p.num} {...p} />))}
        </div>
      </div>
    </section>
  );
}

function ProgramItem({ num, title, description }: Program) {
  const [hovered, setHovered] = useState(false);
  return (
    <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} style={{ display: "flex", alignItems: "flex-start", gap: 18, background: "white", borderRadius: 10, padding: 24, borderLeft: "4px solid #c0151a", boxShadow: hovered ? "0 8px 28px rgba(0,0,0,0.08)" : "none", transition: "box-shadow 0.25s" }}>
      <span style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.8rem", fontWeight: 900, color: "rgba(192,21,26,0.15)", lineHeight: 1, minWidth: 42 }}>{num}</span>
      <div>
        <h4 style={{ fontSize: "1rem", fontWeight: 600, color: "#1a1d5e", marginBottom: 6 }}>{title}</h4>
        <p style={{ fontSize: "0.88rem", color: "#5a5a7a", lineHeight: 1.6, margin: 0 }}>{description}</p>
      </div>
    </div>
  );
}

// Footer "Government Links" — edit the label / href here.
const GOVERNMENT_LINKS: { label: string; href: string }[] = [
  { label: "Office of the President", href: "https://op-proper.gov.ph/" },
  { label: "Office of the Vice President", href: "https://ovp.gov.ph/" },
  { label: "Senate of the Philippines", href: "https://www.senate.gov.ph/" },
  { label: "House of Representatives", href: "https://www.congress.gov.ph/" },
  { label: "Province of Capiz",        href: "https://capiz.gov.ph/" },
];

// ── Footer ────────────────────────────────────────────────────────────────────

function Footer() {
  return (
    <footer id="about" style={{ background: "#1a1d5e", color: "rgba(255,255,255,0.6)", padding: "48px 24px 28px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 40, marginBottom: 40 }}>
        <div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 14 }}>
            <img src={pesoLogo} alt="PESO" style={{ width: 120, height: 120, objectFit: "contain", display: "block", flexShrink: 0 }} />
            <div style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: "1.1rem", lineHeight: 1.3 }}>Public Employment<br />Service Office</div>
          </div>
        </div>
        <div>
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", marginBottom: 14 }}>Government Links</h5>
          <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {GOVERNMENT_LINKS.map(link => (
              <li key={link.label}><a href={link.href} target="_blank" rel="noopener noreferrer" style={{ color: "rgba(255,255,255,0.55)", textDecoration: "none", fontSize: "0.9rem" }} onMouseEnter={e => (e.currentTarget.style.color = "white")} onMouseLeave={e => (e.currentTarget.style.color = "rgba(255,255,255,0.55)")}>{link.label}</a></li>
            ))}
          </ul>
        </div>
        <div>
          <h5 style={{ fontSize: "0.78rem", letterSpacing: 3, textTransform: "uppercase", color: "#f5c842", marginBottom: 14 }}>Contact</h5>
          <p style={{ fontSize: "0.9rem", lineHeight: 1.8 }}>
            Room 208, 2nd Floor, Provincial Capitol, Taft St., Brgy. III, Roxas City, Capiz.<br />Philippines 5800<br /><br />
            📞 (036) 620 3550<br />✉️ pesocapiz@gmail.com<br />🕐 Mon–Fri, 8:00 AM – 5:00 PM
          </p>
        </div>
      </div>
      <div style={{ maxWidth: 1100, margin: "0 auto", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 24, display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <p style={{ fontSize: "0.82rem" }}>© 2026 Public Employment Service Office Capiz. All rights reserved.</p>
        <p style={{ fontSize: "0.82rem" }}>Department of Labor and Employment</p>
      </div>
    </footer>
  );
}

// ── Shared styles ─────────────────────────────────────────────────────────────

const container: React.CSSProperties = { maxWidth: 1100, margin: "0 auto" };
const sectionLabel: React.CSSProperties = { display: "inline-block", fontSize: "0.72rem", fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", color: "#c0151a", marginBottom: 12 };
const sectionTitle: React.CSSProperties = { fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.8rem, 3.5vw, 2.8rem)", color: "#1a1d5e", lineHeight: 1.2, marginBottom: 16 };
const sectionSub: React.CSSProperties = { color: "#5a5a7a", fontSize: "1.05rem", lineHeight: 1.7, maxWidth: 560, fontWeight: 300, margin: 0 };

// ── Root ──────────────────────────────────────────────────────────────────────

export default function PesoLanding() {

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(30px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to   { opacity: 1; transform: scale(1); }
        }
        @keyframes pulseGlow {
          0%, 100% { filter: drop-shadow(0 0 20px rgba(255,255,255,0.3)) drop-shadow(0 4px 20px rgba(0,0,0,0.6)); }
          50%       { filter: drop-shadow(0 0 40px rgba(255,255,255,0.55)) drop-shadow(0 4px 20px rgba(0,0,0,0.6)); }
        }
        @keyframes crawlUp {
          from { transform: translateY(0); }
          to   { transform: translateY(-100%); }
        }
        @media (prefers-reduced-motion: reduce) {
          .crawl-stage { overflow-y: auto !important; -webkit-mask-image: none !important; mask-image: none !important; }
          .crawl-inner { animation: none !important; padding-top: 24px !important; position: relative !important; }
        }
        @keyframes marquee {
          from { transform: translateX(0); }
          to   { transform: translateX(-50%); }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Source Sans 3', sans-serif; background: #fdf8f0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: #f1f1f1; }
        ::-webkit-scrollbar-thumb { background: #c0151a; border-radius: 3px; }
      `}</style>

      <PesoNavbar/>
      <Hero />
      <MarqueeBar />
      <MandateVisionMission />
      <Services />
      <FeaturedVideos />
      <Programs />
      <Footer />
    </>
  );
}