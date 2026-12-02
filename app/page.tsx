import { AssetWorkspace } from "@/components/asset-workspace";
import { authenticatedOwner } from "@/lib/employee-session";

export default async function Home() {
  return <AssetWorkspace showOwnerTools={await authenticatedOwner()} />;
}
