import mongoose from "mongoose";
import { z } from "zod";
import User from "../../../../../models/User";
import { begin, handleError, json } from "../../../../../lib/auth/api";
import { apiUser } from "../../../../../lib/auth/guard";
import { generateTempPassword, hashPassword, normalizeMobile } from "../../../../../lib/auth/password";

export const dynamic = "force-dynamic";

const text = (max) => z.string().trim().max(max);
const date = z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")]).default("");

// The simple actions carry no profile fields, so extra keys pass through and
// "update" is validated separately against updateSchema below — that keeps
// its field errors as specific as the create form's.
const schema = z.looseObject({
  action: z.enum(["approve", "reject", "activate", "deactivate", "resetPassword", "update"]),
});

// Mirrors the create schema in ../route.js, minus accountType: an account's
// type never changes after creation, so it is not accepted here.
const updateSchema = z.object({
  fullName: text(120).min(2, "Please enter the full name"),
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_.-]{3,30}$/, "3 to 30 letters, numbers, dot, dash or underscore"),
  email: z.email("Enter a valid email address").transform((v) => v.toLowerCase()),
  mobile: z.string().transform(normalizeMobile).pipe(z.string().regex(/^\+?[0-9]{7,15}$/, "Enter a valid mobile number")),
  bloodGroup: z.enum(["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]).default(""),
  dateOfBirth: date,
  nidNumber: text(30).default(""),
  presentAddress: text(300).default(""),
  emergencyContact: text(30).default(""),
  commissionPercent: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).max(100).optional()),
  payoutNumber: text(30).default(""),
  tier: z.enum(["regular", "vip"]).default("regular"),
  expiresAt: date,
  status: z.enum(["active", "inactive"]).default("active"),
});

// Everything the admin edit form may see and change. Password material and
// sign-in bookkeeping never leave the server.
const editableUser = (u) => ({
  id: String(u._id),
  accountType: u.accountType,
  fullName: u.fullName,
  username: u.username,
  email: u.email,
  mobile: u.mobile,
  bloodGroup: u.bloodGroup ?? "",
  dateOfBirth: u.dateOfBirth ?? "",
  nidNumber: u.nidNumber ?? "",
  presentAddress: u.presentAddress ?? "",
  emergencyContact: u.emergencyContact ?? "",
  status: u.status,
  approvalStatus: u.approvalStatus,
  ...(u.accountType === "agent" && {
    agent: { commissionPercent: u.agent?.commissionPercent ?? "", payoutNumber: u.agent?.payoutNumber ?? "" },
  }),
  ...(u.accountType === "member" && {
    member: { tier: u.member?.tier ?? "regular", expiresAt: u.member?.expiresAt ?? "" },
  }),
});

export async function GET(request, { params }) {
  try {
    const { error } = await apiUser(["admin"]);
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return json({ error: "User not found." }, 404);

    const user = await User.findById(id);
    if (!user) return json({ error: "User not found." }, 404);
    return json({ user: editableUser(user) });
  } catch (err) {
    return handleError(err);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { data, response } = await begin(request, schema);
    if (response) return response;

    const { user: admin, error } = await apiUser(["admin"]);
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return json({ error: "User not found." }, 404);

    const user = await User.findById(id);
    if (!user) return json({ error: "User not found." }, 404);
    if (String(user._id) === String(admin._id) && data.action !== "activate") {
      return json({ error: "You cannot change your own account here." }, 400);
    }

    if (data.action === "resetPassword") {
      // Temporary passwords are only ever shown once (at creation), so an
      // admin reset is the recovery path: issue a fresh one and return it in
      // this response for the admin to hand over. The user must change it at
      // their next sign-in.
      const temporaryPassword = generateTempPassword();
      user.passwordHash = await hashPassword(temporaryPassword);
      user.mustChangePassword = true;
      user.failedLogins = 0;
      user.lockedUntil = null;
      await user.save();
      return json({ ok: true, temporaryPassword });
    }

    if (data.action === "update") {
      const parsed = updateSchema.safeParse(data);
      if (!parsed.success) {
        const fieldErrors = Object.fromEntries(
          Object.entries(z.flattenError(parsed.error).fieldErrors).map(([k, v]) => [k, v[0]]),
        );
        return json({ error: "Please check the highlighted fields.", fieldErrors }, 400);
      }
      const d = parsed.data;
      if (user.accountType === "agent" && d.commissionPercent == null) {
        return json(
          { error: "Please check the highlighted fields.", fieldErrors: { commissionPercent: "Enter the agent's commission" } },
          400,
        );
      }

      user.fullName = d.fullName;
      user.username = d.username;
      user.email = d.email;
      user.mobile = d.mobile;
      user.bloodGroup = d.bloodGroup;
      user.dateOfBirth = d.dateOfBirth;
      user.nidNumber = d.nidNumber;
      user.presentAddress = d.presentAddress;
      user.emergencyContact = d.emergencyContact;
      user.status = d.status;
      // Role details only apply to the account's own (fixed) type.
      if (user.accountType === "agent") {
        user.agent = { commissionPercent: d.commissionPercent, payoutNumber: d.payoutNumber };
      }
      if (user.accountType === "member") {
        user.member = { tier: d.tier, expiresAt: d.expiresAt };
      }

      try {
        await user.save();
      } catch (err) {
        if (err?.code === 11000) {
          const field = Object.keys(err.keyPattern ?? {})[0] ?? "username";
          return json({ error: "Please check the highlighted fields.", fieldErrors: { [field]: `That ${field} is already used` } }, 409);
        }
        throw err;
      }
      return json({ ok: true, user: editableUser(user) });
    }

    if (data.action === "approve") {
      user.approvalStatus = "approved";
      user.status = "active";
    } else if (data.action === "reject") {
      user.approvalStatus = "rejected";
      user.status = "inactive";
    } else if (data.action === "activate") {
      if (user.approvalStatus !== "approved") return json({ error: "Approve this account first." }, 400);
      user.status = "active";
    } else {
      user.status = "inactive";
    }
    await user.save();
    return json({ ok: true, approvalStatus: user.approvalStatus, status: user.status });
  } catch (err) {
    return handleError(err);
  }
}

export async function DELETE(request, { params }) {
  try {
    const { user: admin, error } = await apiUser(["admin"]);
    if (error) return error;

    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return json({ error: "User not found." }, 404);

    const user = await User.findById(id);
    if (!user) return json({ error: "User not found." }, 404);
    if (String(user._id) === String(admin._id)) {
      return json({ error: "You cannot delete your own account." }, 400);
    }
    if (user.accountType === "admin") {
      return json({ error: "Admin accounts cannot be deleted here." }, 400);
    }

    await user.deleteOne();
    return json({ ok: true });
  } catch (err) {
    return handleError(err);
  }
}
