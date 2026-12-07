import fs from "node:fs";
import path from "node:path";
import { parseStandardTerms } from "./parseStandardTerms";
import type { StandardTerms } from "./types";

// The app lives in frontend/; the template dataset (KAN-4) is at the repo root.
const TEMPLATE_PATH = path.join(process.cwd(), "..", "templates", "Mutual-NDA.md");

/**
 * Reads the Standard Terms from the template dataset. Synchronous file reads
 * are deterministic, so Next.js prerenders the page with them at build time.
 */
export function loadStandardTerms(): StandardTerms {
  return parseStandardTerms(fs.readFileSync(TEMPLATE_PATH, "utf-8"));
}
