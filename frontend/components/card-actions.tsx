"use client";

import Link from "next/link";
import { Check, EllipsisVertical } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api/client";
import type { CircleCard, PersonCard } from "@/lib/api/types";
import { useToast } from "@/lib/app-context";
import { useAction } from "@/lib/use-query";
import type { LinkLike } from "./intent-link";
import { Banner, Button, ConfirmDialog, cx, Field, Sheet, Textarea } from "./ui";

/** Actions and menus shared by the list cards and the letter (ux.md §12.7), so one rule changes in both. */

function Done({ children }: { children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 font-semibold text-success">
      <Check aria-hidden size={16} strokeWidth={2.5} />
      {children}
    </span>
  );
}
const ROW = "flex flex-wrap items-center gap-2";
/** Discover's card passes IntentLink; the lists keep the plain link. */
type ActionsProps = { className?: string; link?: LinkLike };
const LINK = "inline-flex min-h-11 items-center px-2 underline underline-offset-2";

// --- people ---

export interface PersonHandlers {
  onBlocked?: (id: string) => void;
  /** A request was sent or withdrawn. */
  onRelationship?: (id: string, next: PersonCard["relationship"]) => void;
}

export function usePersonActions(person: PersonCard, { onBlocked, onRelationship }: PersonHandlers) {
  const toast = useToast();
  const action = useAction();
  const [local, setRel] = useState(person.relationship);
  // A caller that listens keeps the state itself, so a card shown twice (list, letter) never goes stale.
  const rel = onRelationship ? person.relationship : local;
  const [menu, setMenu] = useState<null | "menu" | "block" | "report">(null);
  const [reportReason, setReportReason] = useState("");
  const name = person.display_name;

  const change = (next: PersonCard["relationship"]) => {
    setRel(next);
    onRelationship?.(person.id, next);
  };
  const ask = async () => {
    const request = await action.run("ask", () => api.sendRequest(person.id));
    if (!request) return;
    change({ status: "request_sent", request_id: request.id, connection_id: null });
    toast(`Request sent to ${name}. They'll see it in Needs your reply.`);
  };
  const withdraw = async () => {
    if (!rel.request_id) return;
    const id = rel.request_id;
    const ok = await action.run("withdraw", async () => (await api.withdrawRequest(id), true));
    if (!ok) return;
    change({ status: "none", request_id: null, connection_id: null });
    toast(`Request withdrawn. ${name} will no longer see it.`);
  };
  const block = async () => {
    const ok = await action.run("block", () => api.createBlock(person.id));
    if (!ok) return;
    setMenu(null);
    toast(`${name} is blocked. They won't be told.`);
    onBlocked?.(person.id);
  };
  const report = async () => {
    const ok = await action.run("report", () => api.createReport(person.id, reportReason));
    if (!ok) return;
    setMenu(null);
    setReportReason("");
    toast(`Report sent to the admin. ${name} won't be told.`);
  };
  return { name, rel, action, menu, setMenu, reportReason, setReportReason, ask, withdraw, block, report };
}
type PersonCtl = { ctl: ReturnType<typeof usePersonActions> };

export function PersonMenuButton({ ctl, className }: PersonCtl & { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => ctl.setMenu("menu")}
      aria-label={`More options for ${ctl.name}`}
      className={cx("grid size-11 flex-none place-items-center rounded-control text-muted hover:bg-tint", className)}
    >
      <EllipsisVertical aria-hidden size={20} />
    </button>
  );
}

export function PersonError({ ctl: { action, menu } }: PersonCtl) {
  if (!action.error || menu !== null) return null;
  return <Banner tone="error" title="That didn't go through.">{action.error.message} Nothing was sent.</Banner>;
}

export function PersonActions({ ctl: { name, rel, action, ask, withdraw }, className, link: ActionLink = Link }: PersonCtl & ActionsProps) {
  return (
    <div className={cx(ROW, className)}>
      {rel.status === "none" && (
        <Button onClick={ask} busy={action.pending === "ask"}>Ask to connect</Button>
      )}
      {rel.status === "request_sent" && (
        <>
          <Done>Requested</Done>
          <Button variant="quiet" onClick={withdraw} busy={action.pending === "withdraw"}>Withdraw</Button>
        </>
      )}
      {rel.status === "request_received" && (
        <>
          <span className="font-semibold">{name} asked to connect</span>
          <ActionLink href="/connections" className={LINK}>Reply in Connections</ActionLink>
        </>
      )}
      {rel.status === "connected" && (
        <>
          <Done>Connected</Done>
          <ActionLink href={`/connections/${rel.connection_id}`} className={LINK}>Open connection</ActionLink>
        </>
      )}
    </div>
  );
}

