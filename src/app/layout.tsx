import type { Metadata } from 'next';
import { Atkinson_Hyperlegible, Tinos } from 'next/font/google';
import './globals.css';

const ui = Atkinson_Hyperlegible({ variable: '--font-ui', subsets: ['latin', 'latin-ext'], weight: ['400', '700'], style: ['normal', 'italic'] });
const serif = Tinos({ variable: '--font-serif', subsets: ['latin', 'latin-ext'], weight: ['400', '700'], style: ['normal', 'italic'] });

export const metadata: Metadata = {
  title: 'Packet Builder',
  description: 'Write quiz bowl packets together.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${ui.variable} ${serif.variable} h-full antialiased`}>
      <body className="h-dvh flex flex-col overflow-hidden">{children}</body>
    </html>
  );
}
