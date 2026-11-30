"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { sendJson } from "../../lib/client/post";
import Field, { inputProps } from "../auth/Field";
import DatePicker from "../DatePicker";
import Select from "../Select";

const BLOOD = ["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const TYPE_LABEL = { host: "Host", agent: "Agent", member: "Member", admin: "Admin" };

export default function UserActions({ id, approvalStatus, status, isSelf }) {
  const router = useRouter();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const fid = (name) => `${name}-${uid}`;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tempPw, setTempPw] = useState("");
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(null);
  const [fe, setFe] = useState({});
  const [editError, setEditError] = useState("");
  const [saving, setSaving] = useState(false);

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

  async function openEdit() {
    setError("");
    setFe({});
    setEditError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${id}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not load this user.");
      setForm(data.user);
      setEditing(true);
    } catch (err) {
      setError(err.message ?? "Could not load this user.");
    }
    setBusy(false);
  }

  async function saveEdit(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    setSaving(true);
    setFe({});
    setEditError("");
    const { ok, data } = await sendJson(`/api/admin/users/${id}`, { ...values, action: "update" }, "PATCH");
    setSaving(false);
    if (!ok) {
      setFe(data.fieldErrors ?? {});
      return setEditError(data.error ?? "Could not save the changes.");
    }
    setEditing(false);
    setForm(null);
    router.refresh();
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
      <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={openEdit}>Edit</button>
      <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={() => act("resetPassword")}>Reset password</button>
      <button type="button" className="btn btn--ghost btn--small" disabled={busy} onClick={remove}>Delete</button>
      {tempPw && (
        <span className="form__note">
          New temporary password: <code>{tempPw}</code>{" "}
          <button type="button" className="btn btn--ghost btn--small" onClick={copyPw}>{copied ? "Copied" : "Copy"}</button>
        </span>
      )}
      {error && <span className="form__error">{error}</span>}

      {editing && form && (
        <form className="admin-form" onSubmit={saveEdit} noValidate>
          <fieldset className="panel admin-fieldset">
            <legend>Edit user</legend>
            <p className="admin-muted form__field--full">
              {TYPE_LABEL[form.accountType] ?? form.accountType} account · Approval: {form.approvalStatus}
              {" "}— approval changes use the Approve / Reject buttons, and the account type cannot change.
            </p>
            <Field id={fid("fullName")} label="Full name" required error={fe.fullName}><input {...inputProps(fid("fullName"), fe.fullName)} name="fullName" type="text" defaultValue={form.fullName} autoComplete="off" /></Field>
            <Field id={fid("username")} label="Username (unique)" required error={fe.username}><input {...inputProps(fid("username"), fe.username)} name="username" type="text" defaultValue={form.username} autoComplete="off" /></Field>
            <Field id={fid("email")} label="Email address (unique)" required error={fe.email}><input {...inputProps(fid("email"), fe.email)} name="email" type="email" defaultValue={form.email} autoComplete="off" /></Field>
            <Field id={fid("mobile")} label="Mobile / WhatsApp (unique)" required error={fe.mobile}><input {...inputProps(fid("mobile"), fe.mobile)} name="mobile" type="tel" defaultValue={form.mobile} placeholder="+8801XXXXXXXXX" autoComplete="off" /></Field>
            <Field id={fid("status")} label="Status" error={fe.status}>
              <Select {...inputProps(fid("status"), fe.status)} name="status" defaultValue={form.status} options={[{ value: "active", label: "Active" }, { value: "inactive", label: "Inactive" }]} />
            </Field>
          </fieldset>

          <fieldset className="panel admin-fieldset">
            <legend>Personal details</legend>
            <Field id={fid("bloodGroup")} label="Blood group" error={fe.bloodGroup}>
              <Select {...inputProps(fid("bloodGroup"), fe.bloodGroup)} name="bloodGroup" defaultValue={form.bloodGroup} options={BLOOD.map((b) => ({ value: b, label: b || "Not given" }))} />
            </Field>
            <Field id={fid("dateOfBirth")} label="Date of birth" error={fe.dateOfBirth}><DatePicker {...inputProps(fid("dateOfBirth"), fe.dateOfBirth)} name="dateOfBirth" defaultValue={form.dateOfBirth} /></Field>
            <Field id={fid("nidNumber")} label="NID number" error={fe.nidNumber}><input {...inputProps(fid("nidNumber"), fe.nidNumber)} name="nidNumber" type="text" defaultValue={form.nidNumber} autoComplete="off" /></Field>
            <Field id={fid("emergencyContact")} label="Emergency contact" error={fe.emergencyContact}><input {...inputProps(fid("emergencyContact"), fe.emergencyContact)} name="emergencyContact" type="tel" defaultValue={form.emergencyContact} autoComplete="off" /></Field>
            <Field id={fid("presentAddress")} label="Present address" full error={fe.presentAddress}><textarea {...inputProps(fid("presentAddress"), fe.presentAddress)} name="presentAddress" rows={3} defaultValue={form.presentAddress} /></Field>
          </fieldset>

          {form.accountType === "agent" && (
            <fieldset className="panel admin-fieldset admin-fieldset--role">
              <legend>Agent details</legend>
              <Field id={fid("commissionPercent")} label="Commission %" required error={fe.commissionPercent}><input {...inputProps(fid("commissionPercent"), fe.commissionPercent)} name="commissionPercent" type="number" min="0" max="100" step="0.5" defaultValue={form.agent?.commissionPercent ?? ""} /></Field>
              <Field id={fid("payoutNumber")} label="bKash / Nagad number" error={fe.payoutNumber}><input {...inputProps(fid("payoutNumber"), fe.payoutNumber)} name="payoutNumber" type="tel" defaultValue={form.agent?.payoutNumber ?? ""} autoComplete="off" /></Field>
            </fieldset>
          )}

          {form.accountType === "member" && (
            <fieldset className="panel admin-fieldset admin-fieldset--role">
              <legend>Member details</legend>
              <Field id={fid("tier")} label="Member tier" error={fe.tier}>
                <Select {...inputProps(fid("tier"), fe.tier)} name="tier" defaultValue={form.member?.tier ?? "regular"} options={[{ value: "regular", label: "Regular" }, { value: "vip", label: "VIP" }]} />
              </Field>
              <Field id={fid("expiresAt")} label="Membership expiry" error={fe.expiresAt}><DatePicker {...inputProps(fid("expiresAt"), fe.expiresAt)} name="expiresAt" defaultValue={form.member?.expiresAt ?? ""} /></Field>
            </fieldset>
          )}

          {editError && <div className="form__alert" role="alert">{editError}</div>}
          <div className="admin-actions">
            <button type="submit" className="btn btn--primary btn--small" disabled={saving}>{saving ? "Saving…" : "Save changes"}</button>
            <button type="button" className="btn btn--ghost btn--small" disabled={saving} onClick={() => { setEditing(false); setForm(null); }}>Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}
