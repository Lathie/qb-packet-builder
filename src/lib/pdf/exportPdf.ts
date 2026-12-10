'use client';
import { createElement } from 'react';
import type { Packet, PacketItem } from '@/lib/model/types';
import { layoutPacket, type PacketLayout } from '@/lib/render/layout';
import { sanitizeFilename } from './filename';

export async function buildPdfBlob(layout: PacketLayout): Promise<Blob> {
  // Loaded on demand: the PDF engine is large and only needed when exporting.
  const [{ pdf }, { PacketPdf, registerFonts }] = await Promise.all([import('@react-pdf/renderer'), import('./PacketPdf')]);
  registerFonts('/fonts');
  return pdf(createElement(PacketPdf, { layout }) as Parameters<typeof pdf>[0]).toBlob();
}

export async function exportPacketPdf(packet: Packet, items: PacketItem[]): Promise<void> {
  const blob = await buildPdfBlob(layoutPacket(packet, items));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(packet.name)}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
