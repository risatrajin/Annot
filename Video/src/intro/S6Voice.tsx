import React from "react";
import { E, F, Pic, Plate, Stage, tw, useTime } from "./kit";

// Figma 194:1240 — "Speak notes, get a summary. Your own AI key does the work."
// The order is the order of the feature: someone speaks (the waveform answers
// them), the words land in the composer, the note is filed top left, and a
// summary of five of them is made bottom left. The thin lines that tie the
// three together draw themselves along their own length.

export const S6_LEN = 7.8;

const BARS = [8.563, 34.25, 59.938, 17.125, 68.5, 59.938, 42.813, 42.813, 42.813, 59.938, 42.813, 68.5, 42.813, 17.125, 8.563];
const SPOKEN = "Button hides under the keyboard on mobile, pin it above the fold";

/** An SVG path that draws itself from start to end between t0 and t1. */
const Draw: React.FC<{
  d: string;
  vb: [number, number];
  box: React.CSSProperties;
  t0: number;
  t1: number;
  sw: number;
}> = ({ d, vb, box, t0, t1, sw }) => {
  const t = useTime();
  const p = tw(t, t0, t1, 0, 1, E.move);
  return (
    <svg viewBox={`0 0 ${vb[0]} ${vb[1]}`} preserveAspectRatio="none" style={{ position: "absolute", overflow: "visible", ...box }}>
      <path d={d} stroke="white" strokeOpacity={0.2} strokeWidth={sw} fill="none" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - p} />
    </svg>
  );
};

const Waveform: React.FC<{ t: number }> = ({ t }) => {
  const on = tw(t, 0.7, 1.3);
  // Speaking from 1.3s to 3.6s: the bars follow a voice, then settle back to
  // the shape the design rests at.
  const talk = tw(t, 1.2, 1.5) * (1 - tw(t, 3.5, 3.9));
  return (
    <div style={{ position: "absolute", left: 1285, top: 36, height: 137, display: "flex", gap: 17.125, alignItems: "center", padding: "34.25px 0", boxSizing: "border-box" }}>
      {BARS.map((h, i) => {
        const v = 0.5 + 0.5 * Math.sin(t * 9.1 + i * 1.7) * Math.sin(t * 3.3 + i * 0.6);
        const k = 1 + talk * (v * 1.3 - 0.45);
        const height = Math.max(8.563, h * k) * on;
        return <div key={i} style={{ width: 8.563, height, borderRadius: 1, background: "#fff", opacity: on }} />;
      })}
    </div>
  );
};

