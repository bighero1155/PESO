import React, { Suspense, lazy, useState, useEffect } from "react";
import { PageSkeleton, AdminContentSkeleton } from "./components/Skeleton";

// Pages are downloaded when first opened. After a new deploy, a visitor who still has
// the old version open would ask for files that no longer exist; in that case the page
// reloads once to pick up the new version (instead of showing a blank screen).
function lazyPage<T extends React.ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() =>
    load().catch((err) => {
      const KEY = "peso_chunk_reload_at";
      const last = Number(sessionStorage.getItem(KEY) || 0);
      if (Date.now() - last > 10_000) {
        sessionStorage.setItem(KEY, String(Date.now()));
        window.location.reload();
        return new Promise<{ default: T }>(() => {});   // keep the skeleton up while reloading
      }
      throw err;
    })
  );
}
import "bootstrap/dist/css/bootstrap.min.css";
import { createBrowserRouter, RouterProvider, Navigate } from "react-router-dom";
const NotFound = lazyPage(() => import("./pages/NotFound"));
import Navbar from "./components/Navbar";
const UserManagement = lazyPage(() => import("./components/Users/UserManagement"));
const Login = lazyPage(() => import("./pages/Login"));
const Register = lazyPage(() => import("./components/Users/Register"));
import ProtectedRoute from "./components/ProtectedRoute";
const LandingPage = lazyPage(() => import("./pages/LandingPage"));
const Dashboard = lazyPage(() => import("./components/Users/Dashboard"));
import "./styles/responsive.css";
const AdminDashboard = lazyPage(() => import("./Admin/AdminDashboard"));
import PesoLanding from "./pesolanding/peso";
const EmployerJobsPage = lazyPage(() => import("./components/Jobs/EmployerJobsPage"));
const JobApplicantsPage = lazyPage(() => import("./components/Jobs/JobApplicantsPage"));
const ApplicantJobsPage = lazyPage(() => import("./components/Jobs/ApplicantJobsPage"));
const MyApplicationsPage = lazyPage(() => import("./components/Jobs/MyApplicationsPage"));
const ContactPage = lazyPage(() => import("./pages/ContactPage"));
const VerifyEmail = lazyPage(() => import("./pages/verifyemail"));
const Jobs = lazyPage(() => import("./pesolanding/Jobs"));
const CdspSchedulePage = lazyPage(() => import("./pages/CdspSchedulePage"));
import pesoLogo from "/assets/peso-logo.png";
const SraSchedules = lazyPage(() => import("./pages/SraSchedules"));
const LraSchedules = lazyPage(() => import("./pages/LraSchedules"));
const SpesPage = lazyPage(() => import("./pages/SpesPage"));
const JobFairSchedules = lazyPage(() => import("./pages/Jobfairschedules"));
const GipPage = lazyPage(() => import("./pages/gip"));
const JobStartPage = lazyPage(() => import("./pages/jobstart"));
const TupadPage = lazyPage(() => import("./pages/tupad"));
const OjtPage = lazyPage(() => import("./pages/ojt"));
const QuarterlyReportPage = lazyPage(() => import("./pages/Quarterlyreport"));

// ── New Laravel admin (jobs + applicants + employers + job fairs) ───────────────────────
const AdminLogin = lazyPage(() => import("./Admin/AdminLogin"));
const AdminLayout = lazyPage(() => import("./Admin/AdminLayout"));
const AdminApplicants = lazyPage(() => import("./Admin/AdminApplicants"));
const AdminJobs = lazyPage(() => import("./Admin/AdminJobs"));
const AdminJobFairs = lazyPage(() => import("./Admin/AdminJobFairs"));
const AdminLra = lazyPage(() => import("./Admin/AdminJobFairs").then(m => ({ default: m.AdminLra })));
const AdminSra = lazyPage(() => import("./Admin/AdminJobFairs").then(m => ({ default: m.AdminSra })));
const AdminCdsp = lazyPage(() => import("./Admin/AdminCdsp"));
const AdminContact = lazyPage(() => import("./Admin/AdminContact"));
const AdminEmployers = lazyPage(() => import("./Employers/AdminEmployers"));
const Employer = lazyPage(() => import("./Employers/Employer"));

