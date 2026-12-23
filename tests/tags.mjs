// tests/tags.mjs — storage normalisation for study tags.
// Pure helper only: no IndexedDB, no DOM.
import { promoteTags } from "../src/db.js";

let passed = 0;
let failed = 0;
const check = (name, cond, extra = "") => {
  if (cond) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.log(`FAIL ${name} ${extra}`); }
};
const eq = (name, a, b) => check(name, JSON.stringify(a) === JSON.stringify(b), `\n      got ${JSON.stringify(a)} want ${JSON.stringify(b)}`);

export async function run() {
  const trimmed = promoteTags({ id: "q1", tags: ["ambition", " guilt ", "ambition"] });
  eq("top-level tags are trimmed and deduped", trimmed.tags, ["ambition", "guilt"]);

  const blank = promoteTags({ id: "q2", tags: [" ", "", "real"] });
  eq("blank tags are dropped", blank.tags, ["real"]);

  const empty = promoteTags({ id: "c1", tags: [] });
  check("empty tags leave no top-level array", !("tags" in empty));

  const missing = promoteTags({ id: "n1", subject: "Macbeth" });
  check("records without tags are unchanged", !("tags" in missing) && missing.subject === "Macbeth");

  const noMeta = promoteTags({ id: "q3", tags: ["already"] });
  eq("top-level tags are preserved", noMeta.tags, ["already"]);
  check("no meta object is invented", !("meta" in noMeta));

  check("null input is ignored", promoteTags(null) === null);

  return { passed, failed };
}
