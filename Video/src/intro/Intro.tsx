import React from "react";
import { AbsoluteFill, Audio, Composition, Sequence, staticFile } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { E } from "./kit";
import { S1Icon, S1_LEN } from "./S1Icon";
import { S2Brand, S2_LEN } from "./S2Brand";
import { S3Feedback, S3_LEN } from "./S3Feedback";
import { S4Hero, S4_LEN } from "./S4Hero";
import { S5Screens, S5_LEN } from "./S5Screens";
import { S6Voice, S6_LEN } from "./S6Voice";
import { S7Report, S7_LEN } from "./S7Report";
import { S8Soon, S8_LEN, S9Sign, S9_LEN } from "./S8End";

// The Figma section "Intro" (190:846), left to right, at 60fps. Scenes hand
// over with a crossfade and nothing else: every scene already brings its own
// motion in, and a second movement laid over the cut is what makes a film feel
// like it is lurching.

const FPS = 60;
const XFADE = 0.6;
const f = (s: number) => Math.round(s * FPS);

const SCENES: [React.FC, number][] = [
  [S1Icon, S1_LEN],
  [S2Brand, S2_LEN],
  [S3Feedback, S3_LEN],
  [S4Hero, S4_LEN],
  [S5Screens, S5_LEN],
  [S6Voice, S6_LEN],
  [S7Report, S7_LEN],
  [S8Soon, S8_LEN],
  [S9Sign, S9_LEN],
];

const TOTAL = SCENES.reduce((n, [, len]) => n + f(len), 0) - f(XFADE) * (SCENES.length - 1);

// The voice-over: one file per line in public/vo, each placed on the beat it
// talks about (the wordmark landing, the panel arriving, the dictation). The
// times are absolute seconds into the film. Swapping the voice is replacing
// the files; the lines are in docs/VOICEOVER.md.
const VO: [string, number][] = [
  ["01", 0.5],
  ["02", 5.3],
  ["03", 7.2],
  ["04", 9.8],
  ["05", 15.2],
  ["06", 22.5],
  ["07", 26.0],
  ["08", 32.9],
  ["09", 40.4],
  ["10", 47.0],
  ["11", 50.1],
];

const Voice: React.FC = () => (
  <>
    {VO.map(([id, at]) => (
      <Sequence key={id} from={f(at)} layout="none">
        <Audio src={staticFile(`vo/${id}.wav`)} />
      </Sequence>
    ))}
  </>
);

export const AnnotFilm: React.FC = () => (
  <AbsoluteFill>
    <Scenes />
    <Voice />
  </AbsoluteFill>
);

const Scenes: React.FC = () => (
  <TransitionSeries>
    {SCENES.flatMap(([Scene, len], i) => {
      const seq = (
        <TransitionSeries.Sequence key={`s${i}`} durationInFrames={f(len)}>
          <Scene />
        </TransitionSeries.Sequence>
      );
      if (i === 0) return [seq];
      return [
        <TransitionSeries.Transition key={`t${i}`} presentation={fade()} timing={linearTiming({ durationInFrames: f(XFADE), easing: E.soft })} />,
        seq,
      ];
    })}
  </TransitionSeries>
);

export const IntroComposition = () => (
  <Composition id="AnnotFilm" component={AnnotFilm} durationInFrames={TOTAL} fps={FPS} width={1920} height={1080} />
);
