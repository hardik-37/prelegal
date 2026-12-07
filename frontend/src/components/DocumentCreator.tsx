"use client";

import { useEffect, useMemo, useState } from "react";
import { ChatError, GREETING, sendChat, type ChatMessage } from "@/lib/documents/chat";
import { carryOver, initialFields, missingFields, withToday } from "@/lib/documents/fields";
import { buildKeyTerms, documentFilename } from "@/lib/documents/keyTerms";
import type { LoadedDocuments } from "@/lib/documents/loadDocuments";
import { toNdaFormData } from "@/lib/documents/ndaAdapter";
import type { DocumentFields } from "@/lib/documents/types";
import { buildCoverPage, pdfFilename, todayIso } from "@/lib/nda/coverPage";
import { DocumentChat } from "./DocumentChat";
import { DocumentPicker } from "./DocumentPicker";
import { KeyTermsPreview } from "./KeyTermsPreview";
import { NdaPreview } from "./NdaPreview";

const START_DOCUMENT = "mutual-nda";

/** Chat with the AI on the left, live preview of the chosen document on the right. */
export function DocumentCreator({ documents, terms, ndaTerms }: LoadedDocuments) {
  const [docId, setDocId] = useState(START_DOCUMENT);
  // Each document keeps its own fields, so switching back loses nothing.
  const [fieldsByDoc, setFieldsByDoc] = useState<Record<string, DocumentFields>>(() =>
    Object.fromEntries(documents.map((d) => [d.id, initialFields(d)])),
  );
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: "assistant", content: GREETING }]);
  const [pending, setPending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Templates default some dates to today. Read the clock in an effect so it is
  // the user's date, not the date the page was prerendered.
  useEffect(() => {
    const today = todayIso();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time browser-only default
    setFieldsByDoc((all) => Object.fromEntries(documents.map((d) => [d.id, withToday(d, all[d.id], today)])));
  }, [documents]);

  const doc = documents.find((d) => d.id === docId) ?? documents[0];
  const fields = fieldsByDoc[doc.id];
  const isNda = doc.layout === "mutual-nda";
  const ndaCover = useMemo(() => (isNda ? buildCoverPage(toNdaFormData(fields)) : null), [isNda, fields]);
  const keyTerms = useMemo(() => (isNda ? null : buildKeyTerms(doc, fields)), [isNda, doc, fields]);
  // The NDA's cover page knows which of its terms are optional (e.g. Modifications).
  const missing = ndaCover
    ? ndaCover.fields.filter((f) => f.value === null).map((f) => f.heading)
    : missingFields(doc, fields);

  function switchDocument(id: string) {
    const target = documents.find((d) => d.id === id);
    if (!target || target.id === doc.id || pending) return;
    const { fields: carried, carried: labels } = carryOver(doc, fields, target, fieldsByDoc[target.id]);
    setFieldsByDoc((all) => ({ ...all, [target.id]: carried }));
    setDocId(target.id);
    setChatError(null);
    const note = labels.length > 0 ? ` Carried over: ${labels.join(", ")}.` : "";
    setMessages((all) => [
      ...all,
      { role: "assistant", notice: true, content: `Switched to the ${target.name}.${note}` },
    ]);
  }

  async function send(text: string): Promise<boolean> {
    const history: ChatMessage[] = [...messages, { role: "user", content: text }];
    setMessages(history);
    setChatError(null);
    setPending(true);
    try {
      const turn = await sendChat(doc.id, history, fields);
      setFieldsByDoc((all) => ({ ...all, [turn.documentId]: turn.fields }));
      setMessages([
        ...history,
        { role: "assistant", content: turn.reply, ...(turn.suggestedDocument && { suggestion: turn.suggestedDocument }) },
      ]);
      return true;
    } catch (err) {
      // Take the failed message out of the conversation and give it back to the
      // user to retry, so it is not resent with every later message.
      setMessages(messages);
      const known = err instanceof ChatError;
      if (!known) console.error(err);
      setChatError(known ? err.message : "Something went wrong. Please try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  async function downloadPdf() {
    setDownloading(true);
    setPdfError(null);
    try {
      // Load the PDF renderer only when needed: it is large and browser-only.
      const { pdf } = await import("@react-pdf/renderer");
      let blob: Blob;
      let filename: string;
      if (ndaCover) {
        const { NdaPdfDocument } = await import("./NdaPdfDocument");
        blob = await pdf(<NdaPdfDocument coverPage={ndaCover} terms={ndaTerms} />).toBlob();
        filename = pdfFilename(toNdaFormData(fields));
      } else {
        const { KeyTermsPdfDocument } = await import("./KeyTermsPdfDocument");
        blob = await pdf(<KeyTermsPdfDocument cover={keyTerms!} terms={terms[doc.id]} />).toBlob();
        filename = documentFilename(doc, fields);
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      console.error(err);
      setPdfError("The PDF could not be created. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="grid flex-1 lg:grid-cols-[minmax(380px,460px)_1fr]">
      <aside className="flex flex-col border-b border-stone-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <header className="shrink-0 space-y-4 border-b border-stone-200 p-6">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-blue">Prelegal</p>
            <h1 className="mt-1 text-2xl font-semibold text-brand-navy">{doc.shortName} creator</h1>
            <p className="mt-2 text-sm text-brand-gray">
              Answer the assistant&apos;s questions. The agreement on the right fills in as you chat,
              and you can download it as a PDF at any time.
            </p>
          </div>
          <DocumentPicker documents={documents} value={doc.id} onChange={switchDocument} disabled={pending} />
        </header>

        <DocumentChat
          messages={messages}
          pending={pending}
          error={chatError}
          onSend={send}
          documents={documents}
          currentDocument={doc.id}
          onSwitch={switchDocument}
        />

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
          {pdfError && (
            <p role="alert" className="mt-2 text-xs text-rose-600">
              {pdfError}
            </p>
          )}
        </div>
      </aside>

      <section aria-label="Preview" className="overflow-x-auto bg-stone-100 p-4 sm:p-8">
        {ndaCover ? (
          <NdaPreview coverPage={ndaCover} terms={ndaTerms} />
        ) : (
          <KeyTermsPreview cover={keyTerms!} terms={terms[doc.id]} />
        )}
      </section>
    </div>
  );
}
