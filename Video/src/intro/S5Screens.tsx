import React from "react";
import { staticFile } from "remotion";
import { Cursor, E, F, Pic, Plate, Rise, Stage, Typed, tw, useTime } from "./kit";

// Figma 190:907 — "Catch what breaks on small screens." Five phones walk in
// from the right one after another, the strip keeps drifting the way a
// carousel does, and a note is written on the narrowest of them.

export const S5_LEN = 7.8;

type Phone = {
  name: string;
  size: string;
  w: number;
  bodyH: number;
  bodyR: number;
  sw: number;
  sh: number;
  sr: number;
  imgLeft: number;
  imgW: number;
  head: [number, number];
  status: [number, number];
  dot?: number;
  island?: number;
  home?: [number, number];
};

const PHONES: Phone[] = [
  { name: "Galaxy S24", size: "360 × 780", w: 283.111, bodyH: 589.121, bodyR: 44.236, sw: 262.294, sh: 568.304, sr: 33.828, imgLeft: -290.14, imgW: 995.243, head: [25.65, 324.18], status: [179.24, 14.32], dot: 124.64, home: [80.41, 552.69] },
  { name: "iPhone SE", size: "375 × 667", w: 294.04, bodyH: 506.79, bodyR: 28.623, sw: 273.223, sh: 485.973, sr: 18.215, imgLeft: -219.36, imgW: 851.06, head: [18.7, 260.07], status: [188.45, 15.61] },
  { name: "Galaxy S24 Ultra", size: "384 × 832", w: 300.598, bodyH: 627.008, bodyR: 44.236, sw: 279.781, sh: 606.191, sr: 33.828, imgLeft: -311.05, imgW: 1061.593, head: [18.7, 369.59], status: [195.01, 15.61], dot: 133.38, home: [89.15, 590.58] },
  { name: "iPhone 15", size: "393 × 852", w: 307.155, bodyH: 641.58, bodyR: 44.236, sw: 286.338, sh: 620.763, sr: 33.828, imgLeft: -335.83, imgW: 1087.112, head: [18.7, 377.6], status: [204.24, 15.61], island: 102.84, home: [92.43, 605.15] },
  { name: "iPhone 16 Pro", size: "402 × 874", w: 313.712, bodyH: 657.609, bodyR: 44.236, sw: 292.895, sh: 636.792, sr: 33.828, imgLeft: -336.44, imgW: 1115.183, head: [25.5, 390.96], status: [212.13, 15.61], island: 106.12, home: [95.71, 621.18] },
];

const GAP = 26.021;
const LABEL_H = 21;
const STRIP = { left: 668, top: 155 };

