import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";
import { Cursor, E, F, Rise, Typed, keys, tw, useTime } from "./kit";

// Figma 190:1038 (the same layout as 139:131, at 1499 wide): click anything,
// leave a note. Laid out in the 1280×800 coordinates of 139:131 and scaled to
// fill the height; the photograph is widened so the frame is full bleed.
//
// The camera moves twice, slowly, and never further than 14%: in to the
// headline while the note is written, and back out for the list.

export const S4_LEN = 12.4;

const fig = (n: string) => staticFile(`figma/${n}`);
const SCALE = 1080 / 800;
const OFFSET_X = (1920 - 1280 * SCALE) / 2;

const T = {
  bar: 0.9,
  enter: 1.5,
  hover: 2.55,
  click: 4.1,
  composer: 4.25,
  type: 5.15,
  add: 8.75,
  panel: 9.0,
  rows: 9.45,
};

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

const Selection: React.FC<{ t: number }> = ({ t }) => {
  const draw = tw(t, T.hover, T.hover + 0.55, 0, 1, E.out);
  const dots = tw(t, T.hover + 0.35, T.hover + 0.75, 0, 1, E.pop);
  const label = tw(t, T.hover + 0.45, T.hover + 0.95, 0, 1, E.out);
  if (t < T.hover) return null;
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 153.4,
          top: 160.4,
          width: 345,
          height: 376.5,
          border: "1px solid #fff",
          borderRadius: "0 2.7px 2.7px 2.7px",
          clipPath: `inset(0 ${(1 - draw) * 100}% ${(1 - draw) * 100}% 0)`,
          background: `rgba(255,255,255,${0.06 * draw})`,
        }}
      />
      {[
        [494.47, 157],
        [150, 533.5],
        [150, 157],
      ].map(([x, y]) => (
        <Svg key={`${x}-${y}`} name="dot" size={6.85} style={{ position: "absolute", left: x, top: y, transform: `scale(${dots})` }} />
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
          transform: `translate3d(0, ${(1 - label) * 8}px, 0)`,
          opacity: label,
        }}
      >
        h1 · Hero headline · 541 × 183
      </div>
    </>
  );
};

const Marker: React.FC<{ t: number }> = ({ t }) => {
  const p = tw(t, T.click + 0.05, T.click + 0.5, 0, 1, E.pop);
  if (t < T.click) return null;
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
        transform: `scale(${p})`,
        zIndex: 3,
      }}
    >
      01
    </div>
  );
};

