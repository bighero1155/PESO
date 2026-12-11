import { useState, useEffect, useRef } from "react";
import pesoLogo from "/assets/peso-logo.png";
import PhClock from "../components/PhClock";

// Below this width the menu moves into the drawer (tablets and small laptops
// otherwise squeeze the seven menu items and the clock into one row).
const DRAWER_BELOW = 1180;
// Below this width the clock uses the shorter "Fri, Dec 11, 2026" date.
const SHORT_CLOCK_BELOW = 1360;

// ── Data ─────────────────────────────────────────────────────────────────────
type MenuChild = { label: string; href: string };
type MenuSection = { label: string; href: string | null; children: MenuChild[] };

const DOLE_PROGRAMS_MENU: MenuSection[] = [
  {
    label: "Job Fair",
    href: null,
    children: [
      { label: "Job Fair Schedules", href: "/Jobfairschedules" },
    ],
  },
  {
    label: "Local Recruitment Activity",
    href: null,
    children: [
      { label: "LRA Schedules", href: "/lraschedules" },
    ],
  },
  {
    label: "Special Recruitment Activity",
    href: null,
    children: [
      { label: "SRA Schedules", href: "/sraschedules" },
    ],
  },
];

// Youth Programs — split out from DOLE Programs Implemented. SPES, GIP, and
// JobStart used to be flat top-level entries in DOLE_PROGRAMS_MENU; they now
// live here under their own nav dropdown instead.
const YOUTH_PROGRAMS_MENU: MenuSection[] = [
  {
    label: "Special Program for Employment of Students",
    href: "/spespage",
    children: [],
  },
  {
    label: "Government Internship Program",
    href: "/gip",
    children: [],
  },
  {
    label: "JobStart",
    href: "/jobstart",
    children: [],
  },
];

// Core Services — flat accordion list matching the sidebar/dropdown in the image.
// Items with `children` show an expand arrow; items without are direct links.
const CORE_SERVICES_MENU: MenuSection[] = [
  {
    label: "Referral and Placement",
    href: null,
    children: [
      { label: "Job Matching and Referral", href: "/jobvacancies" },
    ],
  },
  {
    label: "Labor Market Information",
    href: null,
    children: [
      { label: "Quarterly Report", href: "/quarterlyreport" },
    ],
  },
  {
    label: "Career Development Support Program",
    href: null,
    children: [
      { label: "CDSP Schedule", href: "/schedule" },
      { label: "Employability Enhancement Program", href: "#employability-enhancement-seminar" },
    ],
  },
];

const OTHER_PROGRAMS_MENU: MenuSection[] = [
  {
    label: "Migrants Helpdesk",
    href: "#migrants-helpdesk",
    children: [],
  },
  {
    label: "OJT/Immersion/Apprenticeship Facilitation",
    href: "/ojt",
    children: [],
  },
  {
    label: "Tulong Panghanapbuhay sa Ating Disadvantaged/Displaced Workers",
    href: "/tupad",
    children: [],
  },
];

// ── Mobile Drawer ─────────────────────────────────────────────────────────────

