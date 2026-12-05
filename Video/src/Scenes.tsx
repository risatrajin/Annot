import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import { MiniPage } from "./Page";
import { Caption, Logo, Pill, useSpring, useT } from "./parts";
import { C, FONT } from "./theme";

export const Intro: React.FC = () => {
  const s = useSpring(4, 13);
  const words = useT(26, 20);
  const out = useT(78, 12);
  return (
    <AbsoluteFill
      style={{
        background: C.wall,
        alignItems: "center",
        justifyContent: "center",
        fontFamily: FONT,
        opacity: 1 - out,
      }}
    >
      <div style={{ transform: `scale(${0.7 + s * 0.3})`, opacity: Math.min(1, s * 1.5) }}>
        <Logo height={150} dark />
      </div>
      <div
        style={{
          marginTop: 48,
          fontSize: 44,
          fontWeight: 300,
          letterSpacing: -1,
          color: "#fff",
          opacity: words,
          transform: `translateY(${(1 - words) * 20}px)`,
        }}
      >
        Feedback, pinned to the thing it's about.
      </div>
    </AbsoluteFill>
  );
};

const DEVICES = [
  { name: "Galaxy Z Fold", w: 344, h: 882 },
  { name: "iPhone SE", w: 375, h: 667 },
  { name: "iPhone 17 Pro", w: 402, h: 874 },
  { name: "Pixel 9", w: 412, h: 915 },
  { name: "iPad mini", w: 744, h: 1133 },
];

export const Devices: React.FC = () => {
  const f = useCurrentFrame();
  const out = useT(110, 12);
  const zoom = 0.62;
  const mark = useSpring(60, 11);
  return (
    <AbsoluteFill style={{ background: C.wall, fontFamily: FONT, opacity: 1 - out }}>
      <Caption kicker="Every screen" title="Fourteen devices. One wall." from={0} dark />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 270,
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          gap: 34,
        }}
      >
        {DEVICES.map((d, i) => {
          const s = useSpring(8 + i * 5, 15);
          const hide = d.w > 700 ? 0.6 : 1;
          return (
            <div
              key={d.name}
              style={{
                opacity: Math.min(1, s * 1.6),
                transform: `translateY(${(1 - s) * 60}px)`,
              }}
            >
              <div
                style={{
                  width: d.w * zoom * hide,
                  height: d.h * zoom * hide,
                  borderRadius: 26,
                  overflow: "hidden",
                  boxShadow: "0 0 0 8px #292524, 0 30px 70px rgba(0,0,0,.45)",
                  position: "relative",
                }}
              >
                <div style={{ transform: `scale(${zoom * hide})`, transformOrigin: "0 0" }}>
                  <MiniPage w={d.w} h={d.h} />
                </div>
                {i === 2 && f >= 60 ? (
                  <div
                    style={{
                      position: "absolute",
                      left: d.w * zoom - 44,
                      top: 186,
                      width: 30,
                      height: 30,
                      borderRadius: 999,
                      background: C.primary,
                      border: "3px solid #fff",
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: 13,
                      display: "grid",
                      placeItems: "center",
                      transform: `scale(${mark})`,
                    }}
                  >
                    4
                  </div>
                ) : null}
              </div>
              <div
                style={{
                  marginTop: 22,
                  textAlign: "center",
                  fontSize: 15,
                  fontWeight: 500,
                  color: C.quiet,
                }}
              >
                {d.name} · {d.w}×{d.h}
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const DESTS = [
  { id: "asana", name: "Asana", what: "a subtask per annotation" },
  { id: "notion", name: "Notion", what: "a page per prototype" },
  { id: "clickup", name: "ClickUp", what: "tasks, tags, screenshots" },
  { id: "gdocs", name: "Google Docs", what: "a heading per annotation" },
];

export const Send: React.FC = () => {
  const f = useCurrentFrame();
  const pill = useSpring(10, 14);
  const press = f >= 34 && f < 40;
  const out = useT(138, 12);
  const foot = useT(100, 16);
  return (
    <AbsoluteFill style={{ background: C.canvas, fontFamily: FONT, opacity: 1 - out }}>
      <Caption kicker="Send" title="One press. Wherever your team works." from={0} />
      <div style={{ position: "absolute", left: 0, right: 0, top: 330, display: "flex", justifyContent: "center" }}>
        <div style={{ transform: `scale(${(0.8 + pill * 0.2) * (press ? 0.96 : 1)})`, opacity: pill }}>
          <Pill style={{ height: 64, fontSize: 24, padding: "0 34px" }}>
            Send 4 annotations
          </Pill>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 480,
          display: "flex",
          justifyContent: "center",
          gap: 28,
        }}
      >
        {DESTS.map((d, i) => {
          const s = useSpring(42 + i * 6, 15);
          const tick = useSpring(70 + i * 8, 12);
          return (
            <div
              key={d.id}
              style={{
                width: 300,
                padding: 28,
                boxSizing: "border-box",
                borderRadius: 16,
                background: "#fff",
                border: `1px solid ${C.hair}`,
                opacity: Math.min(1, s * 1.5),
                transform: `translateY(${(1 - s) * 40}px)`,
                position: "relative",
              }}
            >
              <Img src={staticFile(`icons/${d.id}.svg`)} style={{ width: 44, height: 44 }} />
              <div style={{ marginTop: 22, fontSize: 24, fontWeight: 600, color: C.ink }}>{d.name}</div>
              <div style={{ marginTop: 6, fontSize: 16, color: C.caption }}>{d.what}</div>
              <div
                style={{
                  position: "absolute",
                  right: 22,
                  top: 22,
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: C.success,
                  display: "grid",
                  placeItems: "center",
                  transform: `scale(${tick})`,
                }}
              >
                <svg width={16} height={16} viewBox="0 0 24 24">
                  <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 760,
          textAlign: "center",
          fontSize: 24,
          color: C.body,
          opacity: foot,
        }}
      >
        Nothing connected? Every review is also a report — print it, or save it as PDF.
      </div>
    </AbsoluteFill>
  );
};

export const Outro: React.FC = () => {
  const s = useSpring(4, 13);
  const a = useT(20, 18);
  const b = useT(34, 18);
  return (
    <AbsoluteFill
      style={{ background: C.wall, alignItems: "center", justifyContent: "center", fontFamily: FONT }}
    >
      <div style={{ transform: `scale(${0.8 + s * 0.2})`, opacity: s }}>
        <Logo height={120} dark />
      </div>
      <div
        style={{
          marginTop: 44,
          fontSize: 50,
          fontWeight: 300,
          letterSpacing: -1.4,
          color: "#fff",
          opacity: a,
          transform: `translateY(${(1 - a) * 16}px)`,
        }}
      >
        Annotate live prototypes.
      </div>
      <div
        style={{
          marginTop: 18,
          fontSize: 22,
          color: C.quiet,
          opacity: b,
          transform: `translateY(${(1 - b) * 16}px)`,
        }}
      >
        No server. No account. Notes stay in your browser until you press Send.
      </div>
      <div style={{ marginTop: 52, opacity: b }}>
        <Pill style={{ background: "#fff", color: C.ink }}>Add to Chrome</Pill>
      </div>
    </AbsoluteFill>
  );
};
