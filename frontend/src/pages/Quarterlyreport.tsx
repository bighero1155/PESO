import { useState, useEffect } from "react";
import PesoNavbar from "../pesolanding/PesoNavbar";
import Footer from "./Footer";

// ── Types ────────────────────────────────────────────────────────────────────

interface GalleryItem {
  image: string;
  alt: string;
  caption: string;
}

interface QuarterFolder {
  id: string;
  label: string; // "1st Quarter"
  short: string; // "Q1"
  months: string; // "January – March"
  items: GalleryItem[];
}

// ── Data ─────────────────────────────────────────────────────────────────────
const YEAR = new Date().getFullYear();

const QUARTER_FOLDERS: QuarterFolder[] = [
  {
    id: "q1",
    label: "1st Quarter",
    short: "Q1",
    months: "January – March",
    items: [
      { image: "assets/LMI/E1.webp", alt: "3rd Quarter Report – page 1", caption: "3rd Quarter Report – Page 1" },
      { image: "assets/LMI/E2.webp", alt: "3rd Quarter Report – page 2", caption: "3rd Quarter Report – Page 2" },
      { image: "assets/LMI/E3.webp", alt: "3rd Quarter Report – page 3", caption: "3rd Quarter Report – Page 3" },
      { image: "assets/LMI/E4.webp", alt: "3rd Quarter Report – page 4", caption: "3rd Quarter Report – Page 4" },
    ],
  },
  {
    id: "q2",
    label: "2nd Quarter",
    short: "Q2",
    months: "April – June",
    items: [
      { image: "assets/LMI/W1.jpg", alt: "3rd Quarter Report – page 1", caption: "3rd Quarter Report – Page 1" },
      { image: "assets/LMI/W2.jpg", alt: "3rd Quarter Report – page 2", caption: "3rd Quarter Report – Page 2" },
      { image: "assets/LMI/W3.jpg", alt: "3rd Quarter Report – page 3", caption: "3rd Quarter Report – Page 3" },
      { image: "assets/LMI/W4.jpg", alt: "3rd Quarter Report – page 4", caption: "3rd Quarter Report – Page 4" },
    ],
  },
  {
    id: "q3",
    label: "3rd Quarter",
    short: "Q3",
    months: "July – September",
    items: [
      { image: "assets/LMI/Q1.jpg", alt: "3rd Quarter Report – page 1", caption: "3rd Quarter Report – Page 1" },
      { image: "assets/LMI/Q2.jpg", alt: "3rd Quarter Report – page 2", caption: "3rd Quarter Report – Page 2" },
      { image: "assets/LMI/Q3.jpg", alt: "3rd Quarter Report – page 3", caption: "3rd Quarter Report – Page 3" },
      { image: "assets/LMI/Q4.webp", alt: "3rd Quarter Report – page 4", caption: "3rd Quarter Report – Page 4" },
    ],
  },
  {
    id: "q4",
    label: "4th Quarter",
    short: "Q4",
    months: "October – December",
    items: [
      // { image: "assets/QuarterlyReport/Q4/report-1.jpg", alt: "4th Quarter Report", caption: "4th Quarter Report" },
    ],
  },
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

// ── Folder card ───────────────────────────────────────────────────────────────

function FolderCard({ folder, onClick }: { folder: QuarterFolder; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  const count = folder.items.length;
  const empty = count === 0;

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      aria-label={`Open ${folder.label} folder`}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        width: "100%",
        padding: "30px 18px 24px",
        border: "1px solid rgba(26,29,94,0.08)",
        borderRadius: 14,
        background: "white",
        cursor: "pointer",
        boxShadow: hovered ? "0 10px 30px rgba(26,29,94,0.16)" : "0 4px 18px rgba(26,29,94,0.07)",
        transform: hovered ? "translateY(-4px)" : "translateY(0)",
        transition: "box-shadow 0.25s ease, transform 0.25s ease",
        fontFamily: "'Source Sans 3', sans-serif",
        opacity: empty ? 0.85 : 1,
      }}
    >
      {/* Folder icon */}
      <svg width="104" height="88" viewBox="0 0 104 88" aria-hidden="true">
        <path
          d="M6 14a8 8 0 0 1 8-8h22l10 10h44a8 8 0 0 1 8 8v52a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V14z"
          fill={empty ? "#9a9cc0" : "#1a1d5e"}
        />
        <path
          d="M6 30a8 8 0 0 1 8-8h76a8 8 0 0 1 8 8v44a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V30z"
          fill={empty ? "#c9cbe0" : hovered ? "#e0262b" : "#c0151a"}
          style={{ transition: "fill 0.25s ease" }}
        />
        <text
          x="52"
          y="64"
          textAnchor="middle"
          fontFamily="'Playfair Display', serif"
          fontWeight="900"
          fontSize="26"
          fill="white"
        >
          {folder.short}
        </text>
      </svg>

      <h3
        style={{
          fontFamily: "'Playfair Display', serif",
          fontSize: "1.25rem",
          color: "#1a1d5e",
          marginTop: 18,
          marginBottom: 4,
        }}
      >
        {folder.label}
      </h3>
      <p style={{ fontSize: "0.85rem", color: "#5a5a7a", marginBottom: 12, fontWeight: 300 }}>
        {folder.months} {YEAR}
      </p>
      <span
        style={{
          fontSize: "0.72rem",
          fontWeight: 700,
          letterSpacing: 1.5,
          textTransform: "uppercase",
          color: empty ? "#7a7a99" : "#c0151a",
        }}
      >
        {empty ? "No reports yet" : `${count} ${count === 1 ? "file" : "files"}`}
      </span>
    </button>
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

// ── Reports section (folders ↔ folder contents) ───────────────────────────────

function QuarterlyGallery({ onOpen }: { onOpen: (item: GalleryItem) => void }) {
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const openFolder = QUARTER_FOLDERS.find((f) => f.id === openFolderId) ?? null;

  return (
    <section style={{ padding: "80px 24px", background: "white", minHeight: 420 }}>
      <div style={container}>
        <span style={sectionLabel}>Labor Market Information</span>

        {!openFolder ? (
          <>
            <h2 style={sectionTitle}>Quarterly Reports</h2>
            <p style={sectionSub}>
              Choose a quarter to view its reports. Reports are updated at the end of every quarter.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 22,
                marginTop: 44,
              }}
            >
              {QUARTER_FOLDERS.map((folder) => (
                <FolderCard key={folder.id} folder={folder} onClick={() => setOpenFolderId(folder.id)} />
              ))}
            </div>
          </>
        ) : (
          <>
            <button
              onClick={() => setOpenFolderId(null)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: "none",
                border: "none",
                color: "#c0151a",
                fontWeight: 700,
                fontSize: "0.9rem",
                cursor: "pointer",
                padding: 0,
                marginBottom: 18,
                fontFamily: "'Source Sans 3', sans-serif",
              }}
            >
              ← All quarters
            </button>

            {/* Jump straight to another quarter folder */}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginBottom: 28 }}>
              {QUARTER_FOLDERS.map((f) => {
                const active = f.id === openFolder.id;
                return (
                  <button
                    key={f.id}
                    onClick={() => setOpenFolderId(f.id)}
                    aria-current={active ? "true" : undefined}
                    style={{
                      padding: "9px 18px",
                      borderRadius: 999,
                      border: active ? "1px solid #c0151a" : "1px solid rgba(26,29,94,0.2)",
                      background: active ? "#c0151a" : "white",
                      color: active ? "white" : "#1a1d5e",
                      fontWeight: 700,
                      fontSize: "0.85rem",
                      cursor: "pointer",
                      fontFamily: "'Source Sans 3', sans-serif",
                      transition: "background 0.2s ease, color 0.2s ease",
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            <h2 style={sectionTitle}>
              {openFolder.label} Report
            </h2>
            <p style={sectionSub}>
              {openFolder.months} {YEAR}. Click a file to view it in full.
            </p>

            {openFolder.items.length === 0 ? (
              <div
                style={{
                  marginTop: 44,
                  padding: "56px 24px",
                  textAlign: "center",
                  border: "2px dashed rgba(26,29,94,0.18)",
                  borderRadius: 14,
                  color: "#5a5a7a",
                  background: "#fafaff",
                }}
              >
                <p style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.3rem", color: "#1a1d5e", marginBottom: 8 }}>
                  No reports yet
                </p>
                <p style={{ fontSize: "0.95rem", fontWeight: 300 }}>
                  The {openFolder.label.toLowerCase()} report will be posted here once it is published.
                </p>
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                  gap: 18,
                  marginTop: 44,
                }}
              >
                {openFolder.items.map((item, i) => (
                  <PhotoCard key={`${openFolder.id}-${i}`} item={item} onClick={() => onOpen(item)} />
                ))}
              </div>
            )}
          </>
        )}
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
      <Footer />  
    </>
  );
}