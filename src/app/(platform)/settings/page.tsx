import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { SignOutButton } from "@/components/layout/app-shell";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { getAppContext, getUserSettings } from "@/features/identity/server";
import { setReduceMotionAction } from "@/features/identity/actions";
import { InviteCard } from "./invite-card";
import { ProfileForm } from "./profile-form";
import { WardrobeCard } from "./wardrobe-card";
import { createClient } from "@/lib/supabase/server";
import { levelForXp } from "@/features/progression/room-level";

export const metadata: Metadata = { title: "Settings" };

async function SettingsContent() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  const supabase = await createClient();
  const { data: prog } = await supabase.from("room_progression").select("xp").eq("room_id", viewer.roomId).single();
  const level = levelForXp(Number(prog?.xp ?? 0));

  return (
    <>
      <PageHeader title="Settings" subtitle="Make April comfortable for you." />
      <div className="grid max-w-3xl gap-5">
        <Card>
          <CardTitle>Your name</CardTitle>
          <div className="mt-4">
            <ProfileForm initialName={viewer.displayName} />
          </div>
        </Card>

        <Card>
          <CardTitle>Wardrobe</CardTitle>
          <WardrobeCard userId={viewer.id} initial={viewer.avatar} level={level} />
        </Card>

        <Card>
          <CardTitle>Comfort</CardTitle>
          <form action={setReduceMotionAction} className="mt-4 flex items-start justify-between gap-4">
            <label className="flex flex-1 cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                name="reduceMotion"
                defaultChecked={settings.reduceMotion}
                className="mt-1 size-5 accent-rose"
              />
              <span>
                <span className="block font-bold">Reduce motion</span>
                <span className="block text-sm text-ink-soft">
                  Avatars move instantly and ambient animation stops. April also follows your device&apos;s setting.
                </span>
              </span>
            </label>
            <button type="submit" className="rounded-md bg-linen px-4 py-2 font-bold text-ink hover:bg-linen-deep">
              Save
            </button>
          </form>
        </Card>

        {viewer.isOwner ? (
          <Card>
            <CardTitle>Invite your person</CardTitle>
            {partner ? (
              <p className="mt-2 text-ink-soft">{partner.displayName} has joined your room. There&apos;s no one left to invite.</p>
            ) : (
              <InviteCard />
            )}
          </Card>
        ) : null}

        <Card>
          <CardTitle>Account</CardTitle>
          <div className="mt-4">
            <SignOutButton />
          </div>
        </Card>
      </div>
    </>
  );
}

export default function SettingsPage() {
  // The signed-in data streams in behind its own boundary so navigating here is instant.
  return (
    <Suspense fallback={<PageSkeleton />}>
      <SettingsContent />
    </Suspense>
  );
}
