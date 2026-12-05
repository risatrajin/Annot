import React from "react";
import { loadFont as loadAnton } from "@remotion/google-fonts/Anton";
import { loadFont as loadJakarta } from "@remotion/google-fonts/PlusJakartaSans";
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Pointer, ease, useSpring, useT } from "./parts";

// Figma: Project / node 139:131 — a 1280×800 frame, animated here the way
// Grammarly's product films move: the screen floats on a warm ground, the
// camera pushes into whatever is being touched and pulls back out for the
// result, and every piece of UI arrives on a spring.

const { fontFamily: ANTON } = loadAnton("normal", { weights: ["400"], subsets: ["latin"] });
const { fontFamily: JAKARTA } = loadJakarta("normal", {
  weights: ["400", "500", "600"],
  subsets: ["latin"],
});

const FW = 1280;
const FH = 800;
const fig = (name: string) => staticFile(`figma/${name}`);

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// Camera keyframes: [frame, scale, focusX, focusY] in design pixels.
const CAMERA: [number, number, number, number][] = [
  [0, 1.08, 640, 400],
  [56, 1.2, 640, 400],
  [100, 2.05, 330, 330],
  [116, 2.05, 330, 330],
  [150, 2.0, 470, 500],
  [214, 2.0, 470, 520],
  [256, 1.2, 640, 400],
  [300, 1.2, 640, 400],
  [348, 1.85, 1096, 290],
  [400, 1.9, 1096, 300],
];

const cam = (f: number) => {
  const pick = (i: 1 | 2 | 3) =>
    interpolate(
      f,
      CAMERA.map((k) => k[0]),
      CAMERA.map((k) => k[i]),
      { ...clamp, easing: ease },
    );
  const s = pick(1);
  return { s, x: hold(pick(2), s, 960, FW), y: hold(pick(3), s, 540, FH) };
};

// Once the frame is larger than the screen, never let the camera show past
// its edge: a zoomed shot that reveals the ground behind the card reads as a
// mistake rather than as a move. Below that size the card floats, centred.
function hold(v: number, s: number, half: number, size: number) {
  const lo = half / s;
  const hi = size - half / s;
  const kept = lo <= hi ? Math.min(hi, Math.max(lo, v)) : size / 2;
  const t = interpolate(s * size, [size * 1.2, half * 2], [0, 1], clamp);
  return v + (kept - v) * t;
}

// Cursor keyframes in design pixels.
const CURSOR: [number, number, number][] = [
  [54, 760, 700],
  [92, 300, 300],
  [104, 330, 420],
  [112, 352, 486],
  [196, 360, 500],
  [214, 640, 636],
  [232, 640, 636],
  [290, 820, 600],
  [330, 1110, 150],
  [400, 1120, 156],
];

const cursorAt = (f: number) => {
  const pick = (i: 1 | 2) =>
    interpolate(
      f,
      CURSOR.map((k) => k[0]),
      CURSOR.map((k) => k[i]),
      { ...clamp, easing: ease },
    );
  return { x: pick(1), y: pick(2) };
};

const HEADLINE = ["click", "anything.", "leave a", "note"];
const NOTE = "Reads well, but the full stops feel heavy at this size. Try without.";

const ROWS = [
  { n: "01", icon: "bug-01", device: "Desktop", date: "20 Jun, 2026", title: "Full stops feel heavy at this size. Try without" },
  { n: "02", icon: "ai-paintbrush", device: "Desktop", date: "20 Jun, 2026", title: "Headline sits on her face at 1440 wide" },
  { n: "03", icon: "edit-01", device: "iPhone 16 Pro", date: "21 Jun, 2026", title: "Headline shrinks to 28px, loses the poster feel" },
  { n: "04", icon: "cursor-info-02", device: "iPhone 17 Pro", date: "21 Jun, 2026", title: "Is this a hero or a link? Nothing happens on tap" },
  { n: "05", icon: "flame", device: "iPhone 17 Pro", date: "22 Jun, 2026", title: "Hero image takes 3s on 4G, text shows first on nothing" },
];

const Svg: React.FC<{ name: string; size: number; style?: React.CSSProperties }> = ({ name, size, style }) => (
  <Img src={fig(`${name}.svg`)} style={{ width: size, height: size, display: "block", flex: "none", ...style }} />
);

/** One line of the headline, rising out of a mask. */
const Line: React.FC<{ text: string; at: number }> = ({ text, at }) => {
  const t = useT(at, 22);
  return (
    <div style={{ overflow: "hidden", height: 94, marginBottom: 0 }}>
      <div style={{ transform: `translateY(${(1 - t) * 100}%)`, lineHeight: "94px", whiteSpace: "nowrap" }}>
        {text}
      </div>
    </div>
  );
};