function MobileDrawer({
  open, onClose,
}: {
  open: boolean; onClose: () => void;
}) {
  const [coreOpen, setCoreOpen] = useState(false);
  const [doleOpen, setDoleOpen] = useState(false);
  const [youthOpen, setYouthOpen] = useState(false);
  const [otherOpen, setOtherOpen] = useState(false);
  const [coreSubOpen, setCoreSubOpen] = useState<number | null>(null);
  const [doleSubOpen, setDoleSubOpen] = useState<number | null>(null);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  // Escape closes the drawer (keyboards, and some phones' back gesture sends it).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const toggleCoreSub = (i: number) =>
    setCoreSubOpen(prev => (prev === i ? null : i));

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed", inset: 0, zIndex: 199,
          background: "rgba(0,0,0,0.5)", backdropFilter: "blur(2px)",
          opacity: open ? 1 : 0, pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.3s ease",
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        aria-hidden={!open}
        style={{
          position: "fixed", top: 0, right: 0, bottom: 0, zIndex: 200,
          width: "min(320px, 88vw)", background: "#1a1d5e",
          visibility: open ? "visible" : "hidden",   // hidden links can't be reached with Tab while closed
          overscrollBehavior: "contain",
          paddingBottom: "env(safe-area-inset-bottom)",
          boxShadow: "-6px 0 40px rgba(0,0,0,0.45)",
          transform: open ? "translateX(0)" : "translateX(100%)",
          transition: "transform 0.32s cubic-bezier(0.4,0,0.2,1), visibility 0.32s",
          display: "flex", flexDirection: "column", overflowY: "auto",
        }}
      >
        {/* Drawer header */}
        <div style={{ background: "#c0151a", padding: "0 16px", height: 58, display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, borderBottom: "1px solid rgba(255,255,255,0.15)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img src={pesoLogo} alt="PESO" style={{ width: 34, height: 34, objectFit: "contain" }} />
            <div>
              <div style={{ color: "white", fontWeight: 800, fontSize: "0.9rem", letterSpacing: 1 }}>PESO</div>
              <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.52rem", letterSpacing: 0.8, textTransform: "uppercase" }}>Capiz</div>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close menu" style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: "50%", width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "white", fontSize: "1rem" }}>✕</button>
        </div>

        {/* Full date and time, so phone users see it too */}
        <div style={{ padding: "12px 24px", background: "rgba(0,0,0,0.18)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
          {open && <PhClock variant="short" color="rgba(255,255,255,0.92)" />}
        </div>

        <nav style={{ flex: 1, padding: "12px 0" }}>
          {/* HOME */}
          <a href="/" onClick={onClose} style={{ display: "flex", alignItems: "center", padding: "15px 24px", color: "rgba(255,255,255,0.85)", textDecoration: "none", fontSize: "0.95rem", fontWeight: 400, borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, transition: "all 0.15s" }}>HOME</a>

          {/* CORE SERVICES */}
          <div>
            <button
              onClick={() => { setCoreOpen(p => !p); if (coreOpen) { setCoreSubOpen(null); } }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "15px 24px", color: "rgba(255,255,255,0.85)", fontSize: "0.95rem", fontWeight: 400, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
            >
              <span>Core Services</span>
              <span style={{ fontSize: "0.7rem", transition: "transform 0.2s", transform: coreOpen ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
            </button>
            {coreOpen && (
              <div style={{ background: "rgba(0,0,0,0.15)" }}>
                {CORE_SERVICES_MENU.map((section, i) => (
                  <div key={section.label}>
                    {section.children.length > 0 ? (
                      <button
                        onClick={() => toggleCoreSub(i)}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", fontSize: "0.9rem", fontWeight: 500, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.04)", border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
                      >
                        <span>{section.label}</span>
                        <span style={{ fontSize: "0.65rem", transition: "transform 0.2s", transform: coreSubOpen === i ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
                      </button>
                    ) : (
                      <a
                        href={section.href ?? "#"}
                        onClick={onClose}
                        style={{ display: "flex", alignItems: "center", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", textDecoration: "none", fontSize: "0.9rem", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                      >
                        {section.label}
                      </a>
                    )}
                    {section.children.length > 0 && coreSubOpen === i && (
                      <div style={{ background: "rgba(0,0,0,0.15)" }}>
                        {section.children.map(child => (
                          <a
                            key={child.label}
                            href={child.href}
                            onClick={onClose}
                            style={{ display: "flex", alignItems: "center", padding: "11px 24px 11px 52px", color: "rgba(255,255,255,0.6)", textDecoration: "none", fontSize: "0.85rem", borderBottom: "1px solid rgba(255,255,255,0.03)", transition: "color 0.15s" }}
                          >
                            {child.label}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <button
              onClick={() => { setDoleOpen(p => !p); if (doleOpen) { setDoleSubOpen(null); } }}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "15px 24px", color: "rgba(255,255,255,0.85)", fontSize: "0.95rem", fontWeight: 400, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
            >
              <span>Recruitment Programs</span>
              <span style={{ fontSize: "0.7rem", transition: "transform 0.2s", transform: doleOpen ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
            </button>
            {doleOpen && (
              <div style={{ background: "rgba(0,0,0,0.15)" }}>
                {DOLE_PROGRAMS_MENU.map((section, i) => (
                  <div key={section.label}>
                    {section.children.length > 0 ? (
                      <button
                        onClick={() => setDoleSubOpen(prev => (prev === i ? null : i))}
                        style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", fontSize: "0.9rem", fontWeight: 500, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.04)", border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
                      >
                        <span>{section.label}</span>
                        <span style={{ fontSize: "0.65rem", transition: "transform 0.2s", transform: doleSubOpen === i ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
                      </button>
                    ) : (
                      <a
                        href={section.href ?? "#"}
                        onClick={onClose}
                        style={{ display: "flex", alignItems: "center", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", textDecoration: "none", fontSize: "0.9rem", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                      >
                        {section.label}
                      </a>
                    )}
                    {section.children.length > 0 && doleSubOpen === i && (
                      <div style={{ background: "rgba(0,0,0,0.15)" }}>
                        {section.children.map(child => (
                          <a
                            key={child.label}
                            href={child.href}
                            onClick={onClose}
                            style={{ display: "flex", alignItems: "center", padding: "11px 24px 11px 52px", color: "rgba(255,255,255,0.6)", textDecoration: "none", fontSize: "0.85rem", borderBottom: "1px solid rgba(255,255,255,0.03)", transition: "color 0.15s" }}
                          >
                            {child.label}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* YOUTH PROGRAMS — new section, holds SPES / GIP / JobStart, which
              used to be flat top-level items inside "Recruitment Programs"
              (DOLE_PROGRAMS_MENU). All three are childless direct links, so
              this renders the same flat-list way as "Other Programs" below. */}
          <div>
            <button
              onClick={() => setYouthOpen(p => !p)}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "15px 24px", color: "rgba(255,255,255,0.85)", fontSize: "0.95rem", fontWeight: 400, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
            >
              <span>Youth Programs</span>
              <span style={{ fontSize: "0.7rem", transition: "transform 0.2s", transform: youthOpen ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
            </button>
            {youthOpen && (
              <div style={{ background: "rgba(0,0,0,0.15)" }}>
                {YOUTH_PROGRAMS_MENU.map(section => (
                  <a
                    key={section.label}
                    href={section.href ?? "#"}
                    onClick={onClose}
                    style={{ display: "flex", alignItems: "center", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", textDecoration: "none", fontSize: "0.9rem", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                  >
                    {section.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* OTHER PROGRAMS — FIX: this whole section was missing before, so
              "Other Programs" (and its 3 links) never appeared on mobile even
              though the desktop OtherProgramsDropdown had it. All items here
              have no children, so it's rendered as a flat list of links,
              same as how childless entries are rendered inside the Core
              Services / DOLE Programs accordions above. */}
          <div>
            <button
              onClick={() => setOtherOpen(p => !p)}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "15px 24px", color: "rgba(255,255,255,0.85)", fontSize: "0.95rem", fontWeight: 400, background: "transparent", borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
            >
              <span>Other Programs</span>
              <span style={{ fontSize: "0.7rem", transition: "transform 0.2s", transform: otherOpen ? "rotate(180deg)" : "rotate(0deg)", display: "inline-block" }}>▼</span>
            </button>
            {otherOpen && (
              <div style={{ background: "rgba(0,0,0,0.15)" }}>
                {OTHER_PROGRAMS_MENU.map(section => (
                  <a
                    key={section.label}
                    href={section.href ?? "#"}
                    onClick={onClose}
                    style={{ display: "flex", alignItems: "center", padding: "12px 24px 12px 36px", color: "rgba(255,255,255,0.75)", textDecoration: "none", fontSize: "0.9rem", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                  >
                    {section.label}
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* CONTACT US */}
          <a href="/contact" onClick={onClose} style={{ display: "flex", alignItems: "center", padding: "15px 24px", color: "rgba(255,255,255,0.85)", textDecoration: "none", fontSize: "0.95rem", fontWeight: 400, borderBottom: "1px solid rgba(255,255,255,0.05)", letterSpacing: 0.2, transition: "all 0.15s" }}>Contact Us</a>
        </nav>

        {/* Employer login, same page as "Login" on the desktop menu (the old link pointed to a page that does not exist) */}
        <div style={{ padding: "16px 20px 20px", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
          <a href="/employer" onClick={onClose} style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 46, borderRadius: 10, background: "white", color: "#c0151a", textDecoration: "none", fontWeight: 800, fontSize: "0.92rem", letterSpacing: 0.3 }}>
            Employer Login
          </a>
        </div>
      </div>
    </>
  );
}

// ── Core Services Flat Accordion Dropdown (Desktop) ───────────────────────────
// Matches the image: a single white panel, each section is a row.
// Sections with children show a ► arrow and expand inline.
// Sections without children are plain links.

function CoreServicesDropdown({ active, onActivate }: { active: boolean; onActivate: () => void }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLLIElement>(null);

  const calcCoords = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top: r.bottom + 4, left: r.left });
    }
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setExpandedSection(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const update = () => calcCoords();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  const toggleSection = (i: number) =>
    setExpandedSection(prev => (prev === i ? null : i));

  return (
    <li ref={ref} style={{ display: "flex", alignItems: "stretch", position: "relative" }}>
      <button
        ref={btnRef}
        onClick={() => { calcCoords(); setOpen(p => !p); if (open) setExpandedSection(null); onActivate(); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex", alignItems: "center", gap: 5,
          padding: "0 13px",
          color: hovered || open ? "white" : "rgba(255,255,255,0.88)",
          background: hovered || open ? "rgba(255,255,255,0.12)" : "transparent",
          border: "none", cursor: "pointer",
          fontSize: "0.8rem", fontWeight: active ? 700 : 500,
          whiteSpace: "nowrap", position: "relative",
          transition: "all 0.2s", letterSpacing: 0.2,
          fontFamily: "'Source Sans 3', sans-serif", height: "100%",
        }}
      >
        Core Services
        <span style={{ fontSize: "0.55rem", display: "inline-block", transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s", marginTop: open ? -1 : 1 }}>▼</span>
      </button>

      {/* Flat dropdown panel */}
      <div
        style={{
          position: "fixed",
          top: coords.top,
          left: coords.left,
          width: 280,
          background: "white",
          borderRadius: 10,
          boxShadow: "0 8px 32px rgba(26,29,94,0.18), 0 2px 8px rgba(0,0,0,0.10)",
          overflow: "hidden",
          zIndex: 9999,
          opacity: open ? 1 : 0,
          transform: open ? "translateY(0)" : "translateY(-6px)",
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.18s ease, transform 0.18s ease",
        } as React.CSSProperties}
      >
        {CORE_SERVICES_MENU.map((section, i) => {
          const hasChildren = section.children.length > 0;
          const isExpanded = expandedSection === i;

          return (
            <div key={section.label}>
              {/* Section row */}
              {hasChildren ? (
                <button
                  onClick={() => toggleSection(i)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    width: "100%", padding: "13px 18px",
                    background: isExpanded ? "#fef4f4" : "white",
                    border: "none",
                    borderBottom: isExpanded ? "none" : "1px solid rgba(26,29,94,0.07)",
                    cursor: "pointer",
                    fontFamily: "'Source Sans 3', sans-serif",
                    transition: "background 0.15s",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {/* Expand icon matching the image's square arrow */}
                    <span style={{
                      width: 20, height: 20, borderRadius: 4,
                      background: isExpanded ? "#c0151a" : "rgba(192,21,26,0.1)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "0.55rem", color: isExpanded ? "white" : "#c0151a",
                      flexShrink: 0, transition: "all 0.15s",
                    }}>
                      {isExpanded ? "▼" : "▶"}
                    </span>
                    <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600, textAlign: "left" }}>{section.label}</span>
                  </span>
                </button>
              ) : (
                <a
                  href={section.href ?? "#"}
                  onClick={() => { setOpen(false); setExpandedSection(null); }}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "13px 18px",
                    textDecoration: "none",
                    borderBottom: "1px solid rgba(26,29,94,0.07)",
                    background: "white",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#fef4f4")}
                  onMouseLeave={e => (e.currentTarget.style.background = "white")}
                >
                  {/* Spacer to align with bulleted rows */}
                  <span style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600 }}>{section.label}</span>
                </a>
              )}

              {/* Expanded children */}
              {hasChildren && isExpanded && (
                <div style={{ background: "#fef4f4", borderBottom: "1px solid rgba(26,29,94,0.07)" }}>
                  {section.children.map((child, ci) => (
                    <a
                      key={child.label}
                      href={child.href}
                      onClick={() => { setOpen(false); setExpandedSection(null); }}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "11px 18px 11px 48px",
                        textDecoration: "none",
                        borderBottom: ci < section.children.length - 1 ? "1px solid rgba(192,21,26,0.08)" : "none",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = "rgba(192,21,26,0.06)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#c0151a", flexShrink: 0 }} />
                      <span style={{ color: "#5a5a7a", fontSize: "0.84rem", fontWeight: 500 }}>{child.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}

// ── Nav sub-components ────────────────────────────────────────────────────────

function NavItem({ href, label, active, onClick }: { href: string; label: string; active: boolean; onClick: () => void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <li style={{ display: "flex", alignItems: "stretch" }}>
      <a href={href} onClick={onClick} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} style={{ display: "flex", alignItems: "center", padding: "0 13px", color: hovered ? "white" : "rgba(255,255,255,0.88)", textDecoration: "none", fontSize: "0.8rem", fontWeight: active ? 700 : 500, whiteSpace: "nowrap", position: "relative", background: hovered ? "rgba(255,255,255,0.12)" : "transparent", transition: "all 0.2s", letterSpacing: 0.2 }}>
        {label}
      </a>
    </li>
  );
}

// ── DOLE Programs Flat Accordion Dropdown (Desktop) ───────────────────────────
// Same pattern as CoreServicesDropdown — single column, expandable rows.

function DoleDropdown({ active, onActivate }: { active: boolean; onActivate: () => void }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLLIElement>(null);

  const calcCoords = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top: r.bottom + 4, left: r.left });
    }
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setExpandedSection(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const update = () => calcCoords();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  const toggleSection = (i: number) =>
    setExpandedSection(prev => (prev === i ? null : i));

  return (
    <li ref={ref} style={{ display: "flex", alignItems: "stretch", position: "relative" }}>
      <button
        ref={btnRef}
        onClick={() => { calcCoords(); setOpen(p => !p); if (open) setExpandedSection(null); onActivate(); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex", alignItems: "center", gap: 5,
          padding: "0 13px",
          color: hovered || open ? "white" : "rgba(255,255,255,0.88)",
          background: hovered || open ? "rgba(255,255,255,0.12)" : "transparent",
          border: "none", cursor: "pointer",
          fontSize: "0.8rem", fontWeight: active ? 700 : 500,
          whiteSpace: "nowrap", position: "relative",
          transition: "all 0.2s", letterSpacing: 0.2,
          fontFamily: "'Source Sans 3', sans-serif", height: "100%",
        }}
      >
        Recruitment Programs
        <span style={{ fontSize: "0.55rem", display: "inline-block", transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s", marginTop: open ? -1 : 1 }}>▼</span>
      </button>

      {/* Flat accordion panel */}
      <div
        style={{
          position: "fixed",
          top: coords.top,
          left: coords.left,
          width: 300,
          background: "white",
          borderRadius: 10,
          boxShadow: "0 8px 32px rgba(26,29,94,0.18), 0 2px 8px rgba(0,0,0,0.10)",
          overflow: "hidden",
          zIndex: 9999,
          opacity: open ? 1 : 0,
          transform: open ? "translateY(0)" : "translateY(-6px)",
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.18s ease, transform 0.18s ease",
        } as React.CSSProperties}
      >
        {DOLE_PROGRAMS_MENU.map((section, i) => {
          const hasChildren = section.children.length > 0;
          const isExpanded = expandedSection === i;

          return (
            <div key={section.label}>
              {/* Section row */}
              {hasChildren ? (
                <button
                  onClick={() => toggleSection(i)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    width: "100%", padding: "13px 18px",
                    background: isExpanded ? "#fef4f4" : "white",
                    border: "none",
                    borderBottom: isExpanded ? "none" : "1px solid rgba(26,29,94,0.07)",
                    cursor: "pointer",
                    fontFamily: "'Source Sans 3', sans-serif",
                    transition: "background 0.15s",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{
                      width: 20, height: 20, borderRadius: 4,
                      background: isExpanded ? "#c0151a" : "rgba(192,21,26,0.1)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "0.55rem", color: isExpanded ? "white" : "#c0151a",
                      flexShrink: 0, transition: "all 0.15s",
                    }}>
                      {isExpanded ? "▼" : "▶"}
                    </span>
                    <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600, textAlign: "left" }}>{section.label}</span>
                  </span>
                </button>
              ) : (
                <a
                  href={section.href ?? "#"}
                  onClick={() => { setOpen(false); setExpandedSection(null); }}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "13px 18px",
                    textDecoration: "none",
                    borderBottom: "1px solid rgba(26,29,94,0.07)",
                    background: "white",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#fef4f4")}
                  onMouseLeave={e => (e.currentTarget.style.background = "white")}
                >
                  <span style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600 }}>{section.label}</span>
                </a>
              )}

              {/* Expanded children */}
              {hasChildren && isExpanded && (
                <div style={{ background: "#fef4f4", borderBottom: "1px solid rgba(26,29,94,0.07)" }}>
                  {section.children.map((child, ci) => (
                    <a
                      key={child.label}
                      href={child.href}
                      onClick={() => { setOpen(false); setExpandedSection(null); }}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "11px 18px 11px 48px",
                        textDecoration: "none",
                        borderBottom: ci < section.children.length - 1 ? "1px solid rgba(192,21,26,0.08)" : "none",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = "rgba(192,21,26,0.06)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#c0151a", flexShrink: 0 }} />
                      <span style={{ color: "#5a5a7a", fontSize: "0.84rem", fontWeight: 500 }}>{child.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}

// ── Youth Programs Flat Accordion Dropdown (Desktop) ──────────────────────────
// Same pattern as CoreServicesDropdown / DoleDropdown. Houses SPES, GIP, and
// JobStart, which used to be flat top-level entries inside DoleDropdown.
// Built with the same expand-on-children support as the others in case any
// of these three ever grow their own sub-links later, even though today
// they're all plain direct links (so this just renders as a flat list).

function YouthProgramsDropdown({ active, onActivate }: { active: boolean; onActivate: () => void }) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [expandedSection, setExpandedSection] = useState<number | null>(null);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLLIElement>(null);

  const calcCoords = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({ top: r.bottom + 4, left: r.left });
    }
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setExpandedSection(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (!open) return;
    const update = () => calcCoords();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [open]);

  const toggleSection = (i: number) =>
    setExpandedSection(prev => (prev === i ? null : i));

  return (
    <li ref={ref} style={{ display: "flex", alignItems: "stretch", position: "relative" }}>
      <button
        ref={btnRef}
        onClick={() => { calcCoords(); setOpen(p => !p); if (open) setExpandedSection(null); onActivate(); }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex", alignItems: "center", gap: 5,
          padding: "0 13px",
          color: hovered || open ? "white" : "rgba(255,255,255,0.88)",
          background: hovered || open ? "rgba(255,255,255,0.12)" : "transparent",
          border: "none", cursor: "pointer",
          fontSize: "0.8rem", fontWeight: active ? 700 : 500,
          whiteSpace: "nowrap", position: "relative",
          transition: "all 0.2s", letterSpacing: 0.2,
          fontFamily: "'Source Sans 3', sans-serif", height: "100%",
        }}
      >
        Youth Employment Programs
        <span style={{ fontSize: "0.55rem", display: "inline-block", transform: open ? "rotate(180deg)" : "rotate(0deg)", transition: "transform 0.2s", marginTop: open ? -1 : 1 }}>▼</span>
      </button>

      {/* Flat dropdown panel */}
      <div
        style={{
          position: "fixed",
          top: coords.top,
          left: coords.left,
          width: 260,
          background: "white",
          borderRadius: 10,
          boxShadow: "0 8px 32px rgba(26,29,94,0.18), 0 2px 8px rgba(0,0,0,0.10)",
          overflow: "hidden",
          zIndex: 9999,
          opacity: open ? 1 : 0,
          transform: open ? "translateY(0)" : "translateY(-6px)",
          pointerEvents: open ? "auto" : "none",
          transition: "opacity 0.18s ease, transform 0.18s ease",
        } as React.CSSProperties}
      >
        {YOUTH_PROGRAMS_MENU.map((section, i) => {
          const hasChildren = section.children.length > 0;
          const isExpanded = expandedSection === i;

          return (
            <div key={section.label}>
              {/* Section row */}
              {hasChildren ? (
                <button
                  onClick={() => toggleSection(i)}
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "space-between",
                    width: "100%", padding: "13px 18px",
                    background: isExpanded ? "#fef4f4" : "white",
                    border: "none",
                    borderBottom: isExpanded ? "none" : "1px solid rgba(26,29,94,0.07)",
                    cursor: "pointer",
                    fontFamily: "'Source Sans 3', sans-serif",
                    transition: "background 0.15s",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{
                      width: 20, height: 20, borderRadius: 4,
                      background: isExpanded ? "#c0151a" : "rgba(192,21,26,0.1)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: "0.55rem", color: isExpanded ? "white" : "#c0151a",
                      flexShrink: 0, transition: "all 0.15s",
                    }}>
                      {isExpanded ? "▼" : "▶"}
                    </span>
                    <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600, textAlign: "left" }}>{section.label}</span>
                  </span>
                </button>
              ) : (
                <a
                  href={section.href ?? "#"}
                  onClick={() => { setOpen(false); setExpandedSection(null); }}
                  style={{
                    display: "flex", alignItems: "center", gap: 10,
                    padding: "13px 18px",
                    textDecoration: "none",
                    borderBottom: "1px solid rgba(26,29,94,0.07)",
                    background: "white",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = "#fef4f4")}
                  onMouseLeave={e => (e.currentTarget.style.background = "white")}
                >
                  <span style={{ width: 20, height: 20, flexShrink: 0 }} />
                  <span style={{ color: "#1a1d5e", fontSize: "0.87rem", fontWeight: 600 }}>{section.label}</span>
                </a>
              )}

              {/* Expanded children */}
              {hasChildren && isExpanded && (
                <div style={{ background: "#fef4f4", borderBottom: "1px solid rgba(26,29,94,0.07)" }}>
                  {section.children.map((child, ci) => (
                    <a
                      key={child.label}
                      href={child.href}
                      onClick={() => { setOpen(false); setExpandedSection(null); }}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "11px 18px 11px 48px",
                        textDecoration: "none",
                        borderBottom: ci < section.children.length - 1 ? "1px solid rgba(192,21,26,0.08)" : "none",
                        transition: "background 0.15s",
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = "rgba(192,21,26,0.06)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                    >
                      <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#c0151a", flexShrink: 0 }} />
                      <span style={{ color: "#5a5a7a", fontSize: "0.84rem", fontWeight: 500 }}>{child.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </li>
  );
}

function OtherProgramsDropdown({
  active,
  onActivate,
}: {
  active: boolean;
  onActivate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });

  const btnRef = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLLIElement>(null);

  const calcCoords = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setCoords({
        top: r.bottom + 4,
        left: r.left,
      });
    }
  };

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handler);

    return () => {
      document.removeEventListener("mousedown", handler);
    };
  }, []);

  return (
    <li
      ref={ref}
      style={{
        display: "flex",
        alignItems: "stretch",
        position: "relative",
      }}
    >
      <button
        ref={btnRef}
        onClick={() => {
          calcCoords();
          setOpen((p) => !p);
          onActivate();
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "0 13px",
          color:
            hovered || open
              ? "white"
              : "rgba(255,255,255,0.88)",
          background:
            hovered || open
              ? "rgba(255,255,255,0.12)"
              : "transparent",
          border: "none",
          cursor: "pointer",
          fontSize: "0.8rem",
          fontWeight: active ? 700 : 500,
          whiteSpace: "nowrap",
          position: "relative",
          transition: "all 0.2s",
          fontFamily: "'Source Sans 3', sans-serif",
        }}
      >
        Other Programs

        <span
          style={{
            fontSize: "0.55rem",
            transform: open
              ? "rotate(180deg)"
              : "rotate(0deg)",
            transition: "0.2s",
          }}
        >
          ▼
        </span>
      </button>

      <div
        style={{
          position: "fixed",
          top: coords.top,
          left: coords.left,
          width: 300,
          background: "white",
          borderRadius: 10,
          boxShadow:
            "0 8px 32px rgba(26,29,94,0.18)",
          overflow: "hidden",
          zIndex: 9999,
          opacity: open ? 1 : 0,
          pointerEvents: open ? "auto" : "none",
          transform: open
            ? "translateY(0)"
            : "translateY(-6px)",
          transition:
            "opacity 0.18s ease, transform 0.18s ease",
        }}
      >
        {OTHER_PROGRAMS_MENU.map((section) => (
          <a
            key={section.label}
            href={section.href ?? "#"}
            onClick={() => setOpen(false)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "13px 18px",
              textDecoration: "none",
              borderBottom: "1px solid rgba(26,29,94,0.07)",
              background: "white",
              transition: "background 0.15s",
            }}
            onMouseEnter={(e) =>
              (e.currentTarget.style.background = "#fef4f4")
            }
            onMouseLeave={(e) =>
              (e.currentTarget.style.background = "white")
            }
          >
            <span style={{ width: 20, height: 20, flexShrink: 0 }} />

            <span
              style={{
                color: "#1a1d5e",
                fontSize: "0.87rem",
                fontWeight: 600,
              }}
            >
              {section.label}
            </span>
          </a>
        ))}
      </div>
    </li>
  );
}

// ── Navbar ────────────────────────────────────────────────────────────────────

export default function PesoNavbar() {
  const [activeLink, setActiveLink] = useState("HOME");
  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Read the width right away, so phones never flash the desktop menu first.
  const [isMobile, setIsMobile] = useState(() => typeof window !== "undefined" && window.innerWidth < DRAWER_BELOW);
  const [shortClock, setShortClock] = useState(() => typeof window !== "undefined" && window.innerWidth < SHORT_CLOCK_BELOW);
  const [tiny, setTiny] = useState(() => typeof window !== "undefined" && window.innerWidth < 340);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const mqMobile = window.matchMedia(`(max-width: ${DRAWER_BELOW - 0.02}px)`);
    const mqShort  = window.matchMedia(`(max-width: ${SHORT_CLOCK_BELOW - 0.02}px)`);
    const mqTiny   = window.matchMedia("(max-width: 339.98px)");
    const update = () => { setIsMobile(mqMobile.matches); setShortClock(mqShort.matches); setTiny(mqTiny.matches); };
    update();
    for (const mq of [mqMobile, mqShort, mqTiny]) mq.addEventListener("change", update);
    return () => { for (const mq of [mqMobile, mqShort, mqTiny]) mq.removeEventListener("change", update); };
  }, []);

  // The drawer only exists on small screens: close it if the window grows.
  useEffect(() => { if (!isMobile) setDrawerOpen(false); }, [isMobile]);

  return (
    <>
      <nav style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 100, fontFamily: "'Source Sans 3', sans-serif", transition: "all 0.3s ease" }}>
        <div style={{ background: scrolled ? "rgba(192,21,26,0.97)" : "#c0151a", backdropFilter: scrolled ? "blur(10px)" : "none", boxShadow: scrolled ? "0 4px 20px rgba(0,0,0,0.3)" : "0 2px 8px rgba(0,0,0,0.2)", transition: "all 0.3s ease" }}>
          <div style={{ maxWidth: 1440, margin: "0 auto", display: "flex", alignItems: "stretch", height: 58, padding: isMobile ? "0 12px" : "0 16px", gap: isMobile ? 6 : 8 }}>
            {/* Logo */}
            <a href="/" aria-label="PESO Capiz home" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", padding: isMobile ? "0 8px 0 0" : "0 20px 0 4px", borderRight: isMobile ? "none" : "1px solid rgba(255,255,255,0.2)", flexShrink: 0 }}>
              <img src={pesoLogo} alt="PESO" style={{ width: 40, height: 40, objectFit: "contain", display: "block", filter: "drop-shadow(0 1px 4px rgba(0,0,0,0.35))" }} />
              <div>
                <div style={{ color: "white", fontWeight: 800, fontSize: "0.95rem", letterSpacing: 1, lineHeight: 1.1 }}>PESO</div>
                <div style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.56rem", letterSpacing: 0.8, textTransform: "uppercase", lineHeight: 1, textAlign: "center" }}>Capiz</div>
              </div>
            </a>

            {/* Desktop nav */}
            {!isMobile && (
              <ul style={{ display: "flex", alignItems: "stretch", listStyle: "none", margin: 0, padding: 0, flex: 1, overflowX: "auto" }}>
                <NavItem href="/" label="HOME" active={activeLink === "HOME"} onClick={() => setActiveLink("HOME")} />

                {/* CORE SERVICES — flat accordion dropdown */}
                <CoreServicesDropdown active={activeLink === "Core Services"} onActivate={() => setActiveLink("Core Services")} />

                <DoleDropdown active={activeLink === "DOLE Programs Implemented"} onActivate={() => setActiveLink("DOLE Implemented Programs")} />

                {/* YOUTH PROGRAMS — new dropdown holding SPES, GIP, JobStart */}
                <YouthProgramsDropdown active={activeLink === "Youth Programs"} onActivate={() => setActiveLink("Youth Programs")} />

                <OtherProgramsDropdown
                  active={activeLink === "Other Programs"}
                  onActivate={() =>
                    setActiveLink("Other Programs")
                  }
                />

                <NavItem href="/contact" label="Contact Us" active={activeLink === "Contact Us"} onClick={() => setActiveLink("Contact Us")} />

                <NavItem href="/employer" label="Login" active={activeLink === "Employer Portal"} onClick={() => setActiveLink("Employer Portal")} />
              </ul>
            )}

            {/* Philippine Standard Time (right side) */}
            {!isMobile && (
              <div style={{ display: "flex", alignItems: "center", flexShrink: 0, paddingLeft: 14, borderLeft: "1px solid rgba(255,255,255,0.2)" }}>
                <PhClock variant={shortClock ? "short" : "full"} />
              </div>
            )}

            {isMobile && <div style={{ flex: 1 }} />}

            {isMobile && !tiny && (
              <div style={{ display: "flex", alignItems: "center", flexShrink: 0, paddingRight: 4 }}>
                <PhClock variant="compact" />
              </div>
            )}

            {/* Mobile hamburger */}
            {isMobile && (
              <button onClick={() => setDrawerOpen(true)} aria-label="Open menu" aria-expanded={drawerOpen} style={{ display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(255,255,255,0.12)", border: "1.5px solid rgba(255,255,255,0.3)", borderRadius: 8, width: 42, height: 42, alignSelf: "center", cursor: "pointer", flexShrink: 0, padding: 0 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                  {[0, 1, 2].map(i => (<span key={i} style={{ display: "block", width: 20, height: 2, background: "white", borderRadius: 2 }} />))}
                </div>
              </button>
            )}
          </div>
        </div>
      </nav>
      <MobileDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}