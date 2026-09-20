// Writing help. Optional, off by default, and never invoked without a click.
//
// One path, off by default: a reviewer's own API key sends the note text to
// the provider they chose. It is the one place Annot talks to something other
// than the destination, so it is opt-in, per-provider, and stated plainly in
// the UI. (Chrome's own on-device model was offered here too; it is not
// available on the machines this is used on, and an option that only ever
// explains why it cannot work is worse than no option.)
//
// The key lives in chrome.storage.sync and is read here and nowhere else. It
// is never logged, never put in a URL, and never returned to the overlay.

/** Every word a reviewer reads out of this file. See `t` in content.js. */
const t = (key, ...subs) => chrome.i18n.getMessage(key, subs.length ? subs.map(String) : undefined) || key;

// The prompts below are not on this list. They are instructions to a model,
// not words a reviewer reads, and the one thing in them that is about
// language already says it: "in the language the notes are written in".
const PROMPTS = {
  tidy:
    "Rewrite this design review note so it is clear and specific. Keep the reviewer's meaning, their language and their tone. " +
    "Do not invent detail, do not add pleasantries, do not make it longer than it needs to be. Reply with the rewritten note and nothing else.",
  changelog:
    "Write one paragraph summarising these design review notes for a changelog. " +
    "Plain and specific, no marketing, no bullet points, in the language the notes are written in. Reply with the paragraph and nothing else.",
};

// What to ask for when audio is sent instead of text. Only the providers that
// take audio at all have one.
const HEARD =
  "Transcribe this recording of a design review note. Reply with the words spoken and nothing else — " +
  "no preamble, no description of the audio, no quotation marks. Keep the speaker's own language.";

/**
 * Most providers speak OpenAI's shape: POST /chat/completions with a bearer
 * token, and POST /audio/transcriptions as multipart. One description covers
 * all of them, so adding another is a name, a base URL and a model — not a
 * fourth copy of the same twenty lines.
 */
function openAiLike({ name, placeholder, hears = false }) {
  return {
    name,
    placeholder,
    hears,
    request(config, key, prompt, text) {
      return {
        url: `${config.apiBase}/chat/completions`,
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: {
          model: config.model,
          messages: [
            { role: "system", content: prompt },
            { role: "user", content: text },
          ],
        },
      };
    },
    read: (json) => json?.choices?.[0]?.message?.content?.trim() || "",
    error: (json) => json?.error?.message || json?.message,
    ...(hears
      ? {
          listen(config, key, { base64, mime }) {
            const form = new FormData();
            form.append("file", blobOf(base64, mime), `note.${mime.split("/")[1] || "webm"}`);
            form.append("model", config.hearModel);
            return {
              url: `${config.apiBase}/audio/transcriptions`,
              // No content-type: fetch sets it, with the multipart boundary.
              headers: { authorization: `Bearer ${key}` },
              form,
            };
          },
          heard: (json) => (json?.text || "").trim(),
        }
      : {}),
  };
}

export const PROVIDERS = {
  anthropic: {
    name: "Anthropic",
    placeholder: "sk-ant-…",
    // Claude takes no audio, so a key here buys Tidy and Summarize but not
    // the mic. Said plainly in the UI rather than discovered on a press.
    hears: false,
    request(config, key, prompt, text) {
      return {
        url: `${config.apiBase}/messages`,
        headers: {
          "content-type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: { model: config.model, max_tokens: 1024, system: prompt, messages: [{ role: "user", content: text }] },
      };
    },
    read: (json) =>
      json?.content
        ?.map((p) => p.text)
        .filter(Boolean)
        .join("")
        .trim() || "",
    error: (json) => json?.error?.message,
  },

  openai: openAiLike({ name: "OpenAI", placeholder: "sk-…", hears: true }),

  google: {
    name: "Google Gemini",
    placeholder: "AIza…",
    hears: true,
    listen(config, key, { base64, mime }) {
      return {
        url: `${config.apiBase}/models/${config.model}:generateContent`,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: {
          contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: base64 } }, { text: HEARD }] }],
        },
      };
    },
    heard: (json) =>
      (
        json?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text)
          .filter(Boolean)
          .join("") || ""
      ).trim(),
    request(config, key, prompt, text) {
      return {
        // The key goes in a header, never in the query string.
        url: `${config.apiBase}/models/${config.model}:generateContent`,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: { systemInstruction: { parts: [{ text: prompt }] }, contents: [{ role: "user", parts: [{ text }] }] },
      };
    },
    read: (json) =>
      json?.candidates?.[0]?.content?.parts
        ?.map((p) => p.text)
        .filter(Boolean)
        .join("")
        .trim() || "",
    error: (json) => json?.error?.message,
  },
  // Whisper on Groq's own silicon: the cheapest and fastest way to turn a
  // note into words, and the same key does the writing help.
  groq: openAiLike({ name: "Groq", placeholder: "gsk_…", hears: true }),

  // Voxtral, which transcribes more languages than Whisper does well.
  mistral: openAiLike({ name: "Mistral", placeholder: "…", hears: true }),

  // Kimi speaks OpenAI's shape for text and publishes no transcription
  // endpoint, so a key here buys Tidy and Summarize and leaves the mic as a
  // signpost — the same bargain as Anthropic's.
  kimi: openAiLike({ name: "Kimi (Moonshot)", placeholder: "sk-…" }),

  deepseek: openAiLike({ name: "DeepSeek", placeholder: "sk-…" }),
};

