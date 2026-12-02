import { readFileSync } from "fs";
import { join } from "path";
import { ImageResponse } from "next/og";

export const alt = "ApplyPulse — Auto Apply for Jobs with AI Across 125+ Portals";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  const iconBase64 = readFileSync(
    join(process.cwd(), "public", "applypulse-icon.png")
  ).toString("base64");
  const iconDataUri = `data:image/png;base64,${iconBase64}`;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          background:
            "linear-gradient(135deg, #f5f7ff 0%, #eef2ff 45%, #ecfdf5 100%)",
          fontFamily: "sans-serif",
          color: "#1d1d1f",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={iconDataUri}
              alt="ApplyPulse"
              width={52}
              height={52}
              style={{ width: "52px", height: "52px", objectFit: "contain" }}
            />
            <div style={{ fontSize: "30px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              ApplyPulse
            </div>
          </div>

          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              borderRadius: "999px",
              background: "#ecfdf5",
              border: "2px solid #a7f3d0",
              color: "#047857",
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
            Students: INR 0 Full Access
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              fontSize: "62px",
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.03em",
              color: "#1d1d1f",
            }}
          >
            <span>Auto Apply for Jobs Across&nbsp;</span>
            <span style={{ color: "#4338ca" }}>125+ Portals</span>
            <span>&nbsp;with AI</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "26px",
              color: "#52525b",
              lineHeight: 1.35,
              maxWidth: "980px",
            }}
          >
            LinkedIn · Naukri · Workday · Indeed · Greenhouse · Lever — plus 5-Pillar
            ATS Resume Checker, Direct HR Outreach &amp; Live Gmail Interview Sync.
          </div>
        </div>

        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
          {[
            "125+ Job Portals",
            "Free ATS Resume Checker",
            "180+ Verified HRs",
            "6-Level AI Mock Interviews",
          ].map((pill) => (
            <div
              key={pill}
              style={{
                display: "flex",
                padding: "12px 22px",
                borderRadius: "999px",
                background: "#ffffff",
                border: "1px solid rgba(0,0,0,0.08)",
                fontSize: "20px",
                fontWeight: 700,
                color: "#1d1d1f",
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size }
  );
}
