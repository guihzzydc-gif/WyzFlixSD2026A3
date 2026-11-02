import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { getSelectedProfileId } from "@/lib/profile-security";
import SettingsContent from "./settings-content";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/auth");

  let profileId: string | null = null;
  try {
    profileId = await getSelectedProfileId(session.id);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "PROFILE_LOCKED") throw error;
  }
  if (!profileId) redirect("/profiles");

  return <SettingsContent />;
}
