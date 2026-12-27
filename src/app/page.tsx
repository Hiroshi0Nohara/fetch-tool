import { RecoveryWorkspace } from "@/components/RecoveryWorkspace";
import { getWorkspaceState } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialState = await getWorkspaceState();
  return <RecoveryWorkspace initialState={initialState} />;
}
