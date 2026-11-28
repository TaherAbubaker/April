import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { ChatView } from "@/components/chat/chat-view";
import { getChatSnapshot } from "@/features/chat/server";
import { getAppContext, getUserSettings } from "@/features/identity/server";

export const metadata: Metadata = { title: "Chat" };

async function ChatContent() {
  const { viewer, partner } = await getAppContext();
  const [snapshot, settings] = await Promise.all([getChatSnapshot(viewer.roomId, partner?.id ?? null), getUserSettings()]);
  return (
    <>
      <PageHeader title="Chat" subtitle={partner ? `Just you and ${partner.displayName}.` : "Your person will show up here once they join."} />
      <ChatView
        roomId={viewer.roomId}
        me={{ id: viewer.id, name: viewer.displayName }}
        partner={partner ? { id: partner.id, name: partner.displayName } : null}
        initialMessages={snapshot.messages}
        initialPartnerReadAt={snapshot.partnerReadAt}
        scene={{
          me: { id: viewer.id, name: viewer.displayName, avatar: viewer.avatar },
          partner: partner ? { id: partner.id, name: partner.displayName, avatar: partner.avatar } : null,
          reduceMotion: settings.reduceMotion,
        }}
      />
    </>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ChatContent />
    </Suspense>
  );
}
