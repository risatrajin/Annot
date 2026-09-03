// Every destination BMQ can send to, plus the ones it cannot yet.
//
// ADAPTERS holds the ones that work. CATALOG is what the popup shows, so a
// destination that is planned appears greyed out instead of invisible.

import { asana } from "./asana.js";

export const ADAPTERS = { [asana.id]: asana };

export const CATALOG = [
  { id: "asana", name: "Asana", ready: true },
  { id: "linear", name: "Linear", ready: false },
  { id: "jira", name: "Jira", ready: false },
  { id: "github", name: "GitHub Issues", ready: false },
  { id: "notion", name: "Notion", ready: false },
];

export const adapterFor = (kind) => ADAPTERS[kind] || null;
