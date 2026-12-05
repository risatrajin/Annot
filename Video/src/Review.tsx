import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { BOX, Box, Page } from "./Page";
import { Caption, Icon, Pointer, Typed, ease, useSpring, useT } from "./parts";
import { C, FONT } from "./theme";

const W = 1440;
const H = 720;
const CHROME = 46;
const PANEL = 380;

// Keyframed path: [frame, value] pairs, eased between.
const path = (f: number, keys: [number, number][]) =>
  interpolate(
    f,
    keys.map((k) => k[0]),
    keys.map((k) => k[1]),
    { easing: ease, extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

const POINTER: [number, number, number][] = [
  [16, 760, 640],
  [38, 470, 210],
  [60, 1110, 270],
  [84, 236, 410],
  [100, 232, 414],
  [176, 232, 414],
  [190, 700, 560],
  [232, 700, 560],
  [258, 1180, 250],
  [300, 1230, 250],
];

const HIGHLIGHT: [number, Box][] = [
  [30, BOX.headline],
  [54, BOX.art],
  [78, BOX.cta],
];

const lerpBox = (a: Box, b: Box, t: number): Box => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  w: a.w + (b.w - a.w) * t,
  h: a.h + (b.h - a.h) * t,
});

const highlightAt = (f: number): Box | null => {
  if (f < HIGHLIGHT[0][0] || f > 106) return null;
  let box = HIGHLIGHT[0][1];
  for (let i = 1; i < HIGHLIGHT.length; i++) {
    const [at, next] = HIGHLIGHT[i];
    const t = interpolate(f, [at - 8, at + 4], [0, 1], {
      easing: ease,
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    box = lerpBox(box, next, t);
  }
  return box;
};

const MARKS = [
  { n: 1, x: BOX.cta.x + BOX.cta.w - 14, y: BOX.cta.y - 16, at: 204 },
  { n: 2, x: 700, y: 128, at: 250 },
  { n: 3, x: BOX.card2.x + BOX.card2.w - 18, y: BOX.card2.y - 16, at: 264 },
];

const ROWS = [
  { n: 1, icon: "ai-paintbrush", title: "Button text is almost invisible", label: "Design", at: 244 },
  { n: 2, icon: "pen-line", title: "Headline wraps badly at 1280", label: "Copy", at: 256 },
  { n: 3, icon: "bug-01", title: "Focus blocks card links nowhere", label: "Bug", at: 270 },
];

const Marker: React.FC<{ n: number; x: number; y: number; at: number }> = ({ n, x, y, at }) => {
  const s = useSpring(at, 11);
  const f = useCurrentFrame();
  if (f < at) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: 34,
        height: 34,
        borderRadius: 999,
        background: C.primary,
        color: "#fff",
        border: "3px solid #fff",
        boxShadow: "0 6px 16px rgba(12,10,9,.28)",
        display: "grid",
        placeItems: "center",
        fontWeight: 700,
        fontSize: 15,
        transform: `translateY(${(1 - s) * -40}px) scale(${0.4 + s * 0.6})`,
        opacity: Math.min(1, s * 2),
      }}
    >
      {n}
    </div>
  );
};

const Bar: React.FC<{ count: number }> = ({ count }) => {
  const s = useSpring(12, 16);
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        bottom: 0,
        transform: `translate(-50%, ${(1 - s) * 80}px)`,
        display: "flex",
        alignItems: "flex-end",
        zIndex: 30,
      }}
    >
      <svg width={13} height={16} viewBox="0 0 13 16" style={{ display: "block" }}>
        <path d="M0 16C8.84 16 13 5.89474 13 0V16H0Z" fill={C.primary} />
      </svg>
      <div
        style={{
          height: 52,
          background: C.primary,
          borderRadius: "18px 18px 0 0",
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "0 18px",
          fontFamily: FONT,
          fontSize: 16,
          fontWeight: 500,
          color: C.quiet,
        }}
      >
        <span>Browse</span>
        <div
          style={{
            width: 44,
            height: 26,
            borderRadius: 999,
            background: "#fff",
            position: "relative",
          }}
        >
          <div
            style={{
              position: "absolute",
              right: 3,
              top: 3,
              width: 26,
              height: 20,
              borderRadius: 999,
              background: C.primary,
            }}
          />
        </div>
        <span style={{ color: "#fff" }}>Feedback{count ? ` (${count})` : ""}</span>
        <div style={{ width: 1, height: 22, background: "rgba(255,255,255,.14)", margin: "0 6px" }} />
        <Icon name="modern-tv" size={22} color="#fff" />
        <Icon name="smart-phone-02" size={22} color={C.quiet} />
        <Icon name="setting" size={22} color={C.quiet} />
        <Icon name="close" size={20} color={C.quiet} />
      </div>
      <svg width={13} height={16} viewBox="0 0 13 16" style={{ display: "block", transform: "scaleX(-1)" }}>
        <path d="M0 16C8.84 16 13 5.89474 13 0V16H0Z" fill={C.primary} />
      </svg>
    </div>
  );
};

