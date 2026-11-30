import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export interface GroceryHouseholdContext {
  canonicalUserId: string;
  allUserIds: string[];
  profileMap: Map<string, string>;
}

/**
 * Resolve the canonical grocery-list owner AND all household member IDs/names
 * in at most 2 parallel hops (1 hop for solo users).
 *
 * Previously GET and POST in /api/grocery-list queried `household_members`
 * three separate times sequentially before even reading the grocery list.
 */
export async function getGroceryHouseholdContext(
  admin: AdminClient,
  userId: string,
  includeProfiles = false
): Promise<GroceryHouseholdContext> {
  const { data: membership } = await admin
    .from("household_members")
    .select("household_id")
    .eq("user_id", userId)
    .maybeSingle();

  const allUserIds = [userId];
  const profileMap = new Map<string, string>();

  if (!membership) {
    return { canonicalUserId: userId, allUserIds, profileMap };
  }

  const [{ data: household }, { data: allMembers }] = await Promise.all([
    admin.from("households").select("created_by").eq("id", membership.household_id).maybeSingle(),
    admin.from("household_members").select("user_id").eq("household_id", membership.household_id),
  ]);

  const canonicalUserId = household?.created_by ?? userId;

  if (allMembers) {
    for (const m of allMembers) {
      if (!allUserIds.includes(m.user_id)) allUserIds.push(m.user_id);
    }
  }

  if (includeProfiles) {
    const otherIds = allUserIds.filter((id) => id !== userId);
    if (otherIds.length > 0) {
      const { data: profiles } = await admin
        .from("user_profiles")
        .select("user_id, display_name")
        .in("user_id", otherIds);
      if (profiles) {
        for (const p of profiles) {
          profileMap.set(p.user_id, p.display_name || "Housemate");
        }
      }
    }
  }

  return { canonicalUserId, allUserIds, profileMap };
}

/**
 * Resolve the canonical grocery-list owner for a user.
 *
 * - Solo users (no household membership) → returns `userId` unchanged.
 * - Household members → returns `households.created_by` (the household creator),
 *   which is treated as the single source of truth for the household's
 *   grocery list. Every household member reads/writes to that one list.
 */
export async function getCanonicalListUserId(
  admin: AdminClient,
  userId: string
): Promise<string> {
  const { canonicalUserId } = await getGroceryHouseholdContext(admin, userId, false);
  return canonicalUserId;
}
