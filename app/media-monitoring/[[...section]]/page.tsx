import { WorkspaceSectionPage } from "@/components/workspace-section-page";
import { workspaceSections } from "@/lib/workspace-sections";

export const metadata = { title: workspaceSections.media.title };

export default function MediaPage({ params }: { params: Promise<{ section?: string[] }> }) {
  return <WorkspaceSectionPage module={workspaceSections.media} params={params} />;
}