const Composer: React.FC = () => {
  const f = useCurrentFrame();
  const inS = useSpring(106, 15);
  const out = useT(196, 10);
  if (f < 106 || out >= 1) return null;
  const press = f >= 190 && f < 197 ? 1 : 0;
  return (
    <div
      style={{
        position: "absolute",
        left: BOX.cta.x + BOX.cta.w + 24,
        top: BOX.cta.y - 70,
        width: 440,
        borderRadius: 13,
        background: "#fff",
        boxShadow: "0 24px 60px rgba(12,10,9,.18), 0 0 0 1px rgba(12,10,9,.06)",
        fontFamily: FONT,
        transformOrigin: "0 30%",
        transform: `scale(${(0.6 + inS * 0.4) * (1 - out * 0.3)})`,
        opacity: Math.min(1, inS * 2) * (1 - out),
        zIndex: 40,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", padding: "14px 16px 0" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 4px)", gap: 3 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} style={{ width: 4, height: 4, borderRadius: 2, background: C.border }} />
          ))}
        </div>
        <Icon name="close" size={18} color={C.caption} />
      </div>
      <div style={{ padding: "10px 20px 0", display: "flex", gap: 14, fontSize: 15, fontWeight: 600, color: C.pick }}>
        <span>{f >= 160 ? "# Design" : ""}</span>
        <span>{f >= 168 ? "Must" : ""}</span>
      </div>
      <div style={{ padding: "8px 20px 18px", minHeight: 96, fontSize: 19, lineHeight: 1.45, color: C.ink }}>
        <div style={{ fontWeight: 600 }}>
          <Typed text="Button text is almost invisible" from={118} caret={f < 140} />
        </div>
        <div style={{ color: C.body }}>
          <Typed text="White on pale blue fails 4.5:1 contrast." from={142} cps={1.6} />
        </div>
      </div>
      <div style={{ height: 1, background: C.hair }} />
      <div style={{ display: "flex", alignItems: "center", gap: 16, padding: "12px 14px 12px 20px" }}>
        <Icon name="label-important" size={22} color={f >= 160 ? C.pick : C.primary} />
        <Icon name="flag-02" size={22} color={f >= 168 ? C.pick : C.primary} />
        <Icon name="mic-01" size={22} />
        <div style={{ flex: 1 }} />
        <div
          style={{
            height: 38,
            padding: "0 20px",
            borderRadius: 999,
            background: C.ink,
            color: "#fff",
            display: "grid",
            placeItems: "center",
            fontSize: 15,
            fontWeight: 600,
            transform: `scale(${press ? 0.96 : 1})`,
          }}
        >
          Add to list
        </div>
      </div>
    </div>
  );
};

const Row: React.FC<{ r: (typeof ROWS)[number]; first: boolean; hover: boolean }> = ({ r, first, hover }) => {
  const t = useT(r.at, 14);
  return (
    <div
      style={{
        display: "flex",
        gap: 14,
        padding: "10px 12px",
        borderRadius: 12,
        background: hover ? C.tint : "transparent",
        opacity: t,
        transform: `translateY(${(1 - t) * 14}px)`,
        position: "relative",
      }}
    >
      <div style={{ position: "relative", flex: "none" }}>
        {!first ? (
          <div
            style={{
              position: "absolute",
              left: 12,
              top: -24,
              width: 4,
              height: 16,
              borderRadius: 999,
              background: hover ? C.tint : C.canvas,
            }}
          />
        ) : null}
        <div
          style={{
            width: 28,
            height: 28,
            borderRadius: 999,
            background: hover ? C.tint : C.canvas,
            display: "grid",
            placeItems: "center",
          }}
        >
          <Icon name={r.icon} size={16} />
        </div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.8, color: C.caption }}>
          0{r.n} · DESKTOP · 4 OCT, 2026
        </div>
        <div style={{ marginTop: 4, fontSize: 15, fontWeight: 500, color: C.ink, lineHeight: 1.35 }}>{r.title}</div>
        <div
          style={{
            marginTop: 6,
            display: "inline-block",
            fontSize: 11,
            fontWeight: 600,
            color: C.body,
            background: C.canvas,
            borderRadius: 999,
            padding: "3px 9px",
          }}
        >
          # {r.label}
        </div>
      </div>
      <div style={{ width: 16, height: 16, borderRadius: 4, border: `1.5px solid ${C.border}`, marginTop: 2 }} />
    </div>
  );
};

const Panel: React.FC = () => {
  const f = useCurrentFrame();
  const t = useT(228, 16);
  if (f < 228) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        width: PANEL,
        background: C.canvas,
        borderLeft: `1px solid ${C.hair}`,
        transform: `translateX(${(1 - t) * PANEL}px)`,
        fontFamily: FONT,
        display: "flex",
        flexDirection: "column",
        padding: 14,
        boxSizing: "border-box",
        gap: 12,
        zIndex: 35,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "4px 6px 0" }}>
        <div style={{ flex: 1, fontSize: 20, fontWeight: 600, color: C.ink }}>Annotations</div>
        <Icon name="history" size={20} />
        <Icon name="view" size={20} />
        <Icon name="close" size={20} />
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <div
          style={{
            flex: 1,
            height: 42,
            borderRadius: 10,
            background: "#fff",
            border: `1px solid ${C.border}`,
            fontSize: 14,
            color: C.caption,
            display: "flex",
            alignItems: "center",
            padding: "0 14px",
          }}
        >
          Search annotations
        </div>
        <div
          style={{
            width: 42,
            height: 42,
            borderRadius: 999,
            background: "#fff",
            border: `1px solid ${C.border}`,
            display: "grid",
            placeItems: "center",
          }}
        >
          <Icon name="filter-vertical" size={18} />
        </div>
      </div>
      <div
        style={{
          flex: 1,
          background: "#fff",
          borderRadius: 14,
          padding: 8,
          display: "flex",
          flexDirection: "column",
          gap: 8,
        }}
      >
        {ROWS.map((r, i) => (
          <Row key={r.n} r={r} first={i === 0} hover={i === 1 && f >= 290} />
        ))}
        <div style={{ flex: 1 }} />
        <div style={{ fontSize: 13, color: C.caption, textAlign: "center" }}>
          Nothing leaves this browser until you send it.
        </div>
        <div
          style={{
            height: 46,
            borderRadius: 999,
            background: C.primary,
            color: "#fff",
            display: "grid",
            placeItems: "center",
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          Report these 3 (PDF)
        </div>
      </div>
    </div>
  );
};

export const Review: React.FC = () => {
  const f = useCurrentFrame();
  const enter = useT(0, 18);
  const push = useT(228, 16);
  const scale = 1 - push * (PANEL / W);
  const hl = highlightAt(f);
  const breathe = 0.5 + 0.5 * Math.sin(f / 5.7);
  const px = path(f, POINTER.map((p) => [p[0], p[1]]));
  const py = path(f, POINTER.map((p) => [p[0], p[2]]));
  const press = (f >= 100 && f < 106) || (f >= 190 && f < 197) ? 1 : 0;
  const count = MARKS.filter((m) => f >= m.at).length;
  const leave = useT(372, 18);
  const swap = useT(222, 12);

  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT }}>
      <div style={{ opacity: 1 - swap }}>
        <Caption kicker="Annotate" title="Point at it. Say what's wrong." from={2} />
      </div>
      <div style={{ opacity: swap }}>
        <Caption kicker="Collect" title="Every annotation, in one list." from={222} />
      </div>
      <div
        style={{
          position: "absolute",
          left: (1920 - W) / 2,
          top: 236,
          width: W,
          height: H + CHROME,
          borderRadius: 16,
          overflow: "hidden",
          background: "#fff",
          boxShadow: "0 40px 100px rgba(12,10,9,.16), 0 0 0 1px rgba(12,10,9,.08)",
          opacity: enter * (1 - leave),
          transform: `translateY(${(1 - enter) * 40 - leave * 30}px) scale(${0.97 + enter * 0.03})`,
        }}
      >
        <div
          style={{
            height: CHROME,
            background: C.tint,
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "0 18px",
            borderBottom: `1px solid ${C.hair}`,
          }}
        >
          {["#e7e5e4", "#e7e5e4", "#e7e5e4"].map((c, i) => (
            <div key={i} style={{ width: 12, height: 12, borderRadius: 6, background: c }} />
          ))}
          <div
            style={{
              marginLeft: 20,
              height: 28,
              width: 520,
              borderRadius: 8,
              background: "#fff",
              fontSize: 14,
              color: C.caption,
              display: "flex",
              alignItems: "center",
              padding: "0 12px",
            }}
          >
            staging.lumen.app
          </div>
        </div>
        <div style={{ position: "relative", height: H, overflow: "hidden", background: "#fbfaf8" }}>
          <div
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: W,
              height: H,
              transform: `scale(${scale})`,
              transformOrigin: "0 0",
            }}
          >
            <Page />
            {hl ? (
              <div
                style={{
                  position: "absolute",
                  left: hl.x - 8,
                  top: hl.y - 8,
                  width: hl.w + 16,
                  height: hl.h + 16,
                  borderRadius: 12,
                  border: `2px solid ${C.primary}`,
                  background: `rgba(41,37,36,${0.04 + breathe * 0.04})`,
                }}
              />
            ) : null}
            {MARKS.map((m) => (
              <Marker key={m.n} {...m} />
            ))}
            <Composer />
          </div>
          <Panel />
          <Bar count={count} />
          <Pointer x={px} y={py} press={press} />
        </div>
      </div>
    </AbsoluteFill>
  );
};
