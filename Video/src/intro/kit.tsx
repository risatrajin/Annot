import React from "react";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadArimo } from "@remotion/google-fonts/Arimo";
import { loadFont as loadGoogleSans } from "@remotion/google-fonts/GoogleSans";
import { loadFont as loadGoogleSansFlex } from "@remotion/google-fonts/GoogleSansFlex";
import { loadFont as loadSerif } from "@remotion/google-fonts/InstrumentSerif";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

// Everything in the intro is timed in seconds and eased on curves that never
// overshoot, so nothing on screen ever moves back on itself. Overshoot is kept
// for small things being set down (a marker, a sticker) and never for the
// camera or for anything as big as a card: a screen that rocks is a screen
// that reads as shaking.

const latin = { subsets: ["latin" as const] };
export const F = {
  anton: loadAnton("normal", { weights: ["400"], ...latin }).fontFamily,
  arimo: loadArimo("normal", { weights: ["400"], ...latin }).fontFamily,
  gsans: loadGoogleSans("normal", { weights: ["400", "700"], ...latin }).fontFamily,
  gflex: loadGoogleSansFlex("normal", { weights: ["700"], ...latin }).fontFamily,
  serif: loadSerif("normal", { weights: ["400"], ...latin }).fontFamily,
  jakarta: loadJakarta("normal", { weights: ["400", "500", "600", "700"], ...latin }).fontFamily,
};

export const E = {
  /** Something travelling from one place to another. */
  move: Easing.bezier(0.65, 0, 0.35, 1),
  /** Something arriving: quick to start, a long settle. */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** Something leaving. */
  in: Easing.bezier(0.7, 0, 0.84, 0),
  /** A drift that should never be noticed starting or stopping. */
  soft: Easing.bezier(0.37, 0, 0.63, 1),
  /** A small thing set down with a little give. */
  pop: Easing.bezier(0.34, 1.36, 0.64, 1),
};

/** Seconds since the scene began. */
export const useTime = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
};

/** from → to between t0 and t1 seconds, clamped either side. */
export const tw = (t: number, t0: number, t1: number, from = 0, to = 1, ease = E.out) =>
  interpolate(t, [t0, t1], [from, to], {
    easing: ease,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

/** Piecewise path through [time, value] keys, eased between each pair. */
export const keys = (t: number, k: [number, number][], ease = E.move) => {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i][0]) return tw(t, k[i - 1][0], k[i][0], k[i - 1][1], k[i][1], ease);
  }
  return k[k.length - 1][1];
};

export const asset = (name: string) => staticFile(`intro/${name}`);

export const Pic: React.FC<{ src: string; style?: React.CSSProperties; fit?: "cover" | "contain" | "fill" }> = ({
  src,
  style,
  fit = "fill",
}) => (
  <Img
    src={src.startsWith("/") || src.startsWith("http") ? src : asset(src)}
    style={{ position: "absolute", display: "block", objectFit: fit, ...style }}
  />
);

/**
 * A Figma frame laid out in its own pixels and scaled to cover 1920×1080,
 * centred, so every coordinate in a scene is the one the design gives.
 */
export const Stage: React.FC<{ w?: number; h?: number; bg?: string; children: React.ReactNode }> = ({
  w = 1690,
  h = 937,
  bg = "#000",
  children,
}) => {
  const s = Math.max(1920 / w, 1080 / h);
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: w,
          height: h,
          transformOrigin: "0 0",
          transform: `translate3d(${(1920 - w * s) / 2}px, ${(1080 - h * s) / 2}px, 0) scale(${s})`,
        }}
      >
        {children}
      </div>
    </AbsoluteFill>
  );
};

/**
 * A background plate that drifts in slowly for the length of the scene. The
 * figure-ground split matters: the plate moves, the type does not, so nothing
 * that has to be read is ever being rescaled under the reader.
 */
