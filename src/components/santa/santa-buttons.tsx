"use client";
import { ConfirmAction } from "@/components/ui/confirm";
import { clearSantaMatchAction, drawSantaAction, endSantaAction, joinSantaAction, leaveSantaAction, undoSantaDrawAction } from "@/server/santa-actions";

export function JoinSantaButton({ id }: { id: string }) {
  return <ConfirmAction trigger="Join Secret Santa" triggerVariant="secondary" triggerSize="md" variant="primary" confirmLabel="Count me in" title="Join Secret Santa?" description="You'll get one teammate to buy a gift for, and someone will get one for you." action={() => joinSantaAction(id)} />;
}
export function LeaveSantaButton({ id }: { id: string }) {
  return <ConfirmAction trigger="Leave" triggerVariant="ghost" confirmLabel="Leave" title="Leave Secret Santa?" description="Your wishlist will be removed. You can join again until names are drawn." action={() => leaveSantaAction(id)} />;
}
export function ClearMatchButton({ id, giverId }: { id: string; giverId: string }) {
  return <ConfirmAction trigger="Remove" triggerVariant="ghost" confirmLabel="Remove" title="Remove this match?" description="This person will be drawn at random instead." action={() => clearSantaMatchAction(id, giverId)} />;
}
export function DrawSantaButton({ id, count }: { id: string; count: number }) {
  return <ConfirmAction trigger="Draw names" triggerVariant="secondary" triggerSize="md" variant="primary" confirmLabel="Draw names" title="Draw names now?"
    description={`This matches all ${count} people, closes sign-ups and notifies everyone who joined to check their match.`} action={() => drawSantaAction(id)} />;
}
export function UndoDrawButton({ id }: { id: string }) {
  return <ConfirmAction trigger="Undo draw" triggerVariant="ghost" confirmLabel="Undo draw" title="Undo the draw?" description="Everyone's match is cleared and sign-ups reopen. People who already looked will have seen their old match." action={() => undoSantaDrawAction(id)} />;
}
export function EndSantaButton({ id }: { id: string }) {
  return <ConfirmAction trigger="End Secret Santa" triggerVariant="ghost" confirmLabel="End it" title="End this Secret Santa?" description="It disappears for everyone. Do this after the gift swap." action={() => endSantaAction(id)} />;
}
