import { ImageResponse } from "next/og";

export const alt = "Deadline — Ne plus oublier aucune échéance";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 96px", background: "#111b30", color: "#ffffff" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <svg width="112" height="112" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="15" fill="#ffffff" />
            <path d="M32 15a17 17 0 1 0 17 17" fill="none" stroke="#111b30" strokeWidth="6" strokeLinecap="round" />
            <circle cx="46" cy="18" r="5.5" fill="#3045d8" />
          </svg>
          <div style={{ marginLeft: 28, fontSize: 88, fontWeight: 700, fontFamily: "serif" }}>Deadline</div>
        </div>
        <div style={{ marginTop: 48, fontSize: 56, lineHeight: 1.15, maxWidth: 900, fontFamily: "serif" }}>
          Ne plus oublier aucune échéance de contrat.
        </div>
        <div style={{ marginTop: 28, fontSize: 30, color: "#aeb8d0", maxWidth: 900 }}>
          Déposez un PDF : Deadline repère les dates et vous prévient avant la date limite.
        </div>
      </div>
    ),
    size,
  );
}
