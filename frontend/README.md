# Prelegal frontend: Mutual NDA creator

A Next.js app that fills in the Common Paper Mutual NDA (KAN-5). The user enters the
key details in a form, sees the completed agreement update live beside it, and
downloads it as a PDF.

## Running it

```bash
cd frontend
npm install
npm run dev      # http://localhost:3000
```

Other scripts: `npm test` (Vitest unit tests), `npm run lint`, `npm run build`.

## How it works

- `src/app/page.tsx` reads `../templates/Mutual-NDA.md` (the template dataset from
  KAN-4) at build time and parses it with `src/lib/nda/parseStandardTerms.ts` into
  numbered clauses of typed inline runs (text, bold, links and references to
  Cover Page terms).
- `src/lib/nda/coverPage.ts` fills the Cover Page (wording from
  `templates/Mutual-NDA-coverpage.md`) with the form data.
- The same Cover Page and Standard Terms model is drawn twice: as HTML for the
  preview (`NdaPreview.tsx`) and as a PDF (`NdaPdfDocument.tsx`, using
  `@react-pdf/renderer`, loaded in the browser only when the user downloads).
- The Standard Terms keep their original wording. Terms such as *Governing Law*
  are defined by the Cover Page, as in Common Paper's design, and are highlighted
  in the preview.

The templates are © Common Paper, used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
