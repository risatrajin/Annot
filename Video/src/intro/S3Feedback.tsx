import React from "react";
import { E, F, Pic, Plate, Stage, tw, useTime } from "./kit";

// Figma 190:908 — "Feedback [chat] on live [live] prototypes." The line is
// 2737px in a 1690px frame, so it travels: each word rises into place as it
// reaches the reader and the row moves at one constant speed, the only speed
// a marquee can move at without looking like it stumbled.

export const S3_LEN = 4.6;

const WORD: React.CSSProperties = {
  fontFamily: F.gsans,
  fontWeight: 700,
  fontSize: 148.978,
  lineHeight: "125.7px",
  letterSpacing: -8.9387,
  textTransform: "uppercase",
  color: "#fff",
  textShadow: "0 4px 4px rgba(0,0,0,.15)",
  whiteSpace: "nowrap",
  flex: "none",
};

const Piece: React.FC<{ at: number; children: React.ReactNode; icon?: boolean }> = ({ at, children, icon }) => {
  const t = useTime();
  const p = tw(t, at, at + 0.8, 0, 1, icon ? E.pop : E.out);
  return (
    <div
      style={{
        flex: "none",
        transform: icon ? `scale(${p}) rotate(${(1 - p) * -18}deg)` : `translate3d(0, ${(1 - p) * 70}px, 0)`,
        opacity: Math.min(1, p * 1.6),
      }}
    >
      {children}
    </div>
  );
};

export const S3Feedback: React.FC = () => {
  const t = useTime();
  const x = 321 + 160 - t * 380;
  return (
    <Stage>
      <Plate src="green.png" len={S3_LEN} box={{ left: 0, top: 0, width: 1690, height: 937 }} from={1.1} to={1.0} origin="30% 60%" />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 368,
          padding: 10,
          display: "flex",
          gap: 40,
          alignItems: "center",
          transform: `translate3d(${x}px,0,0)`,
        }}
      >
        <Piece at={0.15}>
          <div style={WORD}>Feedback</div>
        </Piece>
        <Piece at={0.55} icon>
          <div style={{ width: 106, height: 106, position: "relative" }}>
            <Pic src="chat-feedback.svg" style={{ left: "-2.4%", top: 0, width: "104.8%", height: "100%" }} />
          </div>
        </Piece>
        <Piece at={0.75}>
          <div style={WORD}>on live</div>
        </Piece>
        <Piece at={1.35} icon>
          <div style={{ width: 158, height: 158, position: "relative" }}>
            <Pic src="live.svg" style={{ inset: 0, width: "100%", height: "100%" }} />
          </div>
        </Piece>
        <Piece at={1.6}>
          <div style={WORD}>prototypes.</div>
        </Piece>
      </div>
    </Stage>
  );
};
