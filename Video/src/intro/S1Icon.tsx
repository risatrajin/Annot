import React from "react";
import { E, Pic, Stage, tw, useTime } from "./kit";

// Figma 190:832 — the 3D note bubble. One rendered plate, so the motion is a
// focus pull into it and a slow breath of the rings it sits in.

export const S1_LEN = 3.4;

export const S1Icon: React.FC = () => {
  const t = useTime();
  const focus = tw(t, 0, 1.6, 0, 1, E.out);
  const drift = tw(t, 0, S1_LEN, 0, 1, E.soft);
  const s = 1.14 - focus * 0.12 + drift * 0.04;
  return (
    <Stage w={1679} h={937} bg="#e6ecfb">
      <div
        style={{
          position: "absolute",
          inset: 0,
          transform: `scale(${s})`,
          transformOrigin: "49.5% 48%",
          filter: `blur(${(1 - focus) * 14}px)`,
          opacity: tw(t, 0, 0.5),
        }}
      >
        <Pic src="icon3d.png" style={{ inset: 0, width: "100%", height: "100%" }} />
      </div>
      {[0, 1].map((i) => {
        const p = ((t - 0.9 - i * 1.1) % 2.2) / 2.2;
        if (t < 0.9 + i * 1.1) return null;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 832 - 280,
              top: 452 - 280,
              width: 560,
              height: 560,
              borderRadius: 999,
              border: "2px solid rgba(255,255,255,.55)",
              transform: `scale(${0.55 + E.out(p) * 1.1})`,
              opacity: (1 - p) * 0.7,
            }}
          />
        );
      })}
    </Stage>
  );
};
