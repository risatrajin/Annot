import React from "react";
import { AbsoluteFill, Composition, Sequence } from "remotion";
import "./theme";
import { Hero } from "./Hero";
import { Devices, Intro, Outro, Send } from "./Scenes";

// Scene lengths in frames at 30fps.
const SCENES = [
  { id: "intro", len: 90, C: Intro },
  { id: "annotate", len: 420, C: Hero },
  { id: "devices", len: 122, C: Devices },
  { id: "send", len: 150, C: Send },
  { id: "outro", len: 120, C: Outro },
];
const TOTAL = SCENES.reduce((n, s) => n + s.len, 0);

export const AnnotIntro: React.FC = () => {
  let at = 0;
  return (
    <AbsoluteFill style={{ background: "#1c1917" }}>
      {SCENES.map(({ id, len, C }) => {
        const from = at;
        at += len;
        return (
          <Sequence key={id} name={id} from={from} durationInFrames={len}>
            <C />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const MyComposition = () => (
  <Composition
    id="AnnotIntro"
    component={AnnotIntro}
    durationInFrames={TOTAL}
    fps={30}
    width={1920}
    height={1080}
  />
);
