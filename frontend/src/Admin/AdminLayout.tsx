import { useCallback, useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { api, auth } from "./adminApi";
import type { AdminUser } from "./adminApi";
import { AdminStyles, Button, COLORS } from "./adminUi";

export default function AdminLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  const linkStyle = ({ isActive }: { isActive: boolean }) => ({
    color: isActive ? COLORS.gold : "rgba(255,255,255,0.7)",
    borderBottom: `3px solid ${isActive ? COLORS.gold : "transparent"}`,
    textDecoration: "none",
    fontWeight: 700,
    fontSize: "0.88rem",
    padding: "20px 4px 17px",
  });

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
      <header style={{ background: COLORS.navy, position: "sticky", top: 0, zIndex: 50, boxShadow: "0 2px 14px rgba(26,29,94,0.22)" }}>
        <div style={{ maxWidth: 1280, margin: "0 auto", padding: "0 20px", minHeight: 60, display: "flex", alignItems: "center", gap: 22, flexWrap: "wrap" }}>
          <div style={{ color: "white", fontWeight: 800, letterSpacing: 0.4, fontSize: "0.95rem" }}>
            P.E.S.O. Capiz
            <span style={{ opacity: 0.55, fontWeight: 400, marginLeft: 8, fontSize: "0.78rem" }}>Admin</span>
          </div>
          <nav style={{ display: "flex", gap: 22 }}>
            <NavLink to="/admin/applicants" style={linkStyle}>Applicants</NavLink>
            <NavLink to="/admin/jobs" style={linkStyle}>Jobs</NavLink>
            <NavLink to="/admin/employers" style={linkStyle}>Employers</NavLink>
            <NavLink to="/admin/jobfairs" style={linkStyle}>Job Fairs</NavLink>
            <NavLink to="/admin/lra" style={linkStyle}>LRA</NavLink>
            <NavLink to="/admin/sra" style={linkStyle}>SRA</NavLink>
            <NavLink to="/admin/cdsp" style={linkStyle}>CDSP</NavLink>
          </nav>
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
            <span style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.78rem" }}>{user.username}</span>
            <Button kind="ghost" small onClick={() => void logout()}>Log out</Button>
          </div>
        </div>
      </header>

      <main className="adm-main" style={{ maxWidth: 1280, margin: "0 auto", padding: "26px 20px 80px" }}>
        <Outlet />
      </main>
    </div>
  );
}