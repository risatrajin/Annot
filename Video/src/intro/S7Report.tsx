import React from "react";
import { AbsoluteFill } from "remotion";
import { Cursor, E, F, Pic, Stage, tw, useTime } from "./kit";

// Figma 212:2083 — "Hand over the whole review in one file." The cutting mat
// rules itself in, the paper stack slides up onto it and settles, and then the
// desk gets dressed one thing at a time: the words, the highlighter, the
// stickers, the clips, the tape. Someone presses Save as PDF.

export const S7_LEN = 7.4;

// The recreation frame sits 368px left of the visible frame.
const X = -368;
const INK = "#241b19";

const Grid: React.FC<{ t: number }> = ({ t }) => (
  <div style={{ position: "absolute", left: 350 + X, top: 0, width: 1730, height: 939, overflow: "hidden" }}>
    {Array.from({ length: 56 }).map((_, k) => {
      const p = tw(t, 0.02 * k * 0.6, 0.02 * k * 0.6 + 0.9, 0, 1, E.out);
      return (
        <div
          key={`v${k}`}
          style={{
            position: "absolute",
            left: -2 + 31.15 * k,
            top: 0,
            width: k % 5 === 0 ? 2.6 : 1.7,
            height: 939,
            background: "#398e72",
            opacity: 0.56,
            transformOrigin: "50% 50%",
            transform: `scaleY(${p})`,
          }}
        />
      );
    })}
    {Array.from({ length: 31 }).map((_, k) => {
      const p = tw(t, 0.15 + 0.02 * k, 0.15 + 0.02 * k + 0.9, 0, 1, E.out);
      return (
        <div
          key={`h${k}`}
          style={{
            position: "absolute",
            left: 0,
            top: 16 + 31.25 * k,
            width: 1730,
            height: k % 5 === 0 ? 2.6 : 1.7,
            background: "#398e72",
            opacity: 0.56,
            transformOrigin: "50% 50%",
            transform: `scaleX(${p})`,
          }}
        />
      );
    })}
  </div>
);

const Word: React.FC<{ t: number; at: number; style: React.CSSProperties; children: React.ReactNode }> = ({ t, at, style, children }) => {
  const p = tw(t, at, at + 0.7, 0, 1, E.out);
  return (
    <p
      style={{
        position: "absolute",
        margin: 0,
        fontFamily: F.serif,
        lineHeight: 1,
        color: INK,
        opacity: p,
        transform: `translate3d(0, ${(1 - p) * 18}px, 0)`,
        ...style,
      }}
    >
      {children}
    </p>
  );
};

const Pop: React.FC<{ t: number; at: number; style: React.CSSProperties; rot?: number; children: React.ReactNode }> = ({
  t,
  at,
  style,
  rot = 0,
  children,
}) => {
  const p = tw(t, at, at + 0.55, 0, 1, E.pop);
  return (
    <div style={{ position: "absolute", ...style, transform: `scale(${p}) rotate(${(1 - p) * rot}deg)`, opacity: Math.min(1, p * 2) }}>{children}</div>
  );
};

export const S7Report: React.FC = () => {
  const t = useTime();
  const paper = tw(t, 0.35, 1.75, 0, 1, E.out);
  const hl = tw(t, 2.15, 2.85, 0, 1, E.move);
  const clip = tw(t, 3.0, 3.6, 0, 1, E.out);
  const binder = tw(t, 3.2, 3.85, 0, 1, E.out);
  const tape = tw(t, 3.4, 3.95, 0, 1, E.out);
  const arrow = tw(t, 2.95, 3.4, 0, 1, E.move);
  const press = t >= 5.35 && t < 5.55 ? 0.95 : 1;
  const saved = tw(t, 5.5, 6.0, 0, 1, E.out);

  return (
    <Stage bg="#006047">
      <AbsoluteFill style={{ background: "#006047" }} />
      <Grid t={t} />
      <div
        style={{
          position: "absolute",
          left: 360 + X,
          top: 0,
          width: 1730,
          height: 939,
          background:
            "radial-gradient(ellipse 553.6px 657.3px at 847.7px 469.5px, rgba(0,79,70,.851) 0%, rgba(0,90,72,.6) 60%, rgba(0,61,43,.063) 100%)",
        }}
      />

      {/* Everything on the desk travels with the paper. */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "420px 520px",
          transform: `translate3d(0, ${(1 - paper) * 760}px, 0) rotate(${(1 - paper) * 7}deg)`,
        }}
      >
        <Pic src="paper-stack.svg" style={{ left: 567 + X - 1.98, top: 146 - 1.99, width: 582.98, height: 722 }} />
        <div style={{ position: "absolute", left: 684 + X, top: 285, width: 336, height: 314, clipPath: `inset(0 ${(1 - hl) * 100}% 0 0)` }}>
          <Pic src="highlights.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
        </div>
        <Word t={t} at={1.45} style={{ left: 752 + X, top: 269, fontSize: 106, width: 210 }}>
          Every
        </Word>
        <Word t={t} at={1.6} style={{ left: 690 + X, top: 337, fontSize: 109, width: 210 }}>
          note,
        </Word>
        <Word t={t} at={1.75} style={{ left: 753 + X, top: 421, fontSize: 106, width: 167 }}>
          one
        </Word>
        <Word t={t} at={1.9} style={{ left: 690 + X, top: 499, fontSize: 104, width: 230 }}>
          PDF.
        </Word>
        <Word t={t} at={2.4} style={{ left: 835 + X - 160, top: 600, fontSize: 27, width: 320, textAlign: "center" }}>
          Screenshots, devices, who said what.
        </Word>

        <Pop t={t} at={2.6} rot={-25} style={{ left: 681 + X, top: 449, width: 62, height: 69 }}>
          <Pic src="bookmark.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
        </Pop>
        <Pop t={t} at={2.75} rot={30} style={{ left: 914 + X, top: 367, width: 75.079, height: 69.768 }}>
          <div style={{ position: "absolute", left: 6.5, top: 7.9, width: 62, height: 54, transform: "rotate(-17deg)" }}>
            <Pic src="folder.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
          </div>
        </Pop>
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${(1 - arrow) * 100}% 0 0)` }}>
          <Pic src="hand-arrow.svg" style={{ left: 930 + X + 7, top: 461 + 11, width: 16.33, height: 15.4 }} />
          <Pic src="arrowhead.svg" style={{ left: 956 + X - 0.52, top: 486 - 0.39, width: 10.44, height: 9.85 }} />
        </div>

        <div style={{ position: "absolute", inset: 0, transform: `scale(${press})`, transformOrigin: `${835 + X}px 702px` }}>
          <div style={{ position: "absolute", left: 736 + X, top: 680, width: 198, height: 45, transformOrigin: "0 50%", transform: `scaleX(${tape})`, opacity: tape }}>
            <Pic src="tape.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
          </div>
          <p
            style={{
              position: "absolute",
              margin: 0,
              left: 782 + X,
              top: 687,
              width: 160,
              fontFamily: F.serif,
              fontSize: 26,
              lineHeight: 1,
              color: INK,
              opacity: tw(t, 3.75, 4.2),
            }}
          >
            Save as PDF {saved > 0.5 ? "✓" : "↓"}
          </p>
        </div>

        <div style={{ position: "absolute", inset: 0, transform: `translate3d(0, ${(1 - clip) * -70}px, 0)`, opacity: clip }}>
          <Pic src="clip-shadow.svg" style={{ left: 651 + X - 2.52, top: 162 - 1.49, width: 58.02, height: 113 }} />
          <Pic src="clip-wire.svg" style={{ left: 652 + X - 0.56, top: 161 - 0.55, width: 52.1, height: 107.1 }} />
        </div>
        <div style={{ position: "absolute", inset: 0, transform: `translate3d(${(1 - binder) * 90}px, 0, 0)`, opacity: binder }}>
          <Pic src="binder.svg" style={{ left: 1040 + X - 1, top: 453, width: 112, height: 104 }} />
        </div>
      </div>

      <div style={{ position: "absolute", left: 878, top: 344, width: 720, fontFamily: F.gflex, fontWeight: 700, fontSize: 94, letterSpacing: -1.88, color: "#fff" }}>
        {["Hand over the", "whole review in", "one file."].map((l, i) => {
          const p = tw(t, 0.9 + i * 0.12, 1.8 + i * 0.12, 0, 1, E.out);
          return (
            <div key={l} style={{ overflow: "hidden", height: 86.48, paddingBottom: 6, marginBottom: -6 }}>
              <div style={{ lineHeight: "86.48px", whiteSpace: "nowrap", transform: `translate3d(0, ${(1 - p) * 110}%, 0)` }}>{l}</div>
            </div>
          );
        })}
      </div>

      <Cursor
        from={4.4}
        clicks={[5.45]}
        path={[
          [4.4, 760, 900],
          [5.3, 470, 706],
          [S7_LEN, 476, 712],
        ]}
      />
    </Stage>
  );
};