export const S6Voice: React.FC = () => {
  const t = useTime();
  const words = SPOKEN.split(" ");
  const shown = Math.floor(tw(t, 1.5, 3.5, 0, words.length, E.soft));
  const card = tw(t, 0.5, 1.6, 0, 1, E.out);
  const cut = tw(t, 0.9, 1.9, 0, 1, E.out);
  const compo = tw(t, 1.0, 1.9, 0, 1, E.out);
  const filed = tw(t, 3.9, 4.8, 0, 1, E.out);
  const spark = tw(t, 4.4, 4.9, 0, 1, E.pop);
  const summary = tw(t, 4.9, 5.9, 0, 1, E.out);
  const aaa = tw(t, 5.3, 6.1, 0, 1, E.out);
  const dots = Math.floor((t * 2.4) % 4);
  const micPulse = t > 1.3 && t < 3.7 ? 1 + 0.06 * Math.sin((t - 1.3) * 7) : 1;

  return (
    <Stage>
      <Plate src="warm.png" rotate len={S6_LEN} box={{ left: 0, top: 0, width: 1694, height: 953 }} from={1.06} to={1} />

      {/* Lines between the three, drawn along their length. */}
      <Draw
        d="M946.5 48.5H449.5C438.454 48.5 429.5 39.5457 429.5 28.5V23C429.5 11.9543 420.546 3 409.5 3H0"
        vb={[946.5, 51.5]}
        box={{ left: 1128 - 609.5, top: 182 - 21.5 - 3, width: 946.5, height: 51.5 }}
        t0={3.8}
        t1={5.0}
        sw={6}
      />
      <Draw
        d="M35.5 3H23C11.9543 3 3 11.9543 3 23V597C3 608.046 11.9543 617 23 617H144.5"
        vb={[144.5, 620]}
        box={{ left: 71 - 3, top: 163 - 3, width: 144.5, height: 620 }}
        t0={4.6}
        t1={5.6}
        sw={6}
      />
      <Draw
        d="M0 26.1055H343.101C353.399 26.1055 361.748 34.454 361.748 44.7523V143.58C361.748 153.879 370.096 162.227 380.395 162.227H1076.85C1087.15 162.227 1095.5 153.879 1095.5 143.58V0"
        vb={[1098.3, 165.024]}
        box={{ left: 446.5, top: 666.29, width: 1098.3, height: 165.024 }}
        t0={5.4}
        t1={6.6}
        sw={5.594}
      />

      {/* Feature cards: the page, the hands breaking out of it, the composer. */}
      <div style={{ position: "absolute", left: 1128, top: 182, width: 740, height: 720 }}>
        <div style={{ position: "absolute", left: 164 - 250, top: 253 - 250, width: 1020, height: 920, opacity: card }}>
          <Pic src="glow.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
        </div>
        <div
          style={{
            position: "absolute",
            left: 90,
            top: 60,
            width: 510,
            height: 320,
            borderRadius: 20,
            overflow: "hidden",
            background: "#fff",
            boxShadow: "0 24px 60px rgba(0,0,0,.45)",
            transform: `translate3d(${(1 - card) * 120}px, ${(1 - card) * 30}px, 0)`,
            opacity: card,
          }}
        >
          <Pic src="card-32.png" fit="cover" style={{ left: -2, top: -207, width: 531, height: 705 }} />
          <div
            style={{
              position: "absolute",
              left: 347,
              top: 170,
              height: 32,
              padding: "6px 9px",
              boxSizing: "border-box",
              borderRadius: 20,
              background: "#fad91a",
              fontFamily: F.jakarta,
              fontWeight: 500,
              fontSize: 12,
              color: "#141413",
              display: "flex",
              alignItems: "center",
              transform: `scale(${tw(t, 1.6, 2.0, 0, 1, E.pop)})`,
            }}
          >
            01
          </div>
        </div>
        <div
          style={{
            position: "absolute",
            left: 88,
            top: -147,
            width: 531,
            height: 499,
            overflow: "hidden",
            transformOrigin: "50% 100%",
            transform: `translate3d(${(1 - card) * 120}px, ${(1 - cut) * 40}px, 0) scale(${0.94 + cut * 0.06})`,
            opacity: cut,
          }}
        >
          <Pic src="card-33.png" style={{ left: "-0.01%", top: 0, width: "100.02%", height: "141.28%" }} />
        </div>
        <div
          style={{
            position: "absolute",
            left: 200,
            top: 320,
            width: 445,
            boxSizing: "border-box",
            padding: "22px 20px 16px 24px",
            display: "flex",
            flexDirection: "column",
            gap: 18,
            borderRadius: 13,
            background: "rgba(255,255,255,.96)",
            backdropFilter: "blur(10px)",
            boxShadow: "0 20px 50px rgba(0,0,0,.35)",
            transform: `translate3d(${(1 - compo) * 80}px, ${(1 - compo) * 24}px, 0)`,
            opacity: compo,
            fontFamily: F.jakarta,
          }}
        >
          <div style={{ fontSize: 20, lineHeight: 1.35, color: "#141413", minHeight: 54 }}>
            {words.slice(0, shown).join(" ")}
            {t > 1.3 && t < 3.9 ? (
              <span style={{ display: "inline-block", width: 2, height: 22, marginLeft: 3, verticalAlign: -4, background: "#141413", opacity: Math.floor(t / 0.5) % 2 ? 0.2 : 1 }} />
            ) : null}
          </div>
          <div style={{ display: "flex", alignItems: "center" }}>
            <div style={{ flex: 1, display: "flex", gap: 6.5 }}>
              {["c-label.svg", "c-flag.svg"].map((s) => (
                <div key={s} style={{ width: 52, height: 52, display: "grid", placeItems: "center" }}>
                  <Pic src={s} style={{ position: "relative", width: 32.5, height: 32.5 }} />
                </div>
              ))}
              <div style={{ width: 52, height: 52, borderRadius: 65, background: "#000", display: "grid", placeItems: "center", transform: `scale(${micPulse})` }}>
                <Pic src="c-mic.svg" style={{ position: "relative", width: 32.5, height: 32.5 }} />
              </div>
            </div>
            <div
              style={{
                width: 161.793,
                height: 46,
                borderRadius: 63.4,
                background: "#000",
                color: "#fff",
                display: "grid",
                placeItems: "center",
                fontWeight: 600,
                fontSize: 20.621,
              }}
            >
              Add to list
            </div>
          </div>
        </div>
      </div>

      <Waveform t={t} />
      <div style={{ position: "absolute", left: 1218, top: 79, width: 60, height: 60, opacity: tw(t, 0.6, 1.1), transform: `scale(${micPulse})` }}>
        <Pic src="mic-big.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
      </div>

      {/* The note, filed. */}
      <div style={{ position: "absolute", inset: 0, transform: `translate3d(0, ${(1 - filed) * -40}px, 0)`, opacity: filed }}>
        <div style={{ position: "absolute", left: 150, top: 229, width: 343, height: 13, borderRadius: "0 0 10px 10px", background: "rgba(255,255,255,.7)" }} />
        <div style={{ position: "absolute", left: 103, top: 98, width: 414, height: 131, borderRadius: 16, background: "#fff" }} />
        <div style={{ position: "absolute", left: 117, top: 115, width: 382, display: "flex", gap: 7.028, fontFamily: F.jakarta }}>
          <div style={{ background: "#f6f6f6", borderRadius: 53.9, padding: "23.4px 4.685px", display: "flex", alignItems: "center" }}>
            <Pic src="bug.svg" style={{ position: "relative", width: 23.425, height: 23.425 }} />
          </div>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 16.4, padding: "14.055px 14.055px 16.397px 16.397px" }}>
            <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 9.37 }}>
              <div style={{ display: "flex", gap: 8.2, alignItems: "center", fontSize: 12.884, textTransform: "uppercase" }}>
                <span style={{ fontWeight: 600, color: "#000" }}>01</span>
                <Pic src="dot4.svg" style={{ position: "relative", width: 4.685, height: 4.685 }} />
                <span style={{ color: "rgba(0,0,0,.4)" }}>Voice</span>
                <Pic src="dot4.svg" style={{ position: "relative", width: 4.685, height: 4.685 }} />
                <span style={{ color: "rgba(0,0,0,.4)" }}>20 Jun, 2026</span>
              </div>
              <div style={{ fontSize: 16.397, fontWeight: 500, color: "#000" }}>Spoken, tidied, filed. 12 seconds.</div>
            </div>
            <div style={{ width: 21.083, height: 21.083, boxSizing: "border-box", border: "1.757px solid #cfcfcf", borderRadius: 5.856 }} />
          </div>
        </div>
      </div>
      <div style={{ position: "absolute", left: 441, top: 75, width: 43.945, height: 43.945, transform: `scale(${spark}) rotate(${(1 - spark) * 90}deg)` }}>
        <Pic src="sparkle-b.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
      </div>

      {/* The summary of five. */}
      <div style={{ position: "absolute", inset: 0, transform: `translate3d(0, ${(1 - summary) * 50}px, 0)`, opacity: summary }}>
        <div style={{ position: "absolute", left: 215.04, top: 669.16, width: 225.095, height: 206.801, borderRadius: 15.908, overflow: "hidden" }}>
          <Pic src="summary.png" fit="cover" style={{ inset: 0, width: "100%", height: "100%", transform: `scale(${1.08 - summary * 0.08})` }} />
        </div>
        <div style={{ position: "absolute", left: 234, top: 647, width: 43.945, height: 43.945, transform: `scale(${tw(t, 5.5, 6.0, 0, 1, E.pop)})` }}>
          <Pic src="sparkle-a.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
        </div>
        <span style={{ position: "absolute", left: 298.56, top: 840.96, fontFamily: F.jakarta, fontWeight: 500, fontSize: 11.931, color: "rgba(255,255,255,.85)", whiteSpace: "nowrap" }}>
          Summarizing 5 notes{".".repeat(dots)}
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          left: 407.53,
          top: 627,
          width: 56.473,
          height: 183.735,
          boxSizing: "border-box",
          borderRadius: 63.6,
          background: "#fff",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 11.931,
          fontFamily: F.gsans,
          fontWeight: 700,
          color: "#d3d1c8",
          lineHeight: 0.92,
          clipPath: `inset(0 0 ${(1 - aaa) * 100}% 0 round 63.6px)`,
        }}
      >
        {[27.043, 34.997, 42.951].map((s, i) => (
          <span key={s} style={{ fontSize: s, letterSpacing: -s * 0.02, opacity: tw(t, 5.5 + i * 0.12, 5.9 + i * 0.12) }}>
            A
          </span>
        ))}
      </div>

      <div
        style={{
          position: "absolute",
          left: 216,
          top: 309,
          width: 980,
          fontFamily: F.gsans,
          fontWeight: 700,
          fontSize: 84,
          letterSpacing: -1.68,
          color: "#fff",
        }}
      >
        {["Speak notes, get a", "summary. Your own AI", "key does the work."].map((l, i) => {
          const p = tw(t, 0.25 + i * 0.12, 1.15 + i * 0.12, 0, 1, E.out);
          return (
            <div key={l} style={{ overflow: "hidden", height: 89.88, paddingBottom: 8, marginBottom: -8 }}>
              <div style={{ lineHeight: "89.88px", whiteSpace: "nowrap", transform: `translate3d(0, ${(1 - p) * 110}%, 0)` }}>{l}</div>
            </div>
          );
        })}
      </div>
    </Stage>
  );
};