// ---------------------------
// PESO LOGO LOADING SCREEN
// ---------------------------
const Loading: React.FC<{ visible: boolean }> = ({ visible }) => (
  <>
    <style>{`
      @keyframes peso-spin {
        from { transform: rotate(0deg); }
        to   { transform: rotate(360deg); }
      }
      @keyframes peso-spin-reverse {
        from { transform: rotate(0deg); }
        to   { transform: rotate(-360deg); }
      }
      .peso-loader-wrap {
        position: fixed;
        inset: 0;
        background: rgba(26, 26, 26, 0.95);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        z-index: 9999;
        gap: 20px;
        opacity: ${visible ? 1 : 0};
        transition: opacity 0.35s ease;
        pointer-events: ${visible ? "auto" : "none"};
      }
      .peso-spinner {
        position: relative;
        width: 110px;
        height: 110px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .peso-ring {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        border: 3px solid transparent;
      }
      .peso-ring-outer {
        border-top-color: #c0151a;
        border-right-color: #c0151a;
        animation: peso-spin 1.1s linear infinite;
      }
      .peso-ring-middle {
        inset: 10px;
        border-top-color: transparent;
        border-right-color: transparent;
        border-bottom-color: #1a1d5e;
        border-left-color: #1a1d5e;
        animation: peso-spin-reverse 0.85s linear infinite;
      }
      .peso-ring-inner {
        inset: 20px;
        border-top-color: #f5c842;
        border-right-color: transparent;
        border-bottom-color: transparent;
        border-left-color: transparent;
        animation: peso-spin 0.65s linear infinite;
      }
      .peso-logo-img {
        width: 52px;
        height: 52px;
        object-fit: contain;
        position: relative;
        z-index: 1;
      }
      .peso-loader-text {
        font-family: 'Source Sans 3', 'Segoe UI', sans-serif;
        font-size: 0.78rem;
        font-weight: 700;
        letter-spacing: 3px;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.6);
      }
    `}</style>
    <div className="peso-loader-wrap">
      <div className="peso-spinner">
        <div className="peso-ring peso-ring-outer" />
        <div className="peso-ring peso-ring-middle" />
        <div className="peso-ring peso-ring-inner" />
        <img src={pesoLogo} alt="PESO" className="peso-logo-img" />
      </div>
      <span className="peso-loader-text">P.E.S.O. Capiz</span>
    </div>
  </>
);

// ---------------------------
// ROUTE LOADER WRAPPER
// Fires the apiLoading event on every route mount to cover
// the white flash that appears before a page's content renders.
// ---------------------------
// Each page's code is downloaded only when that page is opened; a skeleton of
// the page shows meanwhile (no spinner, no forced wait).
const RouteLoader: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
);

// Admin pages: the sidebar stays, only the content area shows a skeleton.
const AdminPage: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Suspense fallback={<AdminContentSkeleton />}>{children}</Suspense>
);

