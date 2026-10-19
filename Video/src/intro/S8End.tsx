import React from "react";
import { E, F, Plate, Stage, asset, tw, useTime } from "./kit";
import { TEXT_BOX, TEXT_D } from "./wordmark";

// Figma 209:1823 — "Coming Soon", then the lockup from 190:838 to sign off.

export const S8_LEN = 3.6;
export const S9_LEN = 3.6;

export const S8Soon: React.FC = () => {
  const t = useTime();
  const text = "Coming Soon";
  return (
    <Stage>
      <Plate src="peach.png" rotate len={S8_LEN} box={{ left: 10, top: 0, width: 1668, height: 939 }} from={1.08} to={1} />
      <div
        style={{
          position: "absolute",
          left: 845.5 - 450,
          top: 417,
          width: 900,
          textAlign: "center",
          fontFamily: F.gsans,
          fontWeight: 700,
          fontSize: 114,
          lineHeight: 0.92,
          letterSpacing: -2.28,
          color: "#fff",
          whiteSpace: "pre",
        }}
      >
        {text.split("").map((c, i) => {
          const p = tw(t, 0.3 + i * 0.045, 1.2 + i * 0.045, 0, 1, E.out);
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                opacity: p,
                filter: `blur(${(1 - p) * 10}px)`,
                transform: `translate3d(0, ${(1 - p) * 34}px, 0)`,
              }}
            >
              {c}
            </span>
          );
        })}
      </div>
    </Stage>
  );
};

const INK = "#4a154b";

export const S9Sign: React.FC = () => {
  const t = useTime();
  const star = tw(t, 0.15, 1.15, 0, 1, E.out);
  const word = tw(t, 0.6, 1.5, 0, 1, E.out);
  const WORD = { left: 704, top: 397, right: 1177, bottom: 525 };
  const k = (WORD.bottom - WORD.top) / (TEXT_BOX[3] - TEXT_BOX[1]);
  const w = (TEXT_BOX[2] - TEXT_BOX[0]) * k;
  const size = 172.3;
  return (
    <Stage bg="#dfe5fb">
      <Plate src="lavender.png" len={S9_LEN} box={{ left: 0, top: 0, width: 1690, height: 937 }} from={1.05} to={1} />
      <div
        style={{
          position: "absolute",
          left: 603 - size / 2,
          top: 470 - (size * 170.056) / 172.306 / 2,
          width: size,
          height: (size * 170.056) / 172.306,
          backgroundColor: INK,
          WebkitMaskImage: `url(${asset("star-dark.svg")})`,
          WebkitMaskSize: "100% 100%",
          transform: `rotate(${(1 - star) * -120}deg) scale(${0.4 + 0.6 * star})`,
          opacity: star,
        }}
      />
      <svg
        viewBox={`${TEXT_BOX[0]} ${TEXT_BOX[1]} ${TEXT_BOX[2] - TEXT_BOX[0]} ${TEXT_BOX[3] - TEXT_BOX[1]}`}
        style={{
          position: "absolute",
          left: WORD.left,
          top: WORD.top,
          width: w,
          height: WORD.bottom - WORD.top,
          overflow: "visible",
          clipPath: `inset(-10% ${(1 - word) * 100}% -10% 0)`,
          transform: `translate3d(${(1 - word) * -40}px,0,0)`,
        }}
      >
        <path d={TEXT_D} fill={INK} />
      </svg>
    </Stage>
  );
};
