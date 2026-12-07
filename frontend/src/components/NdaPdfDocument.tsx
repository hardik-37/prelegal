import { Document, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { CoverPage, Inline, StandardTerms } from "@/lib/nda/types";

// Loaded only in the browser, on demand, when the user downloads the PDF.

const styles = StyleSheet.create({
  page: { paddingVertical: 56, paddingHorizontal: 64, fontFamily: "Times-Roman", fontSize: 10.5, lineHeight: 1.45 },
  title: { fontFamily: "Times-Bold", fontSize: 18, textAlign: "center", marginBottom: 14 },
  intro: { fontSize: 9.5, marginBottom: 12 },
  field: { marginBottom: 9 },
  fieldHeading: { fontFamily: "Times-Bold", fontSize: 11 },
  hint: { fontFamily: "Times-Italic", fontSize: 8.5, color: "#666" },
  blank: { color: "#999" },
  table: { marginTop: 8, borderTopWidth: 1, borderLeftWidth: 1, borderColor: "#888" },
  row: { flexDirection: "row" },
  cell: { borderRightWidth: 1, borderBottomWidth: 1, borderColor: "#888", padding: 5, minHeight: 26, justifyContent: "center" },
  labelCell: { width: "26%", fontFamily: "Times-Bold" },
  partyCell: { width: "37%", textAlign: "center" },
  footer: { fontSize: 8, color: "#666", marginTop: 10 },
  clause: { marginBottom: 7, textAlign: "justify" },
  bold: { fontFamily: "Times-Bold" },
  link: { color: "#3730a3" },
});

const BLANK_LINE = "______________________________";

export function Runs({ runs }: { runs: Inline[] }) {
  return runs.map((run, i) => {
    switch (run.kind) {
      case "bold":
        return <Text key={i} style={styles.bold}>{run.text}</Text>;
      case "link":
        return <Link key={i} src={run.href} style={styles.link}>{run.text}</Link>;
      default:
        return run.text;
    }
  });
}

/** The completed Mutual NDA as a PDF: Cover Page, then Standard Terms on a new page. */
export function NdaPdfDocument({ coverPage, terms }: { coverPage: CoverPage; terms: StandardTerms }) {
  return (
    <Document title={coverPage.title} subject="Mutual Non-Disclosure Agreement" creator="Prelegal">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{coverPage.title}</Text>
        <Text style={styles.intro}>{coverPage.intro}</Text>

        {coverPage.fields.map((field) => (
          <View key={field.heading} style={styles.field} wrap={false}>
            <Text style={styles.fieldHeading}>
              {field.heading}
              {field.hint && <Text style={styles.hint}>{`   ${field.hint}`}</Text>}
            </Text>
            <Text style={field.value ? undefined : styles.blank}>{field.value ?? BLANK_LINE}</Text>
          </View>
        ))}

        <Text style={{ marginTop: 6 }}>{coverPage.signingStatement}</Text>
        <View style={styles.table} wrap={false}>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.labelCell]} />
            <Text style={[styles.cell, styles.partyCell, styles.bold]}>PARTY 1</Text>
            <Text style={[styles.cell, styles.partyCell, styles.bold]}>PARTY 2</Text>
          </View>
          {coverPage.signatureRows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Text style={[styles.cell, styles.labelCell]}>
                {row.label}
                {row.hint && <Text style={styles.hint}>{`\n${row.hint}`}</Text>}
              </Text>
              <Text style={[styles.cell, styles.partyCell]}>{row.party1}</Text>
              <Text style={[styles.cell, styles.partyCell]}>{row.party2}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.footer}>{coverPage.footer}</Text>
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{terms.title}</Text>
        {terms.clauses.map((clause) => (
          <Text key={clause.number} style={styles.clause}>
            {`${clause.number}. `}
            <Text style={styles.bold}>{clause.heading}</Text>
            {". "}
            <Runs runs={clause.body} />
          </Text>
        ))}
        <Text style={styles.footer}>
          <Runs runs={terms.footer} />
        </Text>
      </Page>
    </Document>
  );
}
