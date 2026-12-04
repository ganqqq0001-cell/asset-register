import { notFound } from "next/navigation";
import type { WorkspaceSection } from "@/lib/workspace-sections";
import { WorkspaceMenu } from "./workspace-menu";

export async function WorkspaceSectionPage({ module, params }: {
  module: WorkspaceSection;
  params: Promise<{ section?: string[] }>;
}) {
  const { section } = await params;
  if (!section?.length) return <WorkspaceMenu module={module} />;

  const item = section.length === 1 ? module.sections.find(({ slug }) => slug === section[0]) : undefined;
  if (!item) notFound();
  return <WorkspaceMenu module={module} selected={item.title} />;
}
