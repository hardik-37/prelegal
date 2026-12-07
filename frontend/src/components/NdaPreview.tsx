import type { CoverPage, Inline, StandardTerms } from "@/lib/nda/types";

export function InlineRuns({ runs }: { runs: Inline[] }) {
  return runs.map((run, i) => {
    switch (run.kind) {
      case "bold":
        return <strong key={i}>{run.text}</strong>;
      case "variable":
        return (
          <span key={i} className="rounded-sm bg-amber-100 px-0.5 text-stone-900" title="Defined on the Cover Page">
            {run.text}
          </span>
        );
      case "link":
        return (
          <a key={i} href={run.href} target="_blank" rel="noreferrer" className="text-brand-blue underline">
            {run.text}
          </a>
        );
      default:
        return run.text;
    }
  });
}

export function Blank({ label }: { label: string }) {
  return <span className="rounded-sm bg-rose-50 px-1 italic text-rose-600">[{label}]</span>;
}

/** The completed Mutual NDA as it will appear in the PDF: Cover Page then Standard Terms. */
export function NdaPreview({ coverPage, terms }: { coverPage: CoverPage; terms: StandardTerms }) {
  return (
    <article className="mx-auto max-w-[8.5in] bg-white px-10 py-12 font-serif text-[15px] leading-relaxed text-stone-800 shadow-lg ring-1 ring-stone-200 sm:px-14">
      <h1 className="text-center text-2xl font-bold text-stone-900">{coverPage.title}</h1>
      <p className="mt-6 text-sm">{coverPage.intro}</p>

      <dl className="mt-6 space-y-4">
        {coverPage.fields.map((field) => (
          <div key={field.heading}>
            <dt className="font-bold text-stone-900">
              {field.heading}
              {field.hint && <span className="ml-2 text-xs font-normal text-stone-500">{field.hint}</span>}
            </dt>
            <dd className="mt-0.5 whitespace-pre-line">{field.value ?? <Blank label={field.heading} />}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-6">{coverPage.signingStatement}</p>

      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="w-1/4 border border-stone-300 p-2" />
            <th className="border border-stone-300 p-2">PARTY 1</th>
            <th className="border border-stone-300 p-2">PARTY 2</th>
          </tr>
        </thead>
        <tbody>
          {coverPage.signatureRows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="border border-stone-300 p-2 text-left font-semibold">
                {row.label}
                {row.hint && <span className="block text-xs font-normal text-stone-500">{row.hint}</span>}
              </th>
              <td className="h-10 border border-stone-300 p-2 text-center">{row.party1}</td>
              <td className="h-10 border border-stone-300 p-2 text-center">{row.party2}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-stone-500">{coverPage.footer}</p>

      <hr className="my-10 border-stone-300" />

      <h2 className="text-center text-xl font-bold text-stone-900">{terms.title}</h2>
      <ol className="mt-6 space-y-4">
        {terms.clauses.map((clause) => (
          <li key={clause.number} className="text-justify">
            {clause.number}. <strong>{clause.heading}</strong>. <InlineRuns runs={clause.body} />
          </li>
        ))}
      </ol>
      <p className="mt-6 text-xs text-stone-500">
        <InlineRuns runs={terms.footer} />
      </p>
    </article>
  );
}
