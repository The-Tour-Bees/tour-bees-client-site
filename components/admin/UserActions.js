"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendJson } from "../../lib/client/post";

export default function UserActions({ id, approvalStatus, status, isSelf }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tempPw, setTempPw] = useState("");
  const [copied, setCopied] = useState(false);

  async function act(action) {
    setBusy(true);
    setError("");
    setTempPw("");
    const { ok, data } = await sendJson(`/api/admin/users/${id}`, { action }, "PATCH");
    setBusy(false);
    if (!ok) return setError(data.error ?? "Could not update.");
    if (action === "resetPassword" && data.temporaryPassword) {
      setTempPw(data.temporaryPassword);
      return;
    }
    router.refresh();
  }

  async function remove() {
    if (!window.confirm("Delete this user? This cannot be undone.")) return;
    setBusy(true);
    setError("");
    const { ok, data } = await sendJson(`/api/admin/users/${id}`, undefined, "DELETE");
    setBusy(false);
    if (!ok) return setError(data.error ?? "Could not delete.");
    router.refresh();
  }

  async function copyPw() {
    try {
      await navigator.clipboard.writeText(tempPw);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Copy failed — select the password and copy it by hand.");
    }
  }

  if (isSelf) return <span className="admin-muted">You</span>;

  return (
    <div className="admin-actions">
      {approvalStatus === "pending" && (
        <>
          <button type="button" className="btn btn--primary btn--small" disabled={busy} onClick={() => act("approve")}>Approve</button>
          <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("reject")}>Reject</button>
        </>
      )}
      {approvalStatus === "approved" && status === "active" && (
        <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("deactivate")}>Deactivate</button>
      )}
      {approvalStatus === "approved" && status === "inactive" && (
        <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("activate")}>Activate</button>
      )}
      {approvalStatus === "rejected" && (
        <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("approve")}>Approve</button>
      )}
      <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("resetPassword")}>Reset password</button>
      <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={remove}>Delete</button>
      {tempPw && (
        <span className="form__note">
          New temporary password: <code>{tempPw}</code>{" "}
          <button type="button" className="btn btn--ghost btn--small" onClick={copyPw}>{copied ? "Copied" : "Copy"}</button>
        </span>
      )}
      {error && <span className="form__error">{error}</span>}
    </div>
  );
}
