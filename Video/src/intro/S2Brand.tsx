import React from "react";
import { E, F, Plate, Stage, asset, keys, tw, useTime } from "./kit";
import { TEXT_BOX, TEXT_D } from "./wordmark";

// Figma 190:837 → 190:838 → 194:1570, played as one shot: the mark arrives in
// its disc, the disc lets go of it, the star takes the brand colour and steps
// aside for the wordmark, and the whole lockup moves over for the people it is
// for, who turn into view on a wheel.

export const S2_LEN = 7.2;

const INK = "#4a154b";
const LIGHT = "#ded6ff";

// Measured off the frames: star centre and wordmark box in frame pixels.
const DISC = { x: 845, y: 469, r: 164 };
const STAR_IN_DISC = 198;
const STAR_LOCKUP = 172.3;
const LOCKUP_STAR_X = 603;
const LOCKUP_Y = 470;
const WORD = { left: 704, top: 397, right: 1177, bottom: 525 };
const SHIFT = -243.5;

const ROLES = [
  "Founder",
  "UX writer",
  "Product designer",
  "Design lead",
  "Product manager",
  "QA engineer",
  "Frontend developer",
  "Client",
  "Marketing lead",
  "Agency owner",
  "Stakeholder",
];
const STEP = 8.5;
const WHEEL = { x: 1139, y: 453, r: 600 };

const mix = (a: string, b: string, p: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * p)).join(",")})`;
};

const Wheel: React.FC<{ t: number }> = ({ t }) => {
  const show = tw(t, 4.2, 4.9);
  // The wheel turns up into place and keeps turning, slowly, so the role in
  // the middle changes while the reader is looking at it.
  const phi = keys(
    t,
    [
      [4.2, 78],
      [6.0, 0],
      [S2_LEN, -10],
    ],
    E.out,
  );
  const cx = WHEEL.x - WHEEL.r;
  return (
    <>
      {ROLES.map((role, i) => {
        const a = (i - 5) * STEP + phi;
        const abs = Math.abs(a);
        if (abs > 75) return null;
        const rad = (a * Math.PI) / 180;
        const x = cx + WHEEL.r * Math.cos(rad);
        const y = WHEEL.y + WHEEL.r * Math.sin(rad);
        const op = Math.max(0, 0.86 - abs * 0.0128) * Math.min(1, Math.max(0, (72 - abs) / 22));
        const blur = abs > 26 ? ((abs - 26) / 16) * 1.5 : 0;
        return (
          <div
            key={role}
            style={{
              position: "absolute",
              left: x,
              top: y - 30,
              height: 60,
              transformOrigin: "0 50%",
              transform: `rotate(${a}deg)`,
              fontFamily: F.arimo,
              fontSize: 52,
              lineHeight: "60px",
              color: INK,
              whiteSpace: "nowrap",
              opacity: op * show,
              filter: blur ? `blur(${blur}px)` : undefined,
            }}
          >
            {role}
          </div>
        );
      })}
    </>
  );
};

export const S2Brand: React.FC = () => {
  const t = useTime();

  const disc = tw(t, 0.05, 0.95, 0, 1, E.out) * (1 - tw(t, 1.7, 2.25, 0, 1, E.in));
  const starIn = tw(t, 0.2, 1.2, 0, 1, E.out);
  const settle = tw(t, 1.95, 2.8, 0, 1, E.move);
  const starSize = STAR_IN_DISC + (STAR_LOCKUP - STAR_IN_DISC) * settle;
  const starX = DISC.x + (LOCKUP_STAR_X - DISC.x) * settle;
  const starY = DISC.y + (LOCKUP_Y - DISC.y) * settle;
  const word = tw(t, 2.35, 3.25, 0, 1, E.out);
  const shift = tw(t, 3.75, 4.85, 0, SHIFT, E.move);

  const wordScale = (WORD.bottom - WORD.top) / (TEXT_BOX[3] - TEXT_BOX[1]);
  const wordW = (TEXT_BOX[2] - TEXT_BOX[0]) * wordScale;

  return (
    <Stage bg="#dfe5fb">
      <Plate src="lavender.png" len={S2_LEN} box={{ left: 0, top: 0, width: 1690, height: 937 }} from={1.04} to={1} />

      <div style={{ position: "absolute", inset: 0, transform: `translate3d(${shift}px,0,0)` }}>
        <div
          style={{
            position: "absolute",
            left: DISC.x - DISC.r,
            top: DISC.y - DISC.r,
            width: DISC.r * 2,
            height: DISC.r * 2,
            borderRadius: 999,
            background: INK,
            transform: `scale(${0.35 + 0.65 * disc})`,
            opacity: Math.min(1, disc * 1.4),
          }}
        />
        <div
          style={{
            position: "absolute",
            left: starX - starSize / 2,
            top: starY - (starSize * 170.056) / 172.306 / 2,
            width: starSize,
            height: (starSize * 170.056) / 172.306,
            backgroundColor: mix(LIGHT, INK, settle),
            WebkitMaskImage: `url(${asset("star-dark.svg")})`,
            WebkitMaskSize: "100% 100%",
            transform: `rotate(${(1 - starIn) * -50}deg) scale(${0.5 + 0.5 * starIn})`,
            opacity: starIn,
          }}
        />
        <svg
          viewBox={`${TEXT_BOX[0]} ${TEXT_BOX[1]} ${TEXT_BOX[2] - TEXT_BOX[0]} ${TEXT_BOX[3] - TEXT_BOX[1]}`}
          style={{
            position: "absolute",
            left: WORD.left,
            top: WORD.top,
            width: wordW,
            height: WORD.bottom - WORD.top,
            overflow: "visible",
            clipPath: `inset(-10% ${(1 - word) * 100}% -10% 0)`,
            transform: `translate3d(${(1 - word) * -40}px,0,0)`,
          }}
        >
          <path d={TEXT_D} fill={INK} />
        </svg>
      </div>

      <Wheel t={t} />
    </Stage>
  );
};
