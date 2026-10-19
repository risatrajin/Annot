import React from "react";
import { C, FONT } from "./theme";

// A stand-in prototype: the thing under review. Absolute boxes so the
// highlight, the pointer and the markers can be aimed at known rectangles.
export const BOX = {
  nav: { x: 0, y: 0, w: 1440, h: 72 },
  headline: { x: 120, y: 132, w: 720, h: 150 },
  sub: { x: 120, y: 296, w: 600, h: 60 },
  cta: { x: 120, y: 384, w: 230, h: 60 },
  art: { x: 920, y: 116, w: 400, h: 320 },
  card1: { x: 120, y: 500, w: 380, h: 210 },
  card2: { x: 530, y: 500, w: 380, h: 210 },
  card3: { x: 940, y: 500, w: 380, h: 210 },
};
export type Box = { x: number; y: number; w: number; h: number };

const abs = (b: Box): React.CSSProperties => ({
  position: "absolute",
  left: b.x,
  top: b.y,
  width: b.w,
  height: b.h,
});

const Card: React.FC<{ b: Box; title: string; tone: string }> = ({ b, title, tone }) => (
  <div
    style={{
      ...abs(b),
      borderRadius: 16,
      background: "#fff",
      border: `1px solid ${C.hair}`,
      padding: 28,
      boxSizing: "border-box",
    }}
  >
    <div style={{ width: 48, height: 48, borderRadius: 12, background: tone }} />
    <div style={{ marginTop: 22, fontSize: 24, fontWeight: 600, color: C.ink }}>{title}</div>
    <div style={{ marginTop: 14, height: 10, width: "86%", borderRadius: 5, background: C.tint }} />
    <div style={{ marginTop: 10, height: 10, width: "64%", borderRadius: 5, background: C.tint }} />
  </div>
);

export const Page: React.FC = () => (
  <div style={{ position: "absolute", inset: 0, background: "#fbfaf8", fontFamily: FONT, overflow: "hidden" }}>
    <div
      style={{
        ...abs(BOX.nav),
        display: "flex",
        alignItems: "center",
        padding: "0 120px",
        boxSizing: "border-box",
        borderBottom: `1px solid ${C.hair}`,
        gap: 40,
        fontSize: 18,
        color: C.body,
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 24, color: C.ink, marginRight: "auto" }}>◐ Lumen</div>
      <span>Product</span>
      <span>Pricing</span>
      <span>Changelog</span>
      <span style={{ color: C.ink, fontWeight: 600 }}>Sign in</span>
    </div>
    <div
      style={{
        ...abs(BOX.headline),
        fontSize: 64,
        lineHeight: 1.08,
        fontWeight: 700,
        letterSpacing: -2,
        color: C.ink,
      }}
    >
      Plan the week
      <br />
      your team will keep.
    </div>
    <div style={{ ...abs(BOX.sub), fontSize: 22, lineHeight: 1.4, color: C.caption }}>
      Lumen turns scattered tasks into one calm schedule, and moves it when the day does.
    </div>
    <div
      style={{
        ...abs(BOX.cta),
        borderRadius: 12,
        background: "#d9e6f2",
        color: "#f4f8fb",
        display: "grid",
        placeItems: "center",
        fontWeight: 600,
        fontSize: 20,
      }}
    >
      Get started free
    </div>
    <div
      style={{
        ...abs(BOX.art),
        borderRadius: 24,
        background: "linear-gradient(140deg,#e8eef5,#f3ece4)",
        overflow: "hidden",
      }}
    >
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: 40,
            right: 40 + i * 30,
            top: 50 + i * 62,
            height: 40,
            borderRadius: 10,
            background: "#fff",
            boxShadow: "0 6px 18px rgba(41,37,36,.06)",
          }}
        />
      ))}
    </div>
    <Card b={BOX.card1} title="Auto-schedule" tone="#e7eef7" />
    <Card b={BOX.card2} title="Focus blocks" tone="#f1ebe3" />
    <Card b={BOX.card3} title="Team calendar" tone="#ebe9f3" />
  </div>
);

/** The same prototype at a phone's width, for the device wall. */
export const MiniPage: React.FC<{ w: number; h: number }> = ({ w, h }) => {
  const pad = Math.round(w * 0.07);
  return (
    <div style={{ width: w, height: h, background: "#fbfaf8", fontFamily: FONT, overflow: "hidden" }}>
      <div
        style={{
          height: 56,
          display: "flex",
          alignItems: "center",
          padding: `0 ${pad}px`,
          borderBottom: `1px solid ${C.hair}`,
          fontWeight: 700,
          fontSize: 18,
          color: C.ink,
          justifyContent: "space-between",
        }}
      >
        ◐ Lumen <span style={{ fontSize: 22, fontWeight: 400 }}>≡</span>
      </div>
      <div style={{ padding: `28px ${pad}px 0` }}>
        <div style={{ fontSize: w * 0.095, lineHeight: 1.08, fontWeight: 700, letterSpacing: -1, color: C.ink }}>
          Plan the week your team will keep.
        </div>
        <div style={{ marginTop: 14, fontSize: 15, lineHeight: 1.4, color: C.caption }}>
          One calm schedule that moves when the day does.
        </div>
        <div
          style={{
            marginTop: 20,
            height: 48,
            borderRadius: 10,
            background: "#d9e6f2",
            color: "#f4f8fb",
            display: "grid",
            placeItems: "center",
            fontWeight: 600,
          }}
        >
          Get started free
        </div>
        {["#e7eef7", "#f1ebe3", "#ebe9f3"].map((tone) => (
          <div
            key={tone}
            style={{
              marginTop: 16,
              height: 120,
              borderRadius: 14,
              background: "#fff",
              border: `1px solid ${C.hair}`,
              padding: 18,
              boxSizing: "border-box",
            }}
          >
            <div style={{ width: 36, height: 36, borderRadius: 9, background: tone }} />
            <div style={{ marginTop: 16, height: 9, width: "70%", borderRadius: 5, background: C.tint }} />
          </div>
        ))}
      </div>
    </div>
  );
};