const PhoneView: React.FC<{ p: Phone; at: number }> = ({ p, at }) => {
  const t = useTime();
  const k = tw(t, at, at + 1.3, 0, 1, E.out);
  return (
    <div
      style={{
        width: p.w,
        flex: "none",
        display: "flex",
        flexDirection: "column",
        gap: GAP,
        transform: `translate3d(${(1 - k) * 280}px, 0, 0)`,
        opacity: Math.min(1, k * 1.5),
      }}
    >
      <div style={{ display: "flex", gap: 10.409, alignItems: "center", color: "#fff", whiteSpace: "nowrap", height: LABEL_H, fontFamily: F.jakarta }}>
        <span style={{ fontWeight: 700, fontSize: 16.914 }}>{p.name}</span>
        <span style={{ fontWeight: 400, fontSize: 15.613 }}>{p.size}</span>
      </div>
      <div
        style={{
          position: "relative",
          width: "100%",
          height: p.bodyH,
          boxSizing: "border-box",
          background: "#292928",
          border: "1.301px solid #4d4d4a",
          borderRadius: p.bodyR,
          overflow: "hidden",
        }}
      >
        <div style={{ position: "absolute", left: 9.11, top: 9.11, width: p.sw, height: p.sh, borderRadius: p.sr, overflow: "hidden", background: "#fff" }}>
          <Pic src={staticFile("figma/image31.png")} style={{ left: p.imgLeft, top: 0, width: p.imgW, height: p.sh }} />
          <div
            style={{
              position: "absolute",
              left: p.head[0],
              top: p.head[1],
              width: 193.66,
              fontFamily: F.anton,
              fontSize: 50.752,
              lineHeight: 0.97,
              color: "#fff",
              textTransform: "uppercase",
            }}
          >
            click anything.
            <br />
            leave a note.
          </div>
          <span style={{ position: "absolute", left: 23.42, top: 15.61, fontFamily: F.jakarta, fontWeight: 600, fontSize: 13.011, color: "#fff" }}>9:41</span>
          {p.dot !== undefined ? <Pic src="cam-dot.svg" style={{ left: p.dot, top: 13.01, width: 13.011, height: 13.011 }} /> : null}
          {p.island !== undefined ? (
            <div style={{ position: "absolute", left: p.island, top: 10.41, width: 80.666, height: 23.419, borderRadius: 11.71, background: "#000" }} />
          ) : null}
          {p.home ? (
            <div style={{ position: "absolute", left: p.home[0], top: p.home[1], width: 101.483, height: 5.204, borderRadius: 2.6, background: "rgba(255,255,255,.9)" }} />
          ) : null}
          <div style={{ position: "absolute", left: p.status[0], top: p.status[1], width: 65.098, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
            {["signal.svg", "wifi.svg", "battery.svg"].map((s) => (
              <div key={s} style={{ position: "relative", width: 17.363, height: 17.363 }}>
                <Pic src={s} style={{ inset: 0, width: "100%", height: "100%" }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const NOTE = "Headline drops to 28px here and loses the poster feel. Keep 44px, let it wrap.";
const CLICK = 3.75;

export const S5Screens: React.FC = () => {
  const t = useTime();
  const drift = tw(t, 0, S5_LEN, 0, -80, E.soft);
  const hover = tw(t, 3.0, 3.5, 0, 1, E.out);
  const marker = tw(t, CLICK + 0.05, CLICK + 0.5, 0, 1, E.pop);
  const comp = tw(t, CLICK + 0.15, CLICK + 0.85, 0, 1, E.out);
  const label = tw(t, CLICK + 0.7, CLICK + 1.1);

  // The headline inside the Galaxy S24, in frame pixels.
  const head = { left: STRIP.left + 1.3 + 9.11 + 25.65, top: STRIP.top + LABEL_H + GAP + 1.3 + 9.11 + 324.18 };

  return (
    <Stage>
      <Plate src="orange.png" rotate len={S5_LEN} box={{ left: 0, top: -80, width: 1711, height: 1025 }} from={1.06} to={1} />

      <div style={{ position: "absolute", inset: 0, transform: `translate3d(${drift}px,0,0)` }}>
        <div style={{ position: "absolute", left: STRIP.left, top: STRIP.top, display: "flex", gap: GAP, alignItems: "flex-start" }}>
          {PHONES.map((p, i) => (
            <PhoneView key={p.name} p={p} at={0.45 + i * 0.13} />
          ))}
        </div>

        {t >= 3.0 ? (
          <div
            style={{
              position: "absolute",
              left: head.left - 6,
              top: head.top - 6,
              width: 200,
              height: 208,
              border: "1px solid #fff",
              borderRadius: 3,
              clipPath: `inset(0 ${(1 - hover) * 100}% ${(1 - hover) * 100}% 0)`,
              background: `rgba(255,255,255,${0.07 * hover})`,
              opacity: 1 - tw(t, CLICK + 0.2, CLICK + 0.6),
            }}
          />
        ) : null}

        {t >= CLICK ? (
          <div
            style={{
              position: "absolute",
              left: 856,
              top: 662,
              width: 45.679,
              boxSizing: "border-box",
              padding: 11.712,
              borderRadius: 46.85,
              border: "2.342px solid #fff",
              background: "#fff200",
              fontFamily: F.jakarta,
              fontWeight: 600,
              fontSize: 15.226,
              color: "#000",
              transform: `scale(${marker})`,
              zIndex: 3,
            }}
          >
            01
          </div>
        ) : null}

        {t >= CLICK + 0.15 ? (
          <div
            style={{
              position: "absolute",
              left: 878.25,
              top: 686.6,
              width: 341.773,
              paddingTop: 2.136,
              borderRadius: 10.68,
              overflow: "hidden",
              background: "rgba(0,0,0,0.25)",
              backdropFilter: "blur(18px)",
              WebkitBackdropFilter: "blur(18px)",
              fontFamily: F.jakarta,
              transformOrigin: "0 0",
              transform: `scale(${0.86 + 0.14 * comp}) translate3d(0, ${(1 - comp) * -10}px, 0)`,
              opacity: comp,
              zIndex: 2,
            }}
          >
            <div style={{ position: "relative", padding: "10.68px 0", display: "flex", justifyContent: "center" }}>
              <div style={{ width: 38.45, height: 3.204, borderRadius: 42.7, background: "#fff" }} />
              <Pic src="x.svg" style={{ left: 311.87, top: 7.48, width: 21.361, height: 21.361 }} />
            </div>
            <div style={{ height: 23.497, padding: "3.204px 17.089px 0", boxSizing: "border-box" }}>
              <span style={{ fontSize: 11.748, fontWeight: 500, color: "rgba(255,255,255,.8)", opacity: label }}>#Visual</span>
            </div>
            <div style={{ height: 97.192, padding: "3.204px 17.089px 0", boxSizing: "border-box", fontSize: 18.157, lineHeight: "25.633px", color: "#fff" }}>
              <Typed text={NOTE} at={CLICK + 1.0} cps={30} caretColor="#fff" />
            </div>
            <div style={{ position: "relative", height: 3.204 }}>
              <Pic src="hairline.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
            </div>
            <div style={{ display: "flex", alignItems: "center", padding: "12.817px 10.68px" }}>
              <div style={{ flex: 1, display: "flex", gap: 4.272 }}>
                {["label-important.svg", "flag-02.svg", "mic-01.svg"].map((s) => (
                  <div key={s} style={{ width: 34.177, height: 34.177, display: "grid", placeItems: "center", position: "relative" }}>
                    <Pic src={s} style={{ position: "relative", width: 21.361, height: 21.361 }} />
                  </div>
                ))}
              </div>
              <div
                style={{
                  width: 108.94,
                  height: 30.973,
                  borderRadius: 42.7,
                  background: "#fff",
                  display: "grid",
                  placeItems: "center",
                  fontSize: 13.885,
                  fontWeight: 600,
                  color: "#000",
                }}
              >
                Add to list
              </div>
            </div>
          </div>
        ) : null}

        <Cursor
          from={2.1}
          clicks={[CLICK]}
          path={[
            [2.1, 1480, 900],
            [3.0, 820, 620],
            [CLICK - 0.12, 850, 655],
            [CLICK + 0.25, 850, 655],
            [CLICK + 1.1, 800, 760],
            [S5_LEN, 806, 766],
          ]}
        />
      </div>

      <div
        style={{
          position: "absolute",
          left: 111,
          top: 249,
          width: 520,
          fontFamily: F.gsans,
          fontWeight: 700,
          fontSize: 94,
          letterSpacing: -1.88,
          color: "#000",
        }}
      >
        {["Catch", "what", "breaks on", "small", "screens."].map((l, i) => (
          <Rise key={l} at={0.25 + i * 0.1} lh={86.48} style={{ paddingTop: 0 }}>
            {l}
          </Rise>
        ))}
      </div>
    </Stage>
  );
};
