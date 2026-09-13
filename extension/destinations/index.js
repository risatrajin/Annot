// Every destination Annot can send to, plus the ones it cannot yet.
//
// ADAPTERS holds the ones that work. CATALOG is what Connect lists, so a
// destination that is planned appears greyed out instead of invisible.

import { asana } from "./asana.js";
import { gdocs } from "./gdocs.js";
import { notion } from "./notion.js";
import { clickup } from "./clickup.js";

export const ADAPTERS = {
  [asana.id]: asana,
  [gdocs.id]: gdocs,
  [notion.id]: notion,
  [clickup.id]: clickup,
};

// Every one of them works. "Coming soon" is gone: a row a reviewer cannot
// press is a row that should not be in the list.
export const CATALOG = [
  { id: "asana", name: "Asana", ready: true },
  { id: "gdocs", name: "Google Docs", ready: true },
  { id: "notion", name: "Notion", ready: true },
  { id: "clickup", name: "ClickUp", ready: true },
];

export const adapterFor = (kind) => ADAPTERS[kind] || null;