export function PersonDialogs({ ctl: { name, action, menu, setMenu, reportReason, setReportReason, block, report } }: PersonCtl) {
  return (
    <>
      <Sheet open={menu === "menu"} onClose={() => setMenu(null)} title={`Options for ${name}`}>
        <div className="space-y-3">
          <Button className="w-full" onClick={() => setMenu("report")}>Report {name} to the admin</Button>
          <Button variant="danger" className="w-full" onClick={() => setMenu("block")}>Block {name}</Button>
          <p className="text-meta text-muted">Neither action is ever shown to {name}.</p>
        </div>
      </Sheet>
      <ConfirmDialog
        open={menu === "block"} onClose={() => setMenu(null)} onConfirm={block}
        title={`Block ${name}?`} confirmLabel={`Block ${name}`} busy={action.pending === "block"}
      >
        <p>You won&apos;t see each other in Discover, event lists or suggestions, and neither of you can send the other a request.</p>
        <p>Any shared contact details are hidden. {name} is not told. You can unblock from Connections.</p>
        {action.error && <Banner tone="error">{action.error.message}</Banner>}
      </ConfirmDialog>
      <Sheet
        open={menu === "report"} onClose={() => setMenu(null)} title={`Report ${name}`}
        footer={
          <>
            <Button variant="quiet" onClick={() => setMenu(null)}>Cancel</Button>
            <Button onClick={report} busy={action.pending === "report"} disabled={!reportReason.trim()}>Send report to the admin</Button>
          </>
        }
      >
        <div className="space-y-3">
          <p>Only the admin sees a report, with your name and reason. {name} is not told.</p>
          <Field label="What happened?" help="Up to 500 characters." error={action.error?.fieldMessage("reason")}>
            {(p) => <Textarea {...p} maxLength={500} value={reportReason} onChange={(e) => setReportReason(e.target.value)} />}
          </Field>
          {action.error && !action.error.fieldMessage("reason") && <Banner tone="error">{action.error.message} Your text is still here.</Banner>}
        </div>
      </Sheet>
    </>
  );
}

// --- circles ---

export interface CircleHandlers {
  /** The viewer joined, asked to join, or left. */
  onMembership?: (id: string, next: CircleCard["my_membership"]) => void;
}

export function useCircleActions(circle: CircleCard, { onMembership }: CircleHandlers) {
  const toast = useToast();
  const action = useAction();
  const [local, setStatus] = useState(circle.my_membership);
  const status = onMembership ? circle.my_membership : local;

  const change = (next: CircleCard["my_membership"]) => {
    setStatus(next);
    onMembership?.(circle.id, next);
  };
  const join = async () => {
    const result = await action.run("join", () => api.joinCircle(circle.id));
    if (!result) return;
    change(result.membership);
    toast(result.membership === "member" ? `You joined ${circle.name}.` : `Asked to join ${circle.name}. The facilitator will reply.`);
  };
  const leave = async () => {
    const wasMember = status === "member";
    const ok = await action.run("leave", async () => (await api.leaveCircle(circle.id), true));
    if (!ok) return;
    change("none");
    toast(wasMember ? `You left ${circle.name}.` : "Request withdrawn.");
  };
  return { circle, status, action, join, leave };
}
type CircleCtl = { ctl: ReturnType<typeof useCircleActions> };

export function CircleError({ ctl: { action } }: CircleCtl) {
  if (!action.error) return null;
  return <Banner tone="error" title="That didn't go through.">{action.error.message}</Banner>;
}

export function CircleActions({ ctl: { circle, status, action, join, leave }, className, link: ActionLink = Link }: CircleCtl & ActionsProps) {
  return (
    <div className={cx(ROW, className)}>
      {status === "none" && (
        <Button onClick={join} busy={action.pending === "join"}>{circle.admission_policy === "open" ? "Join circle" : "Ask to join"}</Button>
      )}
      {status === "applicant" && (
        <>
          <Done>Asked to join</Done>
          <Button variant="quiet" onClick={leave} busy={action.pending === "leave"}>Withdraw</Button>
        </>
      )}
      {status === "member" && (
        <>
          <Done>{circle.i_am_facilitator ? "You facilitate this" : "Member"}</Done>
          <ActionLink href={`/circles/${circle.id}`} className={LINK}>Open circle</ActionLink>
        </>
      )}
    </div>
  );
}
