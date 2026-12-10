import { Document, Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { Run } from '@/lib/model/types';
import { mergeRuns, type PacketLayout } from '@/lib/render/layout';

let registeredFrom: string | null = null;

/** Register Tinos from `base` (a URL path in the browser, a folder in Node). Safe to call repeatedly. */
export function registerFonts(base = '/fonts') {
  if (registeredFrom === base) return;
  registeredFrom = base;
  Font.register({
    family: 'Tinos',
    fonts: [
      { src: `${base}/Tinos-Regular.ttf` },
      { src: `${base}/Tinos-Bold.ttf`, fontWeight: 'bold' },
      { src: `${base}/Tinos-Italic.ttf`, fontStyle: 'italic' },
      { src: `${base}/Tinos-BoldItalic.ttf`, fontWeight: 'bold', fontStyle: 'italic' },
    ],
  });
  // Never hyphenate words across lines.
  Font.registerHyphenationCallback((word) => [word]);
}

const s = StyleSheet.create({
  page: { paddingVertical: 72, paddingHorizontal: 72, fontFamily: 'Tinos', fontSize: 12, lineHeight: 1.2 },
  header: { fontWeight: 'bold', marginBottom: 14 },
  heading: { fontWeight: 'bold', marginBottom: 10 },
  item: { marginBottom: 14 },
  rule: { width: '50%', borderTopWidth: 0.5, borderTopColor: '#000', marginTop: 4, marginBottom: 14 },
});

function runStyle(r: Run) {
  return {
    fontWeight: r.bold ? ('bold' as const) : ('normal' as const),
    fontStyle: r.italic ? ('italic' as const) : ('normal' as const),
    textDecoration: r.underline ? ('underline' as const) : ('none' as const),
    color: r.gray ? '#888888' : '#000000',
  };
}

export function PacketPdf({ layout }: { layout: PacketLayout }) {
  return (
    <Document>
      <Page size="LETTER" style={s.page}>
        {layout.map((b, i) => {
          switch (b.type) {
            case 'header':
              return <View key={i} style={s.header}>{b.lines.map((l, k) => <Text key={k}>{l}</Text>)}</View>;
            case 'heading':
              return <Text key={i} style={s.heading}>{b.text}</Text>;
            case 'pageBreak':
              return <View key={i} break />;
            case 'item':
              // wrap={false}: a question is never split across pages.
              return (
                <View key={i} style={s.item} wrap={false}>
                  {b.kind === 'note' && <View style={s.rule} />}
                  {b.paragraphs.map((p, k) => (
                    <Text key={k}>{mergeRuns(p).map((r, j) => <Text key={j} style={runStyle(r)}>{r.text}</Text>)}</Text>
                  ))}
                </View>
              );
          }
        })}
      </Page>
    </Document>
  );
}
