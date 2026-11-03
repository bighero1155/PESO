import { useState, useEffect } from "react";
import PesoNavbar from "../pesolanding/PesoNavbar";

// ── Types ────────────────────────────────────────────────────────────────────

interface GalleryItem {
  image: string;
  alt: string;
  caption: string;
}

// ── Data ─────────────────────────────────────────────────────────────────────

/**
 * Quarterly report images (same card grid as "Program Documentation" on /ojt).
 * To add or swap a report, drop the file in /assets/QuarterlyReport/ and
 * add/edit an entry here — the grid sizes itself from this array.
 */
const QUARTERLY_REPORTS: GalleryItem[] = [
  { image: "assets/LMI/QuarterlyReport/Q1.jpg", alt: "Quarterly Report - 1st Quarter", caption: "1st Quarter Report" },
  { image: "assets/LMI/QuarterlyReport/Q2.jpg", alt: "Quarterly Report - 2nd Quarter", caption: "2nd Quarter Report" },
  { image: "assets/LMI/QuarterlyReport/Q3.jpg", alt: "Quarterly Report - 3rd Quarter", caption: "3rd Quarter Report" },
  { image: "assets/LMI/QuarterlyReport/Q4.jpg", alt: "Quarterly Report - 4th Quarter", caption: "4th Quarter Report" },
];

// ── Hero ──────────────────────────────────────────────────────────────────────

function QuarterlyHero() {
  return (
    <section
      style={{
        marginTop: 58,
        minHeight: "calc(60vh - 58px)",
        position: "relative",
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "linear-gradient(135deg, #1a1d5e 0%, #0d0f3a 100%)",
      }}
    >
      <div
        style={{
          position: "relative",
          maxWidth: 1000,
          margin: "0 auto",
          padding: "90px 28px",
          textAlign: "center",
          animation: "fadeUp 0.9s ease both",
        }}
      >
        <h1
          style={{
            fontFamily: "'Playfair Display', serif",
            fontSize: "clamp(2.3rem, 6vw, 4.2rem)",
            color: "white",
            lineHeight: 1.12,
            letterSpacing: 1,
            textShadow: "0 2px 20px rgba(0,0,0,0.5)",
            marginBottom: 26,
          }}
        >
          Quarterly Report
        </h1>
        <div style={{ width: 100, height: 4, background: "#c0151a", borderRadius: 2, margin: "0 auto 28px" }} />
        <p
          style={{
            color: "rgba(255,255,255,0.88)",
            fontSize: "clamp(0.95rem, 1.6vw, 1.15rem)",
            lineHeight: 1.85,
            fontWeight: 300,
            maxWidth: 700,
            margin: "0 auto",
          }}
        >
          Labor market information and accomplishment reports of PESO Capiz,
          published every quarter.
        </p>
      </div>
    </section>
  );
}

// ── Photo card ────────────────────────────────────────────────────────────────

function PhotoCard({ item, onClick }: { item: GalleryItem; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "block",
        width: "100%",
        padding: 0,
        border: "1px solid rgba(26,29,94,0.08)",
        borderRadius: 12,
        overflow: "hidden",
        background: "white",
        cursor: "pointer",
        textAlign: "left",
        boxShadow: hovered ? "0 10px 30px rgba(26,29,94,0.16)" : "0 4px 18px rgba(26,29,94,0.07)",
        transform: hovered ? "translateY(-4px)" : "translateY(0)",
        transition: "box-shadow 0.25s ease, transform 0.25s ease",
        fontFamily: "'Source Sans 3', sans-serif",
      }}
    >
      <div style={{ width: "100%", aspectRatio: "4 / 3", overflow: "hidden", background: "#eef0f6" }}>
        <img
          src={item.image}
          alt={item.alt}
          loading="lazy"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            display: "block",
            transform: hovered ? "scale(1.06)" : "scale(1)",
            transition: "transform 0.4s ease",
          }}
        />
      </div>
      <div style={{ padding: "12px 14px 14px" }}>
        <p style={{ fontSize: "0.85rem", fontWeight: 600, color: "#1a1d5e", margin: 0, lineHeight: 1.45 }}>
          {item.caption}
        </p>
      </div>
    </button>
  );
}

// ── Lightbox ──────────────────────────────────────────────────────────────────

function Lightbox({ item, onClose }: { item: GalleryItem | null; onClose: () => void }) {
  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 300,
        background: "rgba(10,12,40,0.88)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        animation: "fadeIn 0.2s ease both",
      }}
    >
      <button
        onClick={onClose}
        aria-label="Close image"
        style={{
          position: "absolute",
          top: 20,
          right: 20,
          width: 42,
          height: 42,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.15)",
          border: "1px solid rgba(255,255,255,0.3)",
          color: "white",
          fontSize: "1.1rem",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        ✕
      </button>

      <div onClick={(e) => e.stopPropagation()} style={{ maxWidth: 1000, width: "100%", textAlign: "center" }}>
        <img
          src={item.image}
          alt={item.alt}
          style={{
            maxWidth: "100%",
            maxHeight: "78vh",
            objectFit: "contain",
            borderRadius: 10,
            display: "block",
            margin: "0 auto",
            boxShadow: "0 12px 50px rgba(0,0,0,0.5)",
          }}
        />
        <p style={{ color: "rgba(255,255,255,0.85)", fontSize: "0.92rem", marginTop: 16 }}>{item.caption}</p>
      </div>
    </div>
  );
}

// ── Reports gallery ───────────────────────────────────────────────────────────

function QuarterlyGallery({ onOpen }: { onOpen: (item: GalleryItem) => void }) {
  return (
    <section style={{ padding: "80px 24px", background: "white" }}>
      <div style={container}>
        <span style={sectionLabel}>Labor Market Information</span>
        <h2 style={sectionTitle}>Quarterly Reports</h2>
        <p style={sectionSub}>
          Click a report to view it in full. Reports are updated at the end of every quarter.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 18,
            marginTop: 44,
          }}
        >
          {QUARTERLY_REPORTS.map((item, i) => (
            <PhotoCard key={`qr-${i}`} item={item} onClick={() => onOpen(item)} />
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Shared styles ─────────────────────────────────────────────────────────────

const container: React.CSSProperties = { maxWidth: 1100, margin: "0 auto" };
const sectionLabel: React.CSSProperties = {
  display: "inline-block",
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: 4,
  textTransform: "uppercase",
  color: "#c0151a",
  marginBottom: 12,
};
const sectionTitle: React.CSSProperties = {
  fontFamily: "'Playfair Display', serif",
  fontSize: "clamp(1.8rem, 3.5vw, 2.8rem)",
  color: "#1a1d5e",
  lineHeight: 1.2,
  marginBottom: 16,
};
const sectionSub: React.CSSProperties = {
  color: "#5a5a7a",
  fontSize: "1.05rem",
  lineHeight: 1.7,
  maxWidth: 560,
  fontWeight: 300,
  margin: 0,
};

// ── Root ──────────────────────────────────────────────────────────────────────

export default function QuarterlyReportPage() {
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(30px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Source Sans 3', sans-serif; background: #fdf8f0; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: #f1f1f1; }
        ::-webkit-scrollbar-thumb { background: #c0151a; border-radius: 3px; }
      `}</style>

      <PesoNavbar />
      <QuarterlyHero />
      <QuarterlyGallery onOpen={setLightboxItem} />

      <Lightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />
    </>
  );
}