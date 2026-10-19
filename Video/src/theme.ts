import { continueRender, delayRender, staticFile } from "remotion";

// Tokens from docs/DESIGN.md — the same ones the overlay is painted with.
export const C = {
  ink: "#0c0a09",
  primary: "#292524",
  wall: "#1c1917",
  quiet: "#a8a29e",
  canvas: "#f5f5f5",
  soft: "#fafafa",
  card: "#ffffff",
  tint: "#f0efed",
  hair: "#e7e5e4",
  border: "#d6d3d1",
  body: "#4e4e4e",
  caption: "#777169",
  pick: "#008cff",
  success: "#16a34a",
};

export const FONT = "Inter, system-ui, sans-serif";

// The overlay's one curve: cubic-bezier(.22,.9,.3,1).
export const EASE = [0.22, 0.9, 0.3, 1] as const;

const handle = delayRender("Loading Inter");
const face = new FontFace("Inter", `url(${staticFile("fonts/inter-latin.woff2")})`, {
  weight: "100 900",
});
face
  .load()
  .then((f) => {
    document.fonts.add(f);
    continueRender(handle);
  })
  .catch(() => continueRender(handle));
