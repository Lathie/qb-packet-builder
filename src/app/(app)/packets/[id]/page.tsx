export default async function PacketPage({ params }: PageProps<'/packets/[id]'>) {
  const { id } = await params;
  return <main className="p-6">Packet {id}</main>;
}