export const Plate: React.FC<{
  src: string;
  len: number;
  box: { left: number; top: number; width: number; height: number };
  rotate?: boolean;
  from?: number;
  to?: number;
  origin?: string;
}> = ({ src, len, box, rotate, from = 1.06, to = 1, origin = "50% 50%" }) => {
  const t = useTime();
  const s = tw(t, 0, len, from, to, E.soft);
  return (
    <div
      style={{
        position: "absolute",
        ...box,
        overflow: "visible",
        transform: `translate3d(0,0,0) scale(${s})`,
        transformOrigin: origin,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {rotate ? (
        <div style={{ width: box.height, height: box.width, flex: "none", transform: "rotate(-90deg)", position: "relative" }}>
          <Pic src={src} fit="cover" style={{ inset: 0, width: "100%", height: "100%" }} />
        </div>
      ) : (
        <Pic src={src} fit="cover" style={{ inset: 0, width: "100%", height: "100%" }} />
      )}
    </div>
  );
};

/** One line of type rising out of its own mask. */
export const Rise: React.FC<{
  at: number;
  dur?: number;
  lh: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ at, dur = 0.9, lh, children, style }) => {
  const t = useTime();
  const p = tw(t, at, at + dur, 0, 1, E.out);
  return (
    <div style={{ overflow: "hidden", height: lh, paddingBottom: 0, ...style }}>
      <div
        style={{
          transform: `translate3d(0, ${(1 - p) * 105}%, 0)`,
          whiteSpace: "nowrap",
          lineHeight: `${lh}px`,
        }}
      >
        {children}
      </div>
    </div>
  );
};

/** Characters typed at a human pace, with a caret while it happens. */
export const Typed: React.FC<{ text: string; at: number; cps?: number; caret?: boolean; caretColor?: string }> = ({
  text,
  at,
  cps = 22,
  caret = true,
  caretColor = "currentColor",
}) => {
  const t = useTime();
  const n = Math.max(0, Math.min(text.length, Math.floor((t - at) * cps)));
  const done = n >= text.length;
  const showCaret = caret && t >= at - 0.4 && t < at + text.length / cps + 0.6;
  const blink = done || t < at ? Math.floor(t / 0.53) % 2 === 0 : true;
  return (
    <>
      {text.slice(0, n)}
      {showCaret ? (
        <span
          style={{
            display: "inline-block",
            width: 2,
            height: "1.05em",
            marginLeft: 1,
            verticalAlign: "-0.15em",
            background: caretColor,
            opacity: blink ? 1 : 0,
          }}
        />
      ) : null}
    </>
  );
};

/** A pointer that glides between stops, with a press and a ring for each click. */
export const Cursor: React.FC<{
  path: [number, number, number][];
  clicks?: number[];
  size?: number;
  from?: number;
}> = ({ path, clicks = [], size = 26, from }) => {
  const t = useTime();
  if (from !== undefined && t < from) return null;
  // Each leg bends a little, the way a hand moves a mouse, rather than
  // travelling on a ruler.
  let x = path[0][1];
  let y = path[0][2];
  for (let i = 1; i < path.length; i++) {
    const [t0, x0, y0] = path[i - 1];
    const [t1, x1, y1] = path[i];
    if (t >= t1) {
      x = x1;
      y = y1;
      continue;
    }
    if (t > t0) {
      const p = E.move((t - t0) / (t1 - t0));
      const bend = Math.sin(p * Math.PI) * Math.min(40, Math.hypot(x1 - x0, y1 - y0) * 0.08);
      const nx = -(y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1);
      const ny = (x1 - x0) / (Math.hypot(x1 - x0, y1 - y0) || 1);
      x = x0 + (x1 - x0) * p + nx * bend;
      y = y0 + (y1 - y0) * p + ny * bend;
    }
    break;
  }
  const appear = from !== undefined ? tw(t, from, from + 0.3) : 1;
  let press = 0;
  let ring = -1;
  for (const c of clicks) {
    if (t >= c - 0.08 && t < c + 0.16) press = Math.max(press, 1 - Math.abs(t - c) / 0.16);
    if (t >= c && t < c + 0.6) ring = (t - c) / 0.6;
  }
  return (
    <div style={{ position: "absolute", left: x, top: y, zIndex: 100, opacity: appear, pointerEvents: "none" }}>
      {ring >= 0 ? (
        <div
          style={{
            position: "absolute",
            left: -22,
            top: -22,
            width: 44,
            height: 44,
            borderRadius: 999,
            border: "2px solid rgba(255,255,255,.9)",
            transform: `scale(${0.3 + E.out(ring) * 0.9})`,
            opacity: 1 - ring,
          }}
        />
      ) : null}
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        style={{
          display: "block",
          transformOrigin: "3px 2px",
          transform: `scale(${1 - press * 0.14})`,
          filter: "drop-shadow(0 3px 6px rgba(0,0,0,.28))",
        }}
      >
        <path d="M3.5 2.2 L19.6 11.4 L12.4 13 L9.1 19.8 Z" fill="#111" stroke="#fff" strokeWidth={1.5} strokeLinejoin="round" />
      </svg>
    </div>
  );
};
