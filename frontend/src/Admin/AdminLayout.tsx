import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api, auth } from "./adminApi";
import type { AdminUser } from "./adminApi";
import { AdminStyles, Button, COLORS } from "./adminUi";
import pesoLogo from "/assets/peso-logo.png";

export default function AdminLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);   // the sidebar on small screens

  const check = useCallback(async () => {
    setError(null);
    if (!auth.token()) {
      navigate("/admin/login", { replace: true });
      return;
    }
    try {
      const me = await api.me();
      if (me.role !== "admin") {
        auth.clear();
        navigate("/admin/login", { replace: true });
        return;
      }
      setUser(me);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [navigate]);

  useEffect(() => {
    void check();
  }, [check]);

  const logout = async () => {
    try { await api.logout(); } catch { /* the token may already be invalid */ }
    auth.clear();
    navigate("/admin/login", { replace: true });
  };


  if (error) {
    return (
      <div className="adm" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
        <AdminStyles />
        <div style={{ background: "white", borderRadius: 14, padding: 28, maxWidth: 420, boxShadow: "0 8px 32px rgba(26,29,94,0.1)" }}>
          <p style={{ color: COLORS.red, fontWeight: 700, marginTop: 0 }}>{error}</p>
          <div style={{ display: "flex", gap: 10 }}>
            <Button kind="navy" onClick={() => void check()}>Try again</Button>
            <Button kind="ghost" onClick={() => { auth.clear(); navigate("/admin/login", { replace: true }); }}>
              Back to login
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="adm" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <AdminStyles />
        <div style={{ width: 34, height: 34, border: "3px solid rgba(26,29,94,0.12)", borderTopColor: COLORS.navy, borderRadius: "50%", animation: "admSpin .7s linear infinite" }} />
      </div>
    );
  }

  return (
    <div className="adm" style={{ minHeight: "100vh", background: "#fdf8f0" }}>
      <AdminStyles />
      <style>{SIDEBAR_CSS}</style>

      {/* Phones / small screens: top bar with a menu button */}
      <header className="adm-topbar">
        <button type="button" className="adm-menu-btn" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
          <span /><span /><span />
        </button>
        <span style={{ color: "white", fontWeight: 800, fontSize: "0.95rem" }}>P.E.S.O. Capiz <span style={{ opacity: 0.55, fontWeight: 400, fontSize: "0.78rem" }}>Admin</span></span>
      </header>

      {menuOpen && <div className="adm-scrim" onClick={() => setMenuOpen(false)} />}

      <aside className={`adm-sidebar${menuOpen ? " open" : ""}`} aria-label="Admin menu">
        <div className="adm-brand">
          <img src={pesoLogo} alt="" />
          <div>
            <div style={{ color: "white", fontWeight: 800, fontSize: "1rem", letterSpacing: 0.3 }}>P.E.S.O. Capiz</div>
            <div style={{ color: COLORS.gold, fontSize: "0.7rem", fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Admin</div>
          </div>
          <button type="button" className="adm-close-btn" aria-label="Close menu" onClick={() => setMenuOpen(false)}>×</button>
        </div>

        <nav className="adm-nav">
          {NAV.map(group => (
            <div key={group.title}>
              <div className="adm-nav-title">{group.title}</div>
              {group.links.map(l => (
                <NavLink key={l.to} to={l.to} className={({ isActive }) => `adm-link${isActive ? " active" : ""}`} onClick={() => setMenuOpen(false)}>
                  <span className="adm-link-icon" aria-hidden>{l.icon}</span>
                  {l.label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="adm-account">
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div className="adm-avatar" aria-hidden>{(user.username || "A").charAt(0).toUpperCase()}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "white", fontWeight: 700, fontSize: "0.85rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user.username}</div>
              <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.72rem" }}>Administrator</div>
            </div>
          </div>
          <Button kind="ghost" small onClick={() => void logout()} style={{ width: "100%", marginTop: 12 }}>Log out</Button>
        </div>
      </aside>

      <div className="adm-content">
        <main className="adm-main" style={{ maxWidth: 1280, margin: "0 auto", padding: "26px 24px 80px" }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}

const NAV: { title: string; links: { to: string; label: string; icon: string }[] }[] = [
  {
    title: "Job Matching",
    links: [
      { to: "/admin/applicants", label: "Applicants", icon: "👥" },
      { to: "/admin/jobs", label: "Jobs", icon: "💼" },
      { to: "/admin/employers", label: "Employers", icon: "🏢" },
    ],
  },
  {
    title: "Events",
    links: [
      { to: "/admin/jobfairs", label: "Job Fairs", icon: "🎪" },
      { to: "/admin/lra", label: "LRA", icon: "📍" },
      { to: "/admin/sra", label: "SRA", icon: "⭐" },
      { to: "/admin/cdsp", label: "CDSP", icon: "🎓" },
    ],
  },
];

const SIDEBAR_W = 250;

const SIDEBAR_CSS = `
  .adm-sidebar {
    position: fixed; top: 0; left: 0; bottom: 0; width: ${SIDEBAR_W}px; z-index: 120;
    background: linear-gradient(180deg, ${COLORS.navy} 0%, #12154a 100%);
    display: flex; flex-direction: column;
    box-shadow: 2px 0 18px rgba(26,29,94,0.18);
  }
  .adm-content { margin-left: ${SIDEBAR_W}px; min-height: 100vh; }

  .adm-brand {
    display: flex; align-items: center; gap: 12px;
    padding: 20px 18px; border-bottom: 1px solid rgba(255,255,255,0.08);
  }
  .adm-brand img { width: 40px; height: 40px; object-fit: contain; background: white; border-radius: 50%; padding: 2px; flex-shrink: 0; }

  .adm-nav { flex: 1; overflow-y: auto; padding: 14px 12px; }
  .adm-nav-title {
    color: rgba(255,255,255,0.4); font-size: 0.66rem; font-weight: 800;
    letter-spacing: 1.8px; text-transform: uppercase; padding: 14px 12px 6px;
  }
  .adm-link {
    display: flex; align-items: center; gap: 12px;
    padding: 10px 12px; margin: 2px 0; border-radius: 9px;
    color: rgba(255,255,255,0.75); text-decoration: none;
    font-weight: 700; font-size: 0.9rem;
    border-left: 3px solid transparent;
    transition: background .15s, color .15s;
  }
  .adm-link:hover { background: rgba(255,255,255,0.07); color: white; }
  .adm-link.active { background: rgba(245,200,66,0.14); color: ${COLORS.gold}; border-left-color: ${COLORS.gold}; }
  .adm-link:focus-visible { outline: 2px solid ${COLORS.gold}; outline-offset: 2px; }
  .adm-link-icon { width: 22px; text-align: center; font-size: 1rem; }

  .adm-account { padding: 16px 18px 20px; border-top: 1px solid rgba(255,255,255,0.08); }
  .adm-avatar {
    width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    background: ${COLORS.gold}; color: ${COLORS.navy}; font-weight: 900;
  }

  .adm-topbar, .adm-scrim, .adm-close-btn { display: none; }

  @media (max-width: 900px) {
    .adm-content { margin-left: 0; }
    .adm-sidebar { transform: translateX(-100%); transition: transform .22s ease; }
    .adm-sidebar.open { transform: translateX(0); }
    .adm-topbar {
      display: flex; align-items: center; gap: 14px;
      position: sticky; top: 0; z-index: 50; height: 56px; padding: 0 14px;
      background: ${COLORS.navy}; box-shadow: 0 2px 14px rgba(26,29,94,0.22);
    }
    .adm-menu-btn {
      width: 40px; height: 40px; border: none; border-radius: 8px; background: rgba(255,255,255,0.1);
      display: flex; flex-direction: column; justify-content: center; align-items: center; gap: 4px; cursor: pointer;
    }
    .adm-menu-btn span { display: block; width: 18px; height: 2px; background: white; border-radius: 2px; }
    .adm-scrim { display: block; position: fixed; inset: 0; z-index: 110; background: rgba(10,12,40,0.45); }
    .adm-close-btn {
      display: block; margin-left: auto; width: 34px; height: 34px; border: none; border-radius: 8px;
      background: rgba(255,255,255,0.1); color: white; font-size: 1.3rem; cursor: pointer;
    }
  }
`;