"use client";

import { useEffect, useMemo, useState } from "react";
import { buildCoverPage, defaultFormData, pdfFilename, todayIso } from "@/lib/nda/coverPage";
import type { NdaFormData, StandardTerms } from "@/lib/nda/types";
import { NdaForm } from "./NdaForm";
import { NdaPreview } from "./NdaPreview";

/** Form on the left, live preview of the completed Mutual NDA on the right. */
export function NdaCreator({ terms }: { terms: StandardTerms }) {
  const [data, setData] = useState<NdaFormData>(defaultFormData);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The template defaults the Effective Date to today. Read the clock in an
  // effect so it is the user's date, not the date the page was prerendered.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time browser-only default
    setData((d) => (d.effectiveDate ? d : { ...d, effectiveDate: todayIso() }));
  }, []);

  const coverPage = useMemo(() => buildCoverPage(data), [data]);
  const missing = coverPage.fields.filter((f) => f.value === null).map((f) => f.heading);

  async function downloadPdf() {
    setDownloading(true);
    setError(null);
    try {
      // Load the PDF renderer only when needed: it is large and browser-only.
      const [{ pdf }, { NdaPdfDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./NdaPdfDocument"),
      ]);
      const blob = await pdf(<NdaPdfDocument coverPage={coverPage} terms={terms} />).toBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = pdfFilename(data);
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      console.error(err);
      setError("The PDF could not be created. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(380px,460px)_1fr]">
      <aside className="border-b border-stone-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-b-0 lg:border-r">
        <div className="space-y-6 p-6">
          <header>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-700">Prelegal</p>
            <h1 className="mt-1 text-2xl font-semibold text-stone-900">Mutual NDA creator</h1>
            <p className="mt-2 text-sm text-stone-600">
              Fill in the key details. The agreement on the right updates as you type, and you can
              download it as a PDF when you are done.
            </p>
          </header>

          <NdaForm data={data} onChange={setData} />

          <div className="sticky bottom-0 -mx-6 border-t border-stone-200 bg-white/95 px-6 py-4 backdrop-blur">
            <button
              type="button"
              onClick={downloadPdf}
              disabled={downloading}
              className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 disabled:cursor-wait disabled:opacity-70"
            >
              {downloading ? "Preparing PDF…" : "Download PDF"}
            </button>
            {missing.length > 0 && (
              <p className="mt-2 text-xs text-stone-500">
                Still blank: {missing.join(", ")}. You can download now and fill these in by hand.
              </p>
            )}
            {error && (
              <p role="alert" className="mt-2 text-xs text-rose-600">
                {error}
              </p>
            )}
          </div>
        </div>
      </aside>

      <section aria-label="Preview" className="overflow-x-auto bg-stone-100 p-4 sm:p-8">
        <NdaPreview coverPage={coverPage} terms={terms} />
      </section>
    </div>
  );
}
