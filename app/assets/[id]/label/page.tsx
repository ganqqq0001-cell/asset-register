import type { Metadata } from "next";
import { AssetRecord } from "@/components/asset-record";

export const metadata: Metadata = {
  title: "QR 標籤｜智慧財產清冊",
  robots: { index: false, follow: false },
};

export default async function AssetLabelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AssetRecord id={id} label />;
}
