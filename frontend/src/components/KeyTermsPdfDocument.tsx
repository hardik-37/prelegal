import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { KeyTermsCover } from "@/lib/documents/keyTerms";
import type { TermsDocument, TermsItem } from "@/lib/documents/types";
import { Runs } from "./NdaPdfDocument";

// Loaded only in the browser, on demand, when the user downloads the PDF.

const styles = StyleSheet.create({
  page: { paddingVertical: 56, paddingHorizontal: 64, fontFamily: "Times-Roman", fontSize: 10.5, lineHeight: 1.45 },
  title: { fontFamily: "Times-Bold", fontSize: 18, textAlign: "center", marginBottom: 14 },
  heading: { fontFamily: "Times-Bold", fontSize: 13, marginTop: 8, marginBottom: 6 },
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
  section: { fontFamily: "Times-Bold", fontSize: 11.5, marginTop: 8, marginBottom: 4 },
  clause: { marginBottom: 5, textAlign: "justify" },
  bold: { fontFamily: "Times-Bold" },
});

const BLANK_LINE = "______________________________";

function Items({ items, depth }: { items: TermsItem[]; depth: number }) {
  return items.map((item, i) =>
    depth === 0 ? (
      <View key={i}>
        <Text style={styles.section} minPresenceAhead={40}>{`${item.label} ${item.heading ?? ""}`}</Text>
        <Items items={item.children} depth={1} />
      </View>
    ) : (
      <View key={i} style={{ paddingLeft: (depth - 1) * 18 }}>
        <Text style={styles.clause}>
          {`${item.label} `}
          {item.heading && <Text style={styles.bold}>{`${item.heading} `}</Text>}
          <Runs runs={item.body} />
        </Text>
        <Items items={item.children} depth={depth + 1} />
      </View>
    ),
  );
}

/** Any document except the Mutual NDA as a PDF: Key Terms, then Standard Terms on a new page. */
export function KeyTermsPdfDocument({ cover, terms }: { cover: KeyTermsCover; terms: TermsDocument }) {
  const partyWidth = `${74 / cover.roleLabels.length}%`;
  return (
    <Document title={cover.title} subject={cover.title} creator="Prelegal">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{cover.title}</Text>
        <Text style={styles.intro}>{cover.intro}</Text>
        <Text style={styles.heading}>Key Terms</Text>

        {cover.rows.map((row) => (
          <View key={row.label} style={styles.field} wrap={false}>
            <Text style={styles.fieldHeading}>{row.label}</Text>
            <Text style={row.value ? undefined : styles.blank}>{row.value ?? BLANK_LINE}</Text>
          </View>
        ))}

        <Text style={{ marginTop: 6 }}>{cover.signingStatement}</Text>
        <View style={styles.table} wrap={false}>
          <View style={styles.row}>
            <Text style={[styles.cell, styles.labelCell]} />
            {cover.roleLabels.map((label) => (
              <Text key={label} style={[styles.cell, styles.partyCell, styles.bold, { width: partyWidth }]}>
                {label.toUpperCase()}
              </Text>
            ))}
          </View>
          {cover.signatureRows.map((row) => (
            <View key={row.label} style={styles.row}>
              <Text style={[styles.cell, styles.labelCell]}>
                {row.label}
                {row.hint && <Text style={styles.hint}>{`\n${row.hint}`}</Text>}
              </Text>
              {row.values.map((value, i) => (
                <Text key={i} style={[styles.cell, styles.partyCell, { width: partyWidth }]}>
                  {value}
                </Text>
              ))}
            </View>
          ))}
        </View>
        <Text style={styles.footer}>{cover.footer}</Text>
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{terms.title}</Text>
        <Items items={terms.items} depth={0} />
      </Page>
    </Document>
  );
}
