"use client";

import { useEffect, useMemo, useState } from "react";
import { buildCoverPage, defaultFormData, pdfFilename, todayIso } from "@/lib/nda/coverPage";
import type { NdaFormData, StandardTerms } from "@/lib/nda/types";
import { NdaChat } from "./NdaChat";
import { NdaPreview } from "./NdaPreview";

/** Chat with the AI on the left, live preview of the completed Mutual NDA on the right. */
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
      <aside className="flex flex-col border-b border-stone-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <header className="shrink-0 border-b border-stone-200 p-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">Prelegal</p>
          <h1 className="mt-1 text-2xl font-semibold text-brand-navy">Mutual NDA creator</h1>
          <p className="mt-2 text-sm text-brand-gray">
            Answer the assistant&apos;s questions. The agreement on the right fills in as you chat,
            and you can download it as a PDF at any time.
          </p>
        </header>

        <NdaChat data={data} onDataChange={setData} />

        <div className="shrink-0 border-t border-stone-200 px-6 py-4">
          <button
            type="button"
            onClick={downloadPdf}
            disabled={downloading}
            className="w-full rounded-md bg-brand-purple px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-brand-purple/40 disabled:cursor-wait disabled:opacity-70"
          >
            {downloading ? "Preparing PDF…" : "Download PDF"}
          </button>
          {missing.length > 0 && (
            <p className="mt-2 text-xs text-brand-gray">
              Still blank: {missing.join(", ")}. You can download now and fill these in by hand.
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-xs text-rose-600">
              {error}
            </p>
          )}
        </div>
      </aside>

      <section aria-label="Preview" className="overflow-x-auto bg-stone-100 p-4 sm:p-8">
        <NdaPreview coverPage={coverPage} terms={terms} />
      </section>
    </div>
  );
}
