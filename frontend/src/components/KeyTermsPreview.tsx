import type { KeyTermsCover } from "@/lib/documents/keyTerms";
import type { TermsDocument, TermsItem } from "@/lib/documents/types";
import { Blank, InlineRuns } from "./NdaPreview";

function Items({ items, depth }: { items: TermsItem[]; depth: number }) {
  return (
    <ol className={depth === 0 ? "mt-6 space-y-5" : "mt-2 space-y-2 pl-6"}>
      {items.map((item, i) => (
        <li key={`${item.label}-${i}`} className="text-justify">
          {depth === 0 ? (
            <h3 className="font-bold text-stone-900">
              {item.label} {item.heading}
            </h3>
          ) : (
            <p>
              {item.label} {item.heading && <strong>{item.heading} </strong>}
              <InlineRuns runs={item.body} />
            </p>
          )}
          {item.children.length > 0 && <Items items={item.children} depth={depth + 1} />}
        </li>
      ))}
    </ol>
  );
}

/** Any document except the Mutual NDA: Key Terms cover page, then the Standard Terms. */
export function KeyTermsPreview({ cover, terms }: { cover: KeyTermsCover; terms: TermsDocument }) {
  return (
    <article className="mx-auto max-w-[8.5in] bg-white px-10 py-12 font-serif text-[15px] leading-relaxed text-stone-800 shadow-lg ring-1 ring-stone-200 sm:px-14">
      <h1 className="text-center text-2xl font-bold text-stone-900">{cover.title}</h1>
      <p className="mt-6 text-sm">{cover.intro}</p>

      <h2 className="mt-6 text-lg font-bold text-stone-900">Key Terms</h2>
      <dl className="mt-3 space-y-4">
        {cover.rows.map((row) => (
          <div key={row.label}>
            <dt className="font-bold text-stone-900">{row.label}</dt>
            <dd className="mt-0.5 whitespace-pre-line">{row.value ?? <Blank label={row.label} />}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-6">{cover.signingStatement}</p>
      <table className="mt-4 w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="w-1/4 border border-stone-300 p-2" />
            {cover.roleLabels.map((label) => (
              <th key={label} className="border border-stone-300 p-2 uppercase">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cover.signatureRows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="border border-stone-300 p-2 text-left font-semibold">
                {row.label}
                {row.hint && <span className="block text-xs font-normal text-stone-500">{row.hint}</span>}
              </th>
              {row.values.map((value, i) => (
                <td key={i} className="h-10 border border-stone-300 p-2 text-center">
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-stone-500">{cover.footer}</p>

      <hr className="my-10 border-stone-300" />

      <h2 className="text-center text-xl font-bold text-stone-900">{terms.title}</h2>
      <Items items={terms.items} depth={0} />
    </article>
  );
}