// ---------------------------
// ROUTER
// ---------------------------
const router = createBrowserRouter([
  { path: "/contact", element: <RouteLoader><ContactPage /></RouteLoader> },
  { path: "/login", element: <RouteLoader><Login /></RouteLoader> },
  { path: "/register", element: <RouteLoader><Register /></RouteLoader> },

  // ── Email Verification ──────────────────────────────────────────────────
  { path: "/verify-email/success", element: <RouteLoader><VerifyEmail /></RouteLoader> },
  { path: "/verify-email/error", element: <RouteLoader><VerifyEmail /></RouteLoader> },
  { path: "/verify-email/already-verified", element: <RouteLoader><VerifyEmail /></RouteLoader> },

  { path: "/schedule", element: <RouteLoader><CdspSchedulePage /></RouteLoader> },
  { path: "/jobvacancies", element: <RouteLoader><Jobs /></RouteLoader> },

  { path: "/Jobfairschedules", element: <RouteLoader><JobFairSchedules /></RouteLoader> },
  { path: "/lraschedules", element: <RouteLoader><LraSchedules /></RouteLoader> },
  { path: "/sraschedules", element: <RouteLoader><SraSchedules /></RouteLoader> },
  { path: "/spespage", element: <RouteLoader><SpesPage /></RouteLoader> },
  { path: "/gip", element: <RouteLoader><GipPage /></RouteLoader> },
  { path: "/jobstart", element: <RouteLoader><JobStartPage /></RouteLoader> },
  { path: "/tupad", element: <RouteLoader><TupadPage /></RouteLoader> },
  { path: "/ojt", element: <RouteLoader><OjtPage /></RouteLoader> },
  { path: "/quarterlyreport", element: <RouteLoader><QuarterlyReportPage /></RouteLoader> },
  { path: "/employer", element: <RouteLoader><Employer /></RouteLoader> },

  {
    path: "/users",
    element: (
      <ProtectedRoute allowedRoles={["employer", "admin"]}>
        <RouteLoader>
          <>
            <Navbar />
            <UserManagement />
          </>
        </RouteLoader>
      </ProtectedRoute>
    ),
  },
  {
    path: "/employer/jobs",
    element: (
      <ProtectedRoute allowedRoles={["employer", "admin"]}>
        <RouteLoader><EmployerJobsPage /></RouteLoader>
      </ProtectedRoute>
    ),
  },
  {
    path: "/employer/jobs/:jobId/applicants",
    element: (
      <ProtectedRoute allowedRoles={["employer", "admin"]}>
        <RouteLoader><JobApplicantsPage /></RouteLoader>
      </ProtectedRoute>
    ),
  },
  {
    path: "/jobs",
    element: (
      <ProtectedRoute allowedRoles={["applicant"]}>
        <RouteLoader><ApplicantJobsPage /></RouteLoader>
      </ProtectedRoute>
    ),
  },
  {
    path: "/my-applications",
    element: (
      <ProtectedRoute allowedRoles={["applicant"]}>
        <RouteLoader><MyApplicationsPage /></RouteLoader>
      </ProtectedRoute>
    ),
  },
  {
    path: "/landing",
    element: (
      <ProtectedRoute allowedRoles={["applicant", "employer", "admin"]}>
        <RouteLoader>
          <>
            <LandingPage />
          </>
        </RouteLoader>
      </ProtectedRoute>
    ),
  },
  { path: "/", element: <RouteLoader><PesoLanding /></RouteLoader> },
  {
    path: "/dashboard",
    element: (
      <ProtectedRoute allowedRoles={["applicant", "employer", "admin"]}>
        <RouteLoader>
          <>
            <Navbar />
            <Dashboard />
          </>
        </RouteLoader>
      </ProtectedRoute>
    ),
  },

  // ── NEW admin (Laravel): login, applicants, jobs, employers ─────────────
  // Has its own login + token check inside AdminLayout, so no ProtectedRoute.
  { path: "/admin/login", element: <RouteLoader><AdminLogin /></RouteLoader> },
  {
    path: "/admin",
    element: <RouteLoader><AdminLayout /></RouteLoader>,
    children: [
      { index: true, element: <Navigate to="applicants" replace /> },
      { path: "applicants", element: <AdminPage><AdminApplicants /></AdminPage> },
      { path: "jobs", element: <AdminPage><AdminJobs /></AdminPage> },
      { path: "employers", element: <AdminPage><AdminEmployers /></AdminPage> },
      { path: "jobfairs", element: <AdminPage><AdminJobFairs /></AdminPage> },
      { path: "lra", element: <AdminPage><AdminLra /></AdminPage> },
      { path: "sra", element: <AdminPage><AdminSra /></AdminPage> },
      { path: "cdsp", element: <AdminPage><AdminCdsp /></AdminPage> },
      { path: "contact", element: <AdminPage><AdminContact /></AdminPage> },
    ],
  },

  // ── OLD admin dashboard (Apps Script version), moved so it doesn't clash
  // with /admin (React Router ignores case). Delete once nothing needs it. ──
  {
    path: "/legacy-admin",
    element: (
      <ProtectedRoute allowedRoles={["admin"]}>
        <RouteLoader>
          <>
            <AdminDashboard />
          </>
        </RouteLoader>
      </ProtectedRoute>
    ),
  },

  { path: "*", element: <RouteLoader><NotFound /></RouteLoader> },
]);

// ---------------------------
// APP COMPONENT
// ---------------------------
const FADE_DURATION = 350;  // ms — must match the CSS transition duration
const MIN_LOADER_MS = 300;  // avoids a flicker on very fast requests

// The full-screen logo loader now only covers the old pages' API calls (axiosInstance).
// Pages render immediately: no start-up delay and no browser-check screen.
const App: React.FC = () => {
  // visible = opacity 1/0, mounted = actually in DOM (stays true during fade-out)
  const [loaderVisible, setLoaderVisible] = useState(false);
  const [loaderMounted, setLoaderMounted] = useState(false);

  const showLoader = () => {
    setLoaderMounted(true);
    // Small rAF so the element is in the DOM before we set opacity to 1
    requestAnimationFrame(() => setLoaderVisible(true));
  };

  const hideLoader = () => {
    setLoaderVisible(false); // triggers CSS fade-out
    setTimeout(() => setLoaderMounted(false), FADE_DURATION);
  };

  useEffect(() => {
    let loaderShownAt: number | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;

    const handleApiLoading = (e: Event) => {
      const customEvent = e as CustomEvent<{ isLoading: boolean }>;
      const isLoading = customEvent.detail.isLoading;

      if (isLoading) {
        if (hideTimer) clearTimeout(hideTimer);
        loaderShownAt = Date.now();
        showLoader();
      } else {
        const elapsed = loaderShownAt ? Date.now() - loaderShownAt : MIN_LOADER_MS;
        const remaining = Math.max(0, MIN_LOADER_MS - elapsed);
        hideTimer = setTimeout(() => hideLoader(), remaining);
      }
    };

    window.addEventListener("apiLoading", handleApiLoading);

    return () => {
      if (hideTimer) clearTimeout(hideTimer);
      window.removeEventListener("apiLoading", handleApiLoading);
    };
  }, []);

  return (
    <>
      {loaderMounted && <Loading visible={loaderVisible} />}
      <RouterProvider router={router} />
    </>
  );
};

export default App;