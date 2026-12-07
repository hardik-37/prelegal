import type { DocumentDef } from "@/lib/documents/types";

interface DocumentPickerProps {
  documents: DocumentDef[];
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
}

/** Chooses which supported document is being drafted. */
export function DocumentPicker({ documents, value, onChange, disabled }: DocumentPickerProps) {
  const current = documents.find((d) => d.id === value);
  return (
    <div>
      <label htmlFor="document-type" className="block text-xs font-semibold uppercase tracking-wider text-brand-gray">
        Document type
      </label>
      <select
        id="document-type"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-brand-navy shadow-sm focus:border-brand-blue focus:outline-none focus:ring-2 focus:ring-brand-blue/30 disabled:cursor-wait disabled:opacity-70"
      >
        {documents.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      {current && <p className="mt-1.5 text-xs text-brand-gray">{current.description}</p>}
    </div>
  );
}
