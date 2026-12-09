/* eslint-disable react-refresh/only-export-components */
import type { CSSProperties } from "react";

/**
 * Skeleton loading: grey shapes with a soft shimmer that stand in for content
 * while it loads, so the page has its final layout right away instead of a spinner.
 */

const CSS = `
  @keyframes skShimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .sk {
    display: block; border-radius: 8px;
    background: #ebedf3 linear-gradient(90deg, #ebedf3 0px, #f6f7fa 120px, #ebedf3 240px) no-repeat;
    background-size: 800px 100%;
    animation: skShimmer 1.3s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
`;

/** One grey block. Put <SkeletonStyles /> once above it (the page skeletons below already do). */
export function Skeleton({ w = "100%", h = 14, r = 8, style }: { w?: number | string; h?: number | string; r?: number; style?: CSSProperties }) {
  return <span className="sk" aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />;
}

export function SkeletonStyles() {
  return <style>{CSS}</style>;
}

/** A white card with a few lines: for lists of jobs, events and similar. */
export function SkeletonCards({ count = 3, lines = 3 }: { count?: number; lines?: number }) {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", gap: 14 }}>
      <SkeletonStyles />
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ background: "white", borderRadius: 12, padding: "18px 20px", boxShadow: "0 4px 18px rgba(26,29,94,0.06)", display: "grid", gap: 10 }}>
          <Skeleton w="45%" h={18} />
          {Array.from({ length: lines - 1 }, (_, j) => <Skeleton key={j} w={j % 2 ? "70%" : "90%"} h={12} />)}
        </div>
      ))}
    </div>
  );
}

/** Rows of a table (admin lists). */
export function SkeletonTable({ rows = 6, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", gap: 12, padding: "16px 18px" }}>
      <SkeletonStyles />
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: `2fr repeat(${cols - 1}, 1fr)`, gap: 14, alignItems: "center" }}>
          {Array.from({ length: cols }, (_, j) => <Skeleton key={j} h={j === 0 ? 14 : 12} w={j === 0 ? "80%" : "60%"} />)}
        </div>
      ))}
    </div>
  );
}

/** Whole public page (navbar strip, banner, cards) shown while a page's code downloads. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading page" style={{ minHeight: "100vh", background: "#fdf8f0" }}>
      <SkeletonStyles />
      <div style={{ height: 58, background: "#c0151a" }} />
      <div style={{ background: "#1a1d5e", padding: "56px 24px 48px" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "grid", gap: 14 }}>
          <span className="sk" style={{ width: "min(420px, 80%)", height: 34, opacity: 0.18 }} />
          <span className="sk" style={{ width: "min(560px, 95%)", height: 14, opacity: 0.14 }} />
          <span className="sk" style={{ width: "min(480px, 85%)", height: 14, opacity: 0.14 }} />
        </div>
      </div>
      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "32px 20px", display: "grid", gap: 18, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} style={{ background: "white", borderRadius: 14, padding: 18, boxShadow: "0 4px 18px rgba(26,29,94,0.06)", display: "grid", gap: 10 }}>
            <Skeleton h={140} r={10} />
            <Skeleton w="60%" h={16} />
            <Skeleton w="90%" h={12} />
            <Skeleton w="75%" h={12} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Admin content area (the sidebar stays in place). */
export function AdminContentSkeleton() {
  return (
    <div role="status" aria-label="Loading" style={{ display: "grid", gap: 18 }}>
      <SkeletonStyles />
      <Skeleton w={260} h={30} />
      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} style={{ background: "white", borderRadius: 12, padding: 18, boxShadow: "0 4px 18px rgba(26,29,94,0.07)", display: "grid", gap: 10 }}>
            <Skeleton w="50%" h={11} />
            <Skeleton w="35%" h={26} />
          </div>
        ))}
      </div>
      <div style={{ background: "white", borderRadius: 12, boxShadow: "0 4px 18px rgba(26,29,94,0.07)" }}>
        <SkeletonTable rows={8} cols={5} />
      </div>
    </div>
  );
}