const Selection: React.FC = () => {
  const f = useCurrentFrame();
  const draw = useT(82, 16);
  const dots = useSpring(92, 12);
  const label = useSpring(96, 13);
  if (f < 82) return null;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 153.4,
          top: 160.4,
          width: 345 * draw,
          height: 376.5 * draw,
          border: "0.9px solid #fff",
          borderRadius: "0 2.7px 2.7px 2.7px",
        }}
      />
      {[
        [494.47, 157],
        [150, 533.5],
        [150, 157],
      ].map(([x, y]) => (
        <Svg
          key={`${x}-${y}`}
          name="dot"
          size={6.85}
          style={{ position: "absolute", left: x, top: y, transform: `scale(${dots})` }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 150,
          top: 120,
          background: "#0e0f0c",
          borderRadius: 8,
          padding: "6px 10px",
          fontSize: 12,
          color: "#fff",
          whiteSpace: "nowrap",
          transformOrigin: "0 100%",
          transform: `translateY(${(1 - label) * 8}px) scale(${0.85 + label * 0.15})`,
          opacity: Math.min(1, label * 1.6),
        }}
      >
        h1 · Hero headline · 541 × 183
      </div>
    </>
  );
};

const Marker: React.FC = () => {
  const s = useSpring(114, 10);
  const f = useCurrentFrame();
  if (f < 114) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 347,
        top: 471,
        width: 39,
        boxSizing: "border-box",
        padding: 10,
        borderRadius: 40,
        border: "2px solid #fff",
        background: "#fff200",
        color: "#000",
        fontSize: 13,
        fontWeight: 600,
        transform: `translateY(${(1 - s) * -24}px) scale(${0.3 + s * 0.7})`,
        opacity: Math.min(1, s * 2),
        zIndex: 3,
      }}
    >
      01
    </div>
  );
};

const Composer: React.FC = () => {
  const f = useCurrentFrame();
  const s = useSpring(118, 15);
  const label = useT(130, 10);
  if (f < 118) return null;
  const n = Math.max(0, Math.min(NOTE.length, Math.floor((f - 136) * 1.15)));
  const typing = f >= 136 && n < NOTE.length;
  const press = f >= 222 && f < 228;
  return (
    <div
      style={{
        position: "absolute",
        left: 366,
        top: 492,
        width: 320,
        paddingTop: 2,
        borderRadius: 10,
        overflow: "hidden",
        background: "rgba(0,0,0,0.25)",
        backdropFilter: "blur(18px)",
        WebkitBackdropFilter: "blur(18px)",
        transformOrigin: "0 0",
        transform: `scale(${0.5 + s * 0.5})`,
        opacity: Math.min(1, s * 1.8),
        zIndex: 2,
      }}
    >
      <div style={{ position: "relative", padding: "10px 0", display: "flex", justifyContent: "center" }}>
        <div style={{ width: 36, height: 3, borderRadius: 40, background: "#fff" }} />
        <Svg name="x-composer" size={20} style={{ position: "absolute", left: 292, top: 7 }} />
      </div>
      <div style={{ height: 22, padding: "3px 16px 0", boxSizing: "border-box" }}>
        <span style={{ fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,0.8)", opacity: label }}>#Copy</span>
      </div>
      <div
        style={{
          height: 71,
          padding: "3px 16px 0",
          boxSizing: "border-box",
          fontSize: 17,
          lineHeight: "24px",
          color: "#fff",
        }}
      >
        {NOTE.slice(0, n)}
        {typing || (f >= 120 && f < 136) ? (
          <span style={{ opacity: Math.floor(f / 7) % 2 ? 0 : 1, fontWeight: 300 }}>|</span>
        ) : null}
      </div>
      <Img src={fig("hairline.svg")} style={{ width: "100%", height: 3, display: "block" }} />
      <div style={{ display: "flex", alignItems: "center", padding: "12px 10px" }}>
        <div style={{ flex: 1, display: "flex", gap: 4 }}>
          {["label-important", "flag-02", "mic-01"].map((i) => (
            <div key={i} style={{ width: 32, height: 32, display: "grid", placeItems: "center" }}>
              <Svg name={i} size={20} />
            </div>
          ))}
        </div>
        <div
          style={{
            width: 102,
            height: 29,
            borderRadius: 40,
            background: "#fff",
            display: "grid",
            placeItems: "center",
            fontSize: 13,
            fontWeight: 600,
            color: "#000",
            transform: `scale(${press ? 0.94 : 1})`,
          }}
        >
          Add to list
        </div>
      </div>
    </div>
  );
};

const Bar: React.FC<{ count: number }> = ({ count }) => {
  const s = useSpring(30, 16);
  return (
    <div
      style={{
        position: "absolute",
        left: 204,
        top: 756.08,
        width: 446,
        display: "flex",
        alignItems: "flex-end",
        transform: `translateY(${(1 - s) * 60}px)`,
      }}
    >
      <Img src={fig("tail-l.svg")} style={{ width: 11.18, height: 13.28, display: "block" }} />
      <div
        style={{
          width: 422.35,
          boxSizing: "border-box",
          background: "#fff",
          borderRadius: "15.2px 15.2px 0 0",
          padding: "10.14px 16.89px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
        }}
      >
        <Img
          src={fig("ellipse2.svg")}
          style={{ position: "absolute", left: 304.94, top: "50%", width: 32.1, height: 32.1, transform: "translateY(-50%)" }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: 8.45, fontSize: 11.83 }}>
          <span style={{ color: "rgba(0,0,0,0.4)" }}>Browse</span>
          <div style={{ position: "relative", width: 43.08, height: 23.65 }}>
            <div
              style={{
                position: "absolute",
                left: 6,
                top: 4.2,
                width: 29.56,
                height: 15.2,
                borderRadius: 35,
                background: "#d4d4d4",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 15.1,
                top: 4.2,
                width: 23.65,
                height: 15.2,
                borderRadius: 84,
                background: "#585d61",
                boxShadow: "0 0.7px 1.6px rgba(0,0,0,.45)",
              }}
            />
            <div
              style={{ position: "absolute", left: 26, top: 8.45, width: 1.69, height: 6.76, borderRadius: 17, background: "#fff" }}
            />
          </div>
          <span style={{ color: "#000" }}>Notes{count ? ` (${count})` : ""}</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16.89, position: "relative" }}>
          {["modern-tv", "smart-phone-02", "setting-07", "x-bar"].map((i) => (
            <Svg key={i} name={i} size={20.27} />
          ))}
        </div>
      </div>
      <Img src={fig("tail-r.svg")} style={{ width: 11.18, height: 13.28, display: "block", transform: "scaleX(-1)" }} />
    </div>
  );
};

