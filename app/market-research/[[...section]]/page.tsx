import { WorkspaceSectionPage } from "@/components/workspace-section-page";
import { workspaceSections } from "@/lib/workspace-sections";

export const metadata = { title: workspaceSections.market.title };

export default function MarketPage({ params }: { params: Promise<{ section?: string[] }> }) {
  return <WorkspaceSectionPage module={workspaceSections.market} params={params} />;
}
