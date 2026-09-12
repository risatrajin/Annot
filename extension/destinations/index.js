// Every destination Annot can send to, plus the ones it cannot yet.
//
// ADAPTERS holds the ones that work. CATALOG is what Connect lists, so a
// destination that is planned appears greyed out instead of invisible.

import { asana } from "./asana.js";
import { gdocs } from "./gdocs.js";

export const ADAPTERS = { [asana.id]: asana, [gdocs.id]: gdocs };

export const CATALOG = [
  { id: "asana", name: "Asana", ready: true },
  { id: "gdocs", name: "Google Docs", ready: true },
  { id: "notion", name: "Notion", ready: false },
  { id: "clickup", name: "ClickUp", ready: false },
];

export const adapterFor = (kind) => ADAPTERS[kind] || null;