const Row: React.FC<{ r: (typeof ROWS)[number]; at: number; hover: boolean }> = ({ r, at, hover }) => {
  const s = useSpring(at, 15);
  return (
    <div
      style={{
        display: "flex",
        gap: 6,
        alignItems: "stretch",
        opacity: Math.min(1, s * 1.5),
        transform: `translateX(${(1 - s) * 40}px)`,
      }}
    >
      <div
        style={{
          background: "#f6f6f6",
          borderRadius: 46,
          padding: "0 4px",
          display: "flex",
          alignItems: "center",
        }}
      >
        <Svg name={r.icon} size={20} />
      </div>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          gap: 14,
          alignItems: "center",
          padding: "12px 12px 14px 16px",
          borderRadius: 6,
          background: hover ? "#f6f6f6" : "#fff",
        }}
      >
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", gap: 7, alignItems: "center", fontSize: 11, textTransform: "uppercase" }}>
            <span style={{ fontWeight: 600, color: "#000" }}>{r.n}</span>
            <Svg name="ellipse5" size={4} />
            <span style={{ color: "rgba(0,0,0,0.4)", whiteSpace: "nowrap" }}>{r.device}</span>
            <Svg name="ellipse5" size={4} />
            <span style={{ color: "rgba(0,0,0,0.4)", whiteSpace: "nowrap" }}>{r.date}</span>
          </div>
          <div style={{ fontSize: 14, fontWeight: 500, color: "#000" }}>{r.title}</div>
        </div>
        <div style={{ width: 18, height: 18, boxSizing: "border-box", border: "1.5px solid #cfcfcf", borderRadius: 5, flex: "none" }} />
      </div>
    </div>
  );
};

const Connector: React.FC<{ at: number }> = ({ at }) => {
  const t = useT(at, 10);
  return (
    <div style={{ height: 20, width: 28, display: "flex", justifyContent: "center" }}>
      <div style={{ width: 4, height: `${t * 100}%`, background: "#f6f6f6" }} />
    </div>
  );
};

