import fs from "node:fs";
import path from "node:path";
import { parseStandardTerms } from "@/lib/nda/parseStandardTerms";
import type { StandardTerms } from "@/lib/nda/types";
import { parseNestedTemplate } from "./parseTemplate";
import type { DocumentDef, TermsDocument } from "./types";

// The app lives in frontend/; the registry is owned by the backend and the
// templates (KAN-4) are at the repo root.
const REPO_ROOT = path.join(process.cwd(), "..");
const REGISTRY_PATH = path.join(REPO_ROOT, "backend", "app", "documents", "registry.json");

export interface LoadedDocuments {
  documents: DocumentDef[];
  /** Standard Terms of every "key-terms" document, by id. */
  terms: Record<string, TermsDocument>;
  /** The Mutual NDA's Standard Terms, in their own format. */
  ndaTerms: StandardTerms;
}

/**
 * Reads the registry and every template. Synchronous file reads are
 * deterministic, so Next.js prerenders the page with them at build time; a
 * template that cannot be parsed fails the build.
 */
export function loadDocuments(): LoadedDocuments {
  const read = (file: string) => fs.readFileSync(path.join(REPO_ROOT, file), "utf-8");
  const { documents } = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf-8")) as { documents: DocumentDef[] };

  const nda = documents.find((d) => d.layout === "mutual-nda");
  if (!nda) throw new Error("The registry has no Mutual NDA");
  const terms = Object.fromEntries(
    documents
      .filter((d) => d.layout === "key-terms")
      .map((d) => [d.id, parseNestedTemplate(read(d.template), d.template)]),
  );
  return { documents, terms, ndaTerms: parseStandardTerms(read(nda.template)) };
}
