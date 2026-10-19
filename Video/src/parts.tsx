import React from "react";
import { Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { C, EASE, FONT } from "./theme";

export const ease = Easing.bezier(...EASE);

/** 0 → 1 over [from, from + dur] on the overlay's curve. */
export const useT = (from: number, dur: number) => {
  const f = useCurrentFrame();
  return interpolate(f, [from, from + dur], [0, 1], {
    easing: ease,
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
};

export const useSpring = (from: number, damping = 14) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({ frame: f - from, fps, config: { damping, mass: 0.7 } });
};

export const Icon: React.FC<{ name: string; size?: number; color?: string; style?: React.CSSProperties }> = ({
  name,
  size = 24,
  color = C.primary,
  style,
}) => (
  <div
    style={{
      width: size,
      height: size,
      backgroundColor: color,
      WebkitMaskImage: `url(${staticFile(`icons/${name}.svg`)})`,
      WebkitMaskSize: "contain",
      WebkitMaskRepeat: "no-repeat",
      WebkitMaskPosition: "center",
      flex: "none",
      ...style,
    }}
  />
);

export const Logo: React.FC<{ height: number; dark?: boolean; style?: React.CSSProperties }> = ({
  height,
  dark,
  style,
}) => (
  <Img
    src={staticFile("logo.svg")}
    style={{ height, filter: dark ? "invert(1)" : undefined, ...style }}
  />
);

/** Words that type themselves in, with a caret while they do. */
export const Typed: React.FC<{ text: string; from: number; cps?: number; caret?: boolean }> = ({
  text,
  from,
  cps = 1.4,
  caret = true,
}) => {
  const f = useCurrentFrame();
  const n = Math.max(0, Math.min(text.length, Math.floor((f - from) * cps)));
  const typing = f >= from && n < text.length + 8;
  return (
    <>
      {text.slice(0, n)}
      {caret && typing ? (
        <span style={{ opacity: Math.floor(f / 8) % 2 ? 0 : 1, fontWeight: 300 }}>|</span>
      ) : null}
    </>
  );
};

/** The pointer, drawn the way the overlay's own crosshair-free arrow reads. */
export const Pointer: React.FC<{ x: number; y: number; press?: number; size?: number }> = ({
  x,
  y,
  press = 0,
  size = 34,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    style={{
      position: "absolute",
      left: x,
      top: y,
      transform: `scale(${1 - press * 0.12})`,
      transformOrigin: "0 0",
      filter: "drop-shadow(0 4px 8px rgba(0,0,0,.25))",
      zIndex: 50,
    }}
  >
    <path
      d="M4 3l15 7.5-6.5 1.8L9.8 19z"
      fill={C.primary}
      stroke="#fff"
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  </svg>
);

export const Pill: React.FC<{ children: React.ReactNode; style?: React.CSSProperties }> = ({ children, style }) => (
  <div
    style={{
      display: "inline-flex",
      alignItems: "center",
      gap: 10,
      height: 52,
      padding: "0 26px",
      borderRadius: 999,
      background: C.primary,
      color: "#fff",
      fontFamily: FONT,
      fontWeight: 500,
      fontSize: 20,
      boxShadow: "0 0 0 1px rgba(255,255,255,.14)",
      ...style,
    }}
  >
    {children}
  </div>
);

export const Caption: React.FC<{ kicker: string; title: string; from: number; dark?: boolean }> = ({
  kicker,
  title,
  from,
  dark,
}) => {
  const t = useT(from, 18);
  return (
    <div
      style={{
        position: "absolute",
        left: 120,
        top: 96,
        fontFamily: FONT,
        opacity: t,
        transform: `translateY(${(1 - t) * 18}px)`,
      }}
    >
      <div
        style={{
          fontSize: 18,
          fontWeight: 600,
          letterSpacing: 2.4,
          textTransform: "uppercase",
          color: dark ? C.quiet : C.caption,
        }}
      >
        {kicker}
      </div>
      <div
        style={{
          marginTop: 10,
          fontSize: 54,
          fontWeight: 300,
          letterSpacing: -1.6,
          color: dark ? "#fff" : C.ink,
        }}
      >
        {title}
      </div>
    </div>
  );
};