const Panel: React.FC<{ rowsAt: number }> = ({ rowsAt }) => {
  const f = useCurrentFrame();
  const s = useSpring(rowsAt - 18, 17);
  const foot = useSpring(rowsAt + 36, 15);
  if (f < rowsAt - 18) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 921,
        top: 9,
        width: 350,
        height: 783,
        boxSizing: "border-box",
        padding: "20px 8px 8px",
        borderRadius: 18,
        overflow: "hidden",
        background: "rgba(255,255,255,0.1)",
        backdropFilter: "blur(22px)",
        WebkitBackdropFilter: "blur(22px)",
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,.28)",
        display: "flex",
        flexDirection: "column",
        gap: 14,
        transform: `translateX(${(1 - s) * 380}px)`,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 18, padding: "0 12px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 24, fontWeight: 600, color: "#fff", letterSpacing: -1.2, lineHeight: "18px" }}>Notes</span>
          <div style={{ display: "flex", gap: 14 }}>
            {["history", "eye-closed", "x-panel"].map((i) => (
              <Svg key={i} name={i} size={20} />
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 5 }}>
          <div
            style={{
              flex: 1,
              background: "#fff",
              borderRadius: 50,
              padding: "12px 16px",
              fontSize: 14,
              letterSpacing: -0.56,
              color: "rgba(0,0,0,0.4)",
              lineHeight: "14px",
            }}
          >
            Search notes
          </div>
          <div style={{ width: 36, background: "#fff", borderRadius: 50, display: "grid", placeItems: "center" }}>
            <Svg name="filter-vertical" size={20} />
          </div>
        </div>
      </div>
      <div
        style={{
          flex: 1,
          background: "#fff",
          borderRadius: 10,
          padding: 12,
          display: "flex",
          flexDirection: "column",
          gap: 20,
          overflow: "hidden",
        }}
      >
        <div style={{ height: 538, display: "flex", flexDirection: "column" }}>
          {ROWS.map((r, i) => (
            <React.Fragment key={r.n}>
              {i ? <Connector at={rowsAt + i * 6 - 2} /> : null}
              <Row r={r} at={rowsAt + i * 6} hover={i === 0 && f >= 330} />
            </React.Fragment>
          ))}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            alignItems: "center",
            opacity: foot,
            transform: `translateY(${(1 - foot) * 20}px)`,
          }}
        >
          <div
            style={{
              width: "100%",
              background: "#191919",
              borderRadius: 48,
              padding: "20px 16px",
              boxSizing: "border-box",
              textAlign: "center",
              fontSize: 14,
              fontWeight: 500,
              letterSpacing: -0.28,
              color: "#fff",
              lineHeight: "14px",
            }}
          >
            Report with screenshot
          </div>
          <span style={{ fontSize: 13, fontWeight: 500, color: "#7f7f7f", letterSpacing: -0.26 }}>Clear List</span>
        </div>
      </div>
    </div>
  );
};

export const Hero: React.FC = () => {
  const f = useCurrentFrame();
  const c = cam(f);
  const p = cursorAt(f);
  const enter = useSpring(0, 18);
  const leave = useT(404, 16);
  const rowsAt = 246;
  const count = f < rowsAt ? 0 : Math.min(5, 1 + Math.floor((f - rowsAt) / 6));
  const press = (f >= 110 && f < 116) || (f >= 222 && f < 228) ? 1 : 0;
  // A slow push on the photograph underneath everything, the way a live-action plate drifts.
  const plate = interpolate(f, [0, 420], [1.1, 1.0], clamp);
  // The card's corners and shadow fade as the camera leaves the full view.
  const framed = interpolate(c.s, [1.2, 1.6], [1, 0], clamp);

  return (
    <AbsoluteFill style={{ background: "#f9f3eb", overflow: "hidden", opacity: 1 - leave }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: FW,
          height: FH,
          transformOrigin: "0 0",
          transform: `translate(${960 - c.x * c.s}px, ${540 - c.y * c.s}px) scale(${c.s * (0.94 + enter * 0.06)})`,
          fontFamily: JAKARTA,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: 22 * framed + 2,
            overflow: "hidden",
            background: "#f9f3eb",
            boxShadow: `0 ${40 * framed}px ${120 * framed}px rgba(60,40,20,${0.28 * framed})`,
            opacity: Math.min(1, enter * 1.4),
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -21,
              top: 0,
              width: 1401,
              height: FH,
              transform: `scale(${plate})`,
              transformOrigin: "55% 40%",
            }}
          >
            <Img src={fig("image31.png")} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>

          <div
            style={{
              position: "absolute",
              left: 160.6,
              top: 158,
              fontFamily: ANTON,
              fontSize: 96,
              letterSpacing: -3.84,
              textTransform: "uppercase",
              color: "#fff",
            }}
          >
            {HEADLINE.map((l, i) => (
              <Line key={l} text={l} at={12 + i * 7} />
            ))}
          </div>

          <Selection />
          <Composer />
          <Marker />
          <Panel rowsAt={rowsAt} />
          <Bar count={count} />
          {f >= 54 ? <Pointer x={p.x} y={p.y} press={press} size={22} /> : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
