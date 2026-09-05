// Writing help. Optional, off by default, and never invoked without a click.
//
// Two paths. Chrome's built-in model runs on the device and sends nothing
// anywhere. A reviewer's own API key sends the note text to the provider they
// chose — which is the one place BMQ talks to something other than the
// destination, so it is opt-in, per-provider, and stated plainly in the UI.
//
// The key lives in chrome.storage.sync and is read here and nowhere else. It
// is never logged, never put in a URL, and never returned to the overlay.

const PROMPTS = {
  tidy:
    "Rewrite this design review note so it is clear and specific. Keep the reviewer's meaning, their language and their tone. " +
    "Do not invent detail, do not add pleasantries, do not make it longer than it needs to be. Reply with the rewritten note and nothing else.",
  changelog:
    "Write one paragraph summarising these design review notes for a changelog. " +
    "Plain and specific, no marketing, no bullet points, in the language the notes are written in. Reply with the paragraph and nothing else.",
};

export const PROVIDERS = {
  anthropic: {
    name: "Anthropic",
    placeholder: "sk-ant-…",
    request(config, key, prompt, text) {
      return {
        url: `${config.apiBase}/messages`,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: { model: config.model, max_tokens: 1024, system: prompt, messages: [{ role: "user", content: text }] },
      };
    },
    read: (json) => json?.content?.map((p) => p.text).filter(Boolean).join("").trim() || "",
    error: (json) => json?.error?.message,
  },

  openai: {
    name: "OpenAI",
    placeholder: "sk-…",
    request(config, key, prompt, text) {
      return {
        url: `${config.apiBase}/chat/completions`,
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: { model: config.model, messages: [{ role: "system", content: prompt }, { role: "user", content: text }] },
      };
    },
    read: (json) => json?.choices?.[0]?.message?.content?.trim() || "",
    error: (json) => json?.error?.message,
  },

  google: {
    name: "Google",
    placeholder: "AIza…",
    request(config, key, prompt, text) {
      return {
        // The key goes in a header, never in the query string.
        url: `${config.apiBase}/models/${config.model}:generateContent`,
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: { systemInstruction: { parts: [{ text: prompt }] }, contents: [{ role: "user", parts: [{ text }] }] },
      };
    },
    read: (json) => json?.candidates?.[0]?.content?.parts?.map((p) => p.text).filter(Boolean).join("").trim() || "",
    error: (json) => json?.error?.message,
  },
};

export const providerList = () => Object.entries(PROVIDERS).map(([id, p]) => ({ id, name: p.name, placeholder: p.placeholder }));

/** Chrome's on-device model, if this browser has it and it is usable. */
export async function builtinStatus() {
  const api = self.Rewriter || self.LanguageModel;
  if (!api?.availability) return { available: false, reason: "This Chrome has no built-in AI." };
  try {
    const state = await api.availability();
    if (state === "unavailable") return { available: false, reason: "Chrome's built-in AI is not available on this device." };
    return { available: true, downloading: state !== "available" };
  } catch {
    return { available: false, reason: "Chrome's built-in AI could not be reached." };
  }
}

async function runBuiltin(kind, text) {
  const prompt = PROMPTS[kind];
  if (self.Rewriter?.create) {
    const rewriter = await self.Rewriter.create({ sharedContext: prompt, tone: "as-is", length: "as-is" });
    try {
      return (await rewriter.rewrite(text, { context: prompt })).trim();
    } finally {
      rewriter.destroy?.();
    }
  }
  if (self.LanguageModel?.create) {
    const session = await self.LanguageModel.create({ initialPrompts: [{ role: "system", content: prompt }] });
    try {
      return (await session.prompt(text)).trim();
    } finally {
      session.destroy?.();
    }
  }
  throw new Error("Chrome's built-in AI is not available on this device.");
}

async function runProvider(provider, config, key, kind, text) {
  const spec = PROVIDERS[provider];
  if (!spec) throw new Error("Pick a provider first.");
  if (!key) throw new Error("Add your API key first.");

  const req = spec.request(config, key, PROMPTS[kind], text);
  let res;
  try {
    res = await fetch(req.url, { method: "POST", headers: req.headers, body: JSON.stringify(req.body) });
  } catch {
    return Promise.reject(new Error(`Could not reach ${spec.name}. Check your connection.`));
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = spec.error(json);
    if (res.status === 401 || res.status === 403) throw new Error(`${spec.name} did not accept that key.`);
    throw new Error(detail ? `${spec.name} said: ${detail}` : `${spec.name} returned ${res.status}.`);
  }
  const out = spec.read(json);
  if (!out) throw new Error(`${spec.name} sent nothing back.`);
  return out;
}

/**
 * Rewrites `text`. `writing` is { mode, provider, key } straight from storage.
 * Throws with something a reviewer can act on; never logs the key.
 */
export async function rewrite(writing, config, kind, text) {
  if (!PROMPTS[kind]) throw new Error("Unknown request.");
  if (!text?.trim()) throw new Error("Nothing to rewrite.");

  if (writing.mode === "builtin") {
    const status = await builtinStatus();
    if (!status.available) throw new Error(status.reason);
    return runBuiltin(kind, text);
  }
  if (writing.mode === "key") return runProvider(writing.provider, config[writing.provider] || {}, writing.key, kind, text);
  throw new Error("Writing help is off. Turn it on in Settings.");
}