/**
 * The providers, for the overlay. `model` is the one Annot ships with for
 * each: Settings shows it as the placeholder of the field that overrides it,
 * so emptying that field is visibly a way back to this rather than a way to
 * nothing.
 */
export const providerList = (config = {}) =>
  Object.entries(PROVIDERS).map(([id, p]) => ({
    id,
    name: p.name,
    placeholder: p.placeholder,
    hears: !!p.hears,
    model: config[id]?.model || "",
  }));

/** base64 back to something multipart can carry. */
function blobOf(base64, mime) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function runProvider(provider, config, key, kind, text) {
  const spec = PROVIDERS[provider];
  if (!spec) throw new Error(t("aiPickProvider"));
  if (!key) throw new Error(t("aiNoKey"));

  const req = spec.request(config, key, PROMPTS[kind], text);
  let res;
  try {
    res = await fetch(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body) });
  } catch {
    return Promise.reject(new Error(t("aiUnreachable", spec.name)));
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = hideKey(spec.error(json), key);
    if (res.status === 401 || res.status === 403) throw new Error(`${spec.name} did not accept that key.`);
    throw new Error(detail ? `${spec.name} said: ${detail}` : `${spec.name} returned ${res.status}.`);
  }
  const out = spec.read(json);
  if (!out) throw new Error(`${spec.name} sent nothing back.`);
  return out;
}

/**
 * Turns a recording into words. Same key, same provider, same rules as the
 * rewriting above: opt-in, on a press, and the key is read here and nowhere
 * else. The audio is sent once and kept by nobody on this side.
 */
export async function transcribe(writing, config, audio) {
  if (writing.mode !== "key") throw new Error(t("aiNoKeyDictate"));
  const spec = PROVIDERS[writing.provider];
  if (!spec) throw new Error(t("aiPickProvider"));
  if (!spec.hears) throw new Error(`${spec.name} cannot listen. Pick a provider that does in Settings → Writing help.`);
  if (!writing.key) throw new Error(t("aiNoKey"));
  if (!audio?.base64) throw new Error(t("aiNothingRecorded"));

  const req = spec.listen(modelFor(writing, config[writing.provider] || {}), writing.key, audio);
  let res;
  try {
    res = await fetch(req.url, { method: "POST", headers: req.headers, body: req.form || JSON.stringify(req.body) });
  } catch {
    throw new Error(t("aiUnreachable", spec.name));
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = hideKey(spec.error(json), writing.key);
    if (res.status === 401 || res.status === 403) throw new Error(`${spec.name} did not accept that key.`);
    throw new Error(detail ? `${spec.name} said: ${detail}` : `${spec.name} returned ${res.status}.`);
  }
  const out = spec.heard(json);
  if (!out) throw new Error(t("aiNothingHeard"));
  return out;
}

/**
 * Rewrites `text`. `writing` is { mode, provider, key } straight from storage.
 * Throws with something a reviewer can act on; never logs the key.
 */
/**
 * The shipped model for this provider, or the one the reviewer named instead.
 *
 * A model id is the one thing in CONFIG with an expiry date on it: Google
 * retired the one Annot shipped with and answered every press with a
 * paragraph about it, which is a feature breaking on a date nobody here
 * chose. Four of the seven providers publish a name that always points at
 * their current model and those are used; the other three are pinned, and
 * this is how a reviewer moves off a pinned id the day it goes rather than
 * waiting for a release.
 */
/**
 * A provider's own words, with the key taken out of them.
 *
 * `spec.error(json)` is whatever came back, verbatim, and some providers
 * quote the credential they refused in it. The field that holds the key is
 * masked on screen, so printing a fragment of it in the line underneath —
 * and, since the verdict of the last check is kept, storing it — would undo
 * that. The key is never logged; this is the same rule for what is shown.
 */
const hideKey = (said, key) => {
  const text = String(said || "");
  const secret = String(key || "").trim();
  if (secret.length < 8) return text;
  // The whole of it, and the long run that a provider that truncates leaves.
  return text.split(secret).join("…").split(secret.slice(0, 12)).join("…");
};

export const modelFor = (writing, config) => {
  const mine = String(writing.models?.[writing.provider] || "").trim();
  return mine ? { ...config, model: mine } : config;
};

export async function rewrite(writing, config, kind, text) {
  if (!PROMPTS[kind]) throw new Error(t("aiUnknownKind"));
  if (!text?.trim()) throw new Error(t("aiNothingToRewrite"));
  if (writing.mode !== "key") throw new Error("Writing help is off. Turn it on in Settings.");
  return runProvider(writing.provider, modelFor(writing, config[writing.provider] || {}), writing.key, kind, text);
}