const Composer: React.FC<{ t: number }> = ({ t }) => {
  const p = tw(t, T.composer, T.composer + 0.7, 0, 1, E.out);
  const label = tw(t, T.composer + 0.6, T.composer + 1.0);
  const press = t >= T.add - 0.06 && t < T.add + 0.14;
  if (t < T.composer) return null;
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
        transform: `scale(${0.86 + p * 0.14}) translate3d(0, ${(1 - p) * -10}px, 0)`,
        opacity: p,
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
      <div style={{ height: 71, padding: "3px 16px 0", boxSizing: "border-box", fontSize: 17, lineHeight: "24px", color: "#fff" }}>
        <Typed text={NOTE} at={T.type} cps={26} caretColor="#fff" />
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

const Bar: React.FC<{ t: number; count: number }> = ({ t, count }) => {
  const p = tw(t, T.bar, T.bar + 0.8, 0, 1, E.out);
  return (
    <div
      style={{
        position: "absolute",
        left: 204,
        top: 756.08,
        width: 446,
        display: "flex",
        alignItems: "flex-end",
        transform: `translate3d(0, ${(1 - p) * 60}px, 0)`,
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
            <div style={{ position: "absolute", left: 6, top: 4.2, width: 29.56, height: 15.2, borderRadius: 35, background: "#d4d4d4" }} />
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
            <div style={{ position: "absolute", left: 26, top: 8.45, width: 1.69, height: 6.76, borderRadius: 17, background: "#fff" }} />
          </div>
          <span style={{ color: "#000", minWidth: 58 }}>Notes{count ? ` (${count})` : ""}</span>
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

const Row: React.FC<{ r: (typeof ROWS)[number]; at: number; hover: number; t: number }> = ({ r, at, hover, t }) => {
  const p = tw(t, at, at + 0.7, 0, 1, E.out);
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "stretch", opacity: p, transform: `translate3d(${(1 - p) * 28}px,0,0)` }}>
      <div style={{ background: "#f6f6f6", borderRadius: 46, padding: "0 4px", display: "flex", alignItems: "center" }}>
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
          background: `rgba(246,246,246,${hover})`,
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

const Panel: React.FC<{ t: number }> = ({ t }) => {
  const p = tw(t, T.panel, T.panel + 0.95, 0, 1, E.out);
  const foot = tw(t, T.rows + 0.55, T.rows + 1.2, 0, 1, E.out);
  const hover = tw(t, 11.2, 11.45, 0, 1, E.soft);
  if (t < T.panel) return null;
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
        transform: `translate3d(${(1 - p) * 390}px,0,0)`,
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
      <div style={{ flex: 1, background: "#fff", borderRadius: 10, padding: 12, display: "flex", flexDirection: "column", gap: 20, overflow: "hidden" }}>
        <div style={{ height: 538, display: "flex", flexDirection: "column" }}>
          {ROWS.map((r, i) => {
            const at = T.rows + i * 0.09;
            const c = tw(t, at - 0.05, at + 0.35);
            return (
              <React.Fragment key={r.n}>
                {i ? (
                  <div style={{ height: 20, width: 28, display: "flex", justifyContent: "center" }}>
                    <div style={{ width: 4, height: `${c * 100}%`, background: "#f6f6f6" }} />
                  </div>
                ) : null}
                <Row r={r} at={at} hover={i === 0 ? hover : 0} t={t} />
              </React.Fragment>
            );
          })}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", opacity: foot, transform: `translate3d(0, ${(1 - foot) * 16}px, 0)` }}>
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

export const S4Hero: React.FC = () => {
  const t = useTime();
  // In to the headline while the note is written; out again for the list.
  const s = keys(t, [
    [2.1, 1],
    [3.8, 1.14],
    [8.7, 1.14],
    [10.3, 1],
  ]);
  const fx = keys(t, [
    [2.1, 640],
    [3.8, 430],
    [8.7, 430],
    [10.3, 640],
  ]);
  const fy = keys(t, [
    [2.1, 400],
    [3.8, 420],
    [8.7, 420],
    [10.3, 400],
  ]);
  const plate = tw(t, 0, S4_LEN, 1.07, 1.0, E.soft);
  const count = t < T.rows ? 0 : Math.min(5, 1 + Math.floor((t - T.rows) / 0.09));

  return (
    <AbsoluteFill style={{ background: "#2a1d16", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1280,
          height: 800,
          transformOrigin: "0 0",
          transform: `translate3d(${OFFSET_X}px, 0, 0) scale(${SCALE})`,
          fontFamily: F.jakarta,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            transformOrigin: "0 0",
            transform: `translate3d(${fx}px, ${fy}px, 0) scale(${s}) translate3d(${-fx}px, ${-fy}px, 0)`,
          }}
        >
          <div
            style={{
              position: "absolute",
              left: -75,
              top: -16,
              width: 1455,
              height: 832,
              transform: `scale(${plate})`,
              transformOrigin: "55% 40%",
            }}
          >
            <Img src={fig("image31.png")} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          </div>

          <div
            style={{
              position: "absolute",
              left: 160.6,
              top: 158,
              fontFamily: F.anton,
              fontSize: 96,
              letterSpacing: -3.84,
              textTransform: "uppercase",
              color: "#fff",
            }}
          >
            {["click", "anything.", "leave a", "note"].map((l, i) => (
              <Rise key={l} at={0.25 + i * 0.12} lh={94}>
                {l}
              </Rise>
            ))}
          </div>

          <Selection t={t} />
          <Composer t={t} />
          <Marker t={t} />
          <Panel t={t} />
          <Bar t={t} count={count} />
          <Cursor
            from={T.enter}
            size={22}
            clicks={[T.click, T.add]}
            path={[
              [T.enter, 820, 720],
              [T.hover, 330, 300],
              [T.click - 0.15, 352, 486],
              [T.click + 0.25, 352, 486],
              [T.click + 1.0, 318, 590],
              [7.9, 318, 590],
              [T.add - 0.2, 643, 637],
              [10.6, 820, 560],
              [11.3, 1110, 196],
              [S4_LEN, 1116, 200],
            ]}
          />
        </div>
      </div>
    </AbsoluteFill>
  );
};
