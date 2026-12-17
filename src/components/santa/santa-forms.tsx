"use client";
import { Gift } from "lucide-react";
import { ActionForm, Field, Input, Textarea, Select, Checkbox, SubmitButton } from "@/components/ui/form";
import { createSantaAction, saveWishlistAction, setSantaMatchAction } from "@/server/santa-actions";

export function NewSantaForm() {
  return (
    <ActionForm action={createSantaAction} className="grid gap-4 sm:grid-cols-2">
      <Field label="Name" htmlFor="santa-title"><Input id="santa-title" name="title" defaultValue="Team Secret Santa" maxLength={120} /></Field>
      <Field label="Spending limit" htmlFor="santa-budget" hint="For example: $20"><Input id="santa-budget" name="budget" maxLength={60} /></Field>
      <Field label="Gift swap date" htmlFor="santa-date"><Input id="santa-date" name="exchangeOn" type="date" /></Field>
      <Field label="Notes for everyone" htmlFor="santa-notes" className="sm:col-span-2" hint="Where you're swapping, any rules, etc."><Textarea id="santa-notes" name="notes" rows={3} maxLength={1000} /></Field>
      <div className="sm:col-span-2"><Checkbox name="tellTeam" defaultChecked label="Let the whole team know it's open" description="Sends everyone a notification to join." /></div>
      <div className="sm:col-span-2"><SubmitButton pendingText="Starting…"><Gift className="h-4 w-4" aria-hidden /> Start Secret Santa</SubmitButton></div>
    </ActionForm>
  );
}

export function WishlistForm({ exchangeId, wishlist }: { exchangeId: string; wishlist: string }) {
  return (
    <ActionForm action={saveWishlistAction}>
      <input type="hidden" name="exchangeId" value={exchangeId} />
      <Field label="My wishlist" htmlFor="wishlist" hint="One idea per line. Links are fine. Your Santa sees this, but never who they are to you.">
        <Textarea id="wishlist" name="wishlist" rows={6} maxLength={2000} defaultValue={wishlist} placeholder={"Sour candy\nA cozy hoodie (size M)\nhttps://…"} />
      </Field>
      <div className="mt-3"><SubmitButton pendingText="Saving…">Save wishlist</SubmitButton></div>
    </ActionForm>
  );
}

export function SetMatchForm({ exchangeId, people }: { exchangeId: string; people: { id: string; name: string }[] }) {
  return (
    <ActionForm action={setSantaMatchAction} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <input type="hidden" name="exchangeId" value={exchangeId} />
      <Field label="This person" htmlFor="match-giver">
        <Select id="match-giver" name="giverId" required defaultValue=""><option value="" disabled>Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </Field>
      <Field label="gets a gift for" htmlFor="match-recipient">
        <Select id="match-recipient" name="recipientId" required defaultValue=""><option value="" disabled>Choose…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
      </Field>
      <SubmitButton variant="secondary" pendingText="Saving…">Set match</SubmitButton>
    </ActionForm>
  );
}
