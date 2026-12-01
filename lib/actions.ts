"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RepayMethod, SourceKind } from "@/lib/types";
import {
  confirmSignupEmailHtml,
  confirmSignupEmailText,
  groupInviteEmailHtml,
  groupInviteEmailText,
  magicLinkEmailHtml,
  magicLinkEmailText,
  resetPasswordEmailHtml,
  resetPasswordEmailText,
  sendEmail,
} from "@/lib/email";
import { DEFAULT_CURRENCY, isSupportedCurrency } from "@/lib/money";
import { getInviteLink, parseInviteInput, siteOrigin } from "@/lib/site";
import { monthKeyFromIso, monthRange, todayInTz } from "@/lib/month";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

export async function ensureProfile() {
  const { supabase, user } = await requireUser();
  const email = user.email ?? "";
  const { data: existing } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (!existing) {
    await supabase.from("profiles").insert({
      id: user.id,
      email,
      display_name:
        (user.user_metadata?.display_name as string | undefined) ||
        email.split("@")[0] ||
        "Friend",
      color: "#1f5c4d",
    });
  }
  return user;
}

export async function signInWithMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const next = String(formData.get("next") ?? "/");
  if (!email) return { error: "Enter your email." };

  // Hash-token redirects from Supabase /verify must land on a client page
  // (/auth/confirm). PKCE `code` and our Resend `token_hash` links use /auth/callback.
  const redirectTo = `${siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`;

  // Prefer Resend + admin generateLink (bypasses Supabase 2/hr email limit)
  if (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.RESEND_API_KEY) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email,
        options: { redirectTo },
      });

      if (error) return { error: error.message };

      // Prefer hashed_token → our callback (skips Supabase /verify, which often
      // hangs or returns hash tokens the server route cannot read).
      const hashedToken = data.properties?.hashed_token;
      const actionLink = data.properties?.action_link;
      const signInLink = hashedToken
        ? `${siteOrigin()}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=magiclink&next=${encodeURIComponent(next)}`
        : actionLink;

      if (!signInLink) {
        return { error: "Could not generate a sign-in link." };
      }

      const mailed = await sendEmail({
        to: email,
        subject: "Sign in to Settora",
        html: magicLinkEmailHtml(signInLink),
        text: magicLinkEmailText(),
      });

      if (mailed.error) return { error: mailed.error };
      return { ok: true as const };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { error: message };
    }
  }

  // Fallback: Supabase built-in email (rate-limited ~2/hr on free tier)
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo },
  });
  if (error) return { error: error.message };
  return { ok: true as const };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const MIN_PASSWORD_LENGTH = 8;

function safeNext(value: FormDataEntryValue | null) {
  const next = String(value ?? "/");
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function authCallbackLink(hashedToken: string, type: string, next: string) {
  return `${siteOrigin()}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=${type}&next=${encodeURIComponent(next)}`;
}

function canSendOwnAuthEmail() {
  return Boolean(
    process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.RESEND_API_KEY,
  );
}

export async function signInWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) {
      return {
        error: "Confirm your email first. Check your inbox for the link.",
      };
    }
    return {
      error:
        "Wrong email or password. Signed in with email links before? Use Forgot password to set one.",
    };
  }
  await ensureProfile();
  return { ok: true as const, next: safeNext(formData.get("next")) };
}

export async function signUpWithPassword(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("name") ?? "").trim();
  const next = safeNext(formData.get("next"));
  if (!email) return { error: "Enter your email." };
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `Use a password with at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  const userData = displayName ? { display_name: displayName } : undefined;
  const alreadyRegistered =
    "That email already has an account. Sign in, or use Forgot password.";

  if (canSendOwnAuthEmail()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "signup",
        email,
        password,
        options: {
          data: userData,
          redirectTo: `${siteOrigin()}/auth/confirm?next=${encodeURIComponent(next)}`,
        },
      });
      if (error) {
        return {
          error: /already|registered|exists/i.test(error.message)
            ? alreadyRegistered
            : error.message,
        };
      }
      const hashedToken = data.properties?.hashed_token;
      if (!hashedToken)
        return { error: "Could not create a confirmation link." };

      const mailed = await sendEmail({
        to: email,
        subject: "Confirm your Settora account",
        html: confirmSignupEmailHtml(
          authCallbackLink(hashedToken, "signup", next),
        ),
        text: confirmSignupEmailText(),
      });
      if (mailed.error) return { error: mailed.error };
      return { ok: true as const, confirmEmail: true as const };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: userData,
      emailRedirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    return {
      error: /already|registered|exists/i.test(error.message)
        ? alreadyRegistered
        : error.message,
    };
  }
  if (data.session) {
    await ensureProfile();
    return { ok: true as const, next };
  }
  return { ok: true as const, confirmEmail: true as const };
}

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  if (!email) return { error: "Enter your email." };
  const next = "/auth/reset";

  if (canSendOwnAuthEmail()) {
    try {
      const admin = createAdminClient();
      const { data, error } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
      });
      // Same response whether or not the account exists
      const hashedToken = data?.properties?.hashed_token;
      if (error || !hashedToken) return { ok: true as const };

      const mailed = await sendEmail({
        to: email,
        subject: "Set your Settora password",
        html: resetPasswordEmailHtml(
          authCallbackLink(hashedToken, "recovery", next),
        ),
        text: resetPasswordEmailText(),
      });
      if (mailed.error) return { error: mailed.error };
      return { ok: true as const };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  }

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
  });
  return { ok: true as const };
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      error: `Use a password with at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      error: "You're signed out. Sign in again, or request a new reset link.",
    };
  }
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  await supabase.auth.signOut({ scope: "global" });
  return { ok: true as const };
}

function normalizePaymentContact(formData: FormData) {
  const upiId = String(formData.get("upi_id") ?? "").trim() || null;
  const phone = String(formData.get("phone") ?? "").trim() || null;
  return { upiId, phone };
}

export async function updateProfile(formData: FormData) {
  const name = String(formData.get("name") ?? "")
    .trim()
    .slice(0, 40);
  if (!name) return { error: "Enter your name." };
  const { upiId, phone } = normalizePaymentContact(formData);
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name, upi_id: upiId, phone })
    .eq("id", user.id);

  if (error) return { error: error.message };
  revalidatePath("/", "layout");
  return { ok: true as const };
}

export async function signOutEverywhere() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "global" });
  redirect("/login");
}

export async function updatePaymentContact(formData: FormData) {
  const { upiId, phone } = normalizePaymentContact(formData);
  const groupId = String(formData.get("group_id") ?? "").trim();
  const { supabase, user } = await requireUser();

  const { error } = await supabase
    .from("profiles")
    .update({ upi_id: upiId, phone })
    .eq("id", user.id);

  if (error) return { error: error.message };
  if (groupId) revalidatePath(`/g/${groupId}/people`);
  revalidatePath("/");
  return { ok: true as const };
}

export async function createGroup(formData: FormData): Promise<void> {
  const name = String(formData.get("name") ?? "").trim();
  const currencyRaw = String(formData.get("currency") ?? DEFAULT_CURRENCY)
    .trim()
    .toUpperCase();
  const currency = isSupportedCurrency(currencyRaw)
    ? currencyRaw
    : DEFAULT_CURRENCY;
  if (!name) return;

  const { supabase, user } = await requireUser();
  await ensureProfile();

  const { upiId, phone } = normalizePaymentContact(formData);
  if (upiId || phone) {
    await supabase
      .from("profiles")
      .update({ upi_id: upiId, phone })
      .eq("id", user.id);
  }

  // Soft debounce for double-submit: reuse a same-name group created in the last 15s.
  const recentSince = new Date(Date.now() - 15_000).toISOString();
  const { data: recent } = await supabase
    .from("groups")
    .select("id")
    .eq("created_by", user.id)
    .eq("name", name)
    .gte("created_at", recentSince)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (recent) {
    revalidatePath("/");
    redirect(`/g/${recent.id}`);
  }

  const { data, error } = await supabase
    .from("groups")
    .insert({
      name,
      created_by: user.id,
      currency,
    })
    .select("id")
    .single();

  if (error || !data) return;
  revalidatePath("/");
  redirect(`/g/${data.id}`);
}

export async function joinGroupByCode(formData: FormData): Promise<void> {
  const raw = String(formData.get("code") ?? "").trim();
  const parsed = parseInviteInput(raw);
  if (!parsed?.code) return;

  const { supabase } = await requireUser();
  await ensureProfile();

  const { data, error } = await supabase.rpc("join_group_by_code", {
    code: parsed.code,
  });
  if (error || !data) return;
  revalidatePath("/");
  redirect(`/g/${data}`);
}

export async function joinGroupByCodeValue(code: string) {
  const { supabase } = await requireUser();
  await ensureProfile();
  const { data, error } = await supabase.rpc("join_group_by_code", {
    code: code.trim(),
  });
  if (error) return { error: error.message };
  revalidatePath("/");
  redirect(`/g/${data}`);
}

export async function regenerateInviteCode(groupId: string) {
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("regenerate_invite_code", {
    gid: groupId,
  });
  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}/people`);
  return { ok: true as const, inviteCode: data as string };
}

export async function deleteGroup(groupId: string) {
  const { supabase, user } = await requireUser();

  const { data: group } = await supabase
    .from("groups")
    .select("id, created_by")
    .eq("id", groupId)
    .maybeSingle();
  if (!group) return { error: "Group not found." };

  const { data: membership } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();

  const isOwner = group.created_by === user.id || membership?.role === "owner";
  if (!isOwner) return { error: "Only the group owner can delete this group." };

  // Prefer RPC (ordered deletes + auth). Fall back to admin cascade if RPC missing.
  const { error: rpcError } = await supabase.rpc("delete_group", {
    gid: groupId,
  });

  if (rpcError) {
    try {
      const admin = createAdminClient();
      // Order matters: expenses → payment_sources RESTRICT
      await admin.from("expenses").delete().eq("group_id", groupId);
      await admin.from("payment_sources").delete().eq("group_id", groupId);
      await admin.from("group_members").delete().eq("group_id", groupId);
      const { error: delErr } = await admin
        .from("groups")
        .delete()
        .eq("id", groupId);
      if (delErr) return { error: delErr.message };
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? err.message
            : rpcError.message || "Could not delete group.",
      };
    }
  }

  revalidatePath("/");
  revalidatePath(`/g/${groupId}`);
  redirect("/");
}

export async function sendGroupInviteEmail(groupId: string, email: string) {
  const to = email.trim().toLowerCase();
  if (!to) return { error: "Enter an email address." };

  const { supabase, user } = await requireUser();

  const { data: group } = await supabase
    .from("groups")
    .select("id, name, invite_code")
    .eq("id", groupId)
    .single();
  if (!group) return { error: "Group not found." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name")
    .eq("id", user.id)
    .maybeSingle();

  const inviteLink = getInviteLink(group.id, group.invite_code);
  const inviterName = profile?.display_name || user.email || "A friend";

  const mailed = await sendEmail({
    to,
    subject: `Join ${group.name} on Settora`,
    html: groupInviteEmailHtml({
      groupName: group.name,
      inviteLink,
      inviteCode: group.invite_code,
      inviterName,
    }),
    text: groupInviteEmailText({
      groupName: group.name,
      inviteCode: group.invite_code,
      inviterName,
    }),
  });

  if (mailed.error) return { error: mailed.error };
  return { ok: true as const };
}

export async function addPaymentSource(
  groupId: string,
  input: {
    name: string;
    kind: SourceKind;
    ownerId?: string;
    last4?: string;
    provider?: string;
  },
) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("payment_sources").insert({
    group_id: groupId,
    name: input.name,
    kind: input.kind,
    owner_id: input.ownerId ?? null,
    last4: input.last4 ?? null,
    provider: input.provider ?? null,
  });
  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

export async function addExpense(
  groupId: string,
  input: {
    title: string;
    amountCents: number;
    date: string;
    dueDate: string;
    usedById?: string;
    /** Who actually paid — they approve paybacks. Defaults to the logger. */
    paidById?: string;
    notes?: string;
    splitWith: string[];
    billPaths?: string[];
    /** assigned = equal split now; open = members declare amounts later */
    shareMode?: "assigned" | "open";
    /** Goes on the group's monthly tab: whole group, equal split, due month end */
    onTab?: boolean;
  },
) {
  const { supabase, user } = await requireUser();
  const onTab = Boolean(input.onTab);

  const { data: members } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId);
  const memberIds = (members ?? []).map((m) => m.user_id as string);
  if (!memberIds.includes(user.id)) {
    return { error: "Not a member of this group." };
  }

  const paidById = input.paidById?.trim() || user.id;
  if (!memberIds.includes(paidById)) {
    return { error: "Pick who paid from the group members." };
  }

  const shareMode = onTab || input.shareMode !== "open" ? "assigned" : "open";
  const dueDate = onTab
    ? monthRange(monthKeyFromIso(input.date)).end
    : input.dueDate;
  let splitWith = input.splitWith.filter(Boolean);
  if (onTab) {
    splitWith = memberIds.length > 0 ? memberIds : [paidById];
  }
  if (!splitWith.includes(paidById)) {
    splitWith = [...splitWith, paidById];
  }
  if (splitWith.length === 0)
    return { error: "Split with at least one person." };

  const { data: expense, error } = await supabase
    .from("expenses")
    .insert({
      group_id: groupId,
      title: input.title.trim(),
      amount_cents: input.amountCents,
      date: input.date,
      due_date: dueDate,
      paid_by_id: paidById,
      created_by: user.id,
      used_by_id: input.usedById ?? paidById,
      notes: input.notes?.trim() || null,
      bill_paths: input.billPaths ?? [],
      share_mode: shareMode,
      on_tab: onTab,
    })
    .select("id")
    .single();

  if (error || !expense) return { error: error?.message ?? "Failed to save." };

  let shares: Array<Record<string, unknown>>;

  if (shareMode === "open") {
    // Placeholders: members declare their own amounts later.
    // The person who paid is already covered.
    shares = splitWith.map((personId) => {
      const isPayer = personId === paidById;
      return {
        expense_id: expense.id,
        person_id: personId,
        amount_cents: 0,
        status: isPayer ? "paid" : "open",
        paid_at: isPayer ? input.date : null,
        repaid_with: isPayer ? "paid-the-card" : null,
      };
    });
  } else {
    const base = Math.floor(input.amountCents / splitWith.length);
    const remainder = input.amountCents % splitWith.length;
    shares = splitWith.map((personId, index) => {
      const isPayer = personId === paidById;
      return {
        expense_id: expense.id,
        person_id: personId,
        amount_cents: base + (index < remainder ? 1 : 0),
        status: isPayer ? "paid" : "unpaid",
        paid_at: isPayer ? input.date : null,
        repaid_with: isPayer ? "paid-the-card" : null,
      };
    });
  }

  const { error: shareError } = await supabase.from("shares").insert(shares);
  if (shareError) return { error: shareError.message };

  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

/** Member declares their own share amount on an open bill (awaits approval). */
export async function declareShareAmount(
  groupId: string,
  input: { expenseId: string; amountCents: number },
) {
  const { supabase, user } = await requireUser();

  if (!input.amountCents || input.amountCents <= 0) {
    return { error: "Enter a positive share amount." };
  }

  const { data: expense } = await supabase
    .from("expenses")
    .select("id, group_id, share_mode, amount_cents, paid_by_id")
    .eq("id", input.expenseId)
    .eq("group_id", groupId)
    .maybeSingle();

  if (!expense) return { error: "Expense not found." };
  if (expense.share_mode !== "open") {
    return { error: "This spend uses a fixed split." };
  }
  if (expense.paid_by_id === user.id) {
    return { error: "Creator share is already covered." };
  }
  if (input.amountCents > expense.amount_cents) {
    return { error: "Share cannot exceed the bill total." };
  }

  const { data: share } = await supabase
    .from("shares")
    .select("id, status")
    .eq("expense_id", input.expenseId)
    .eq("person_id", user.id)
    .maybeSingle();

  if (!share) return { error: "You are not on this bill." };
  if (share.status === "paid" || share.status === "pending") {
    return { error: "This share is already in payment flow." };
  }
  if (share.status !== "open" && share.status !== "amount_pending") {
    return { error: "Share amount is already set." };
  }

  const { error } = await supabase
    .from("shares")
    .update({
      amount_cents: input.amountCents,
      status: "amount_pending",
    })
    .eq("id", share.id);

  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

/** Group owner or bill creator approves a self-declared share amount. */
export async function approveShareAmount(
  groupId: string,
  input: { expenseId: string; personId: string },
) {
  const { supabase, user } = await requireUser();

  const { data: expense } = await supabase
    .from("expenses")
    .select("id, paid_by_id, share_mode, group_id")
    .eq("id", input.expenseId)
    .eq("group_id", groupId)
    .maybeSingle();

  if (!expense) return { error: "Expense not found." };
  if (expense.share_mode !== "open") {
    return { error: "This spend uses a fixed split." };
  }

  const { data: group } = await supabase
    .from("groups")
    .select("created_by")
    .eq("id", groupId)
    .maybeSingle();

  const { data: membership } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();

  const isOwner = group?.created_by === user.id || membership?.role === "owner";
  const isBillCreator = expense.paid_by_id === user.id;
  if (!isOwner && !isBillCreator) {
    return {
      error: "Only the group owner or bill creator can approve shares.",
    };
  }

  const { data: share } = await supabase
    .from("shares")
    .select("id, status, amount_cents")
    .eq("expense_id", input.expenseId)
    .eq("person_id", input.personId)
    .maybeSingle();

  if (!share || share.status !== "amount_pending") {
    return { error: "No pending share amount to approve." };
  }
  if (!share.amount_cents || share.amount_cents <= 0) {
    return { error: "Share amount is missing." };
  }

  const { error } = await supabase
    .from("shares")
    .update({ status: "unpaid" })
    .eq("id", share.id);

  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

/** Reject a self-declared share; member can declare again. */
export async function rejectShareAmount(
  groupId: string,
  input: { expenseId: string; personId: string },
) {
  const { supabase, user } = await requireUser();

  const { data: expense } = await supabase
    .from("expenses")
    .select("id, paid_by_id, share_mode")
    .eq("id", input.expenseId)
    .eq("group_id", groupId)
    .maybeSingle();

  if (!expense) return { error: "Expense not found." };
  if (expense.share_mode !== "open") {
    return { error: "This spend uses a fixed split." };
  }

  const { data: group } = await supabase
    .from("groups")
    .select("created_by")
    .eq("id", groupId)
    .maybeSingle();

  const { data: membership } = await supabase
    .from("group_members")
    .select("role")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();

  const isOwner = group?.created_by === user.id || membership?.role === "owner";
  const isBillCreator = expense.paid_by_id === user.id;
  if (!isOwner && !isBillCreator) {
    return { error: "Only the group owner or bill creator can reject shares." };
  }

  const { data: share } = await supabase
    .from("shares")
    .select("id, status")
    .eq("expense_id", input.expenseId)
    .eq("person_id", input.personId)
    .maybeSingle();

  if (!share || share.status !== "amount_pending") {
    return { error: "No pending share amount to reject." };
  }

  const { error } = await supabase
    .from("shares")
    .update({ amount_cents: 0, status: "open" })
    .eq("id", share.id);

  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

export async function claimPayment(
  groupId: string,
  input: { expenseId: string; personId: string; method: RepayMethod },
) {
  const { supabase, user } = await requireUser();

  if (input.personId !== user.id) {
    return { error: "You can only claim payment for your own share." };
  }

  const { data: share, error: shareError } = await supabase
    .from("shares")
    .select("id, status")
    .eq("expense_id", input.expenseId)
    .eq("person_id", input.personId)
    .maybeSingle();

  if (shareError || !share) return { error: "Share not found." };
  if (share.status === "paid") return { error: "Already marked paid." };
  if (share.status === "open" || share.status === "amount_pending") {
    return { error: "Share amount must be approved before claiming payment." };
  }
  if (share.status === "pending") {
    return { error: "A payment claim is already waiting for approval." };
  }

  const { error: claimError } = await supabase.from("payment_claims").insert({
    share_id: share.id,
    claimed_by: user.id,
    method: input.method,
    status: "pending",
  });
  if (claimError) return { error: claimError.message };

  const { error: updateError } = await supabase
    .from("shares")
    .update({ status: "pending", repaid_with: input.method })
    .eq("id", share.id);

  if (updateError) return { error: updateError.message };

  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

export async function approveClaim(
  groupId: string,
  input: { expenseId: string; personId: string },
) {
  const { supabase, user } = await requireUser();

  const { data: expense } = await supabase
    .from("expenses")
    .select("paid_by_id")
    .eq("id", input.expenseId)
    .maybeSingle();

  if (!expense) return { error: "Expense not found." };
  if (expense.paid_by_id !== user.id) {
    return { error: "Only the person who is owed can approve." };
  }

  const { data: share } = await supabase
    .from("shares")
    .select("id, status")
    .eq("expense_id", input.expenseId)
    .eq("person_id", input.personId)
    .maybeSingle();

  if (!share || share.status !== "pending") {
    return { error: "No pending claim to approve." };
  }

  const today = todayInTz();

  await supabase
    .from("payment_claims")
    .update({
      status: "approved",
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("share_id", share.id)
    .eq("status", "pending");

  const { error } = await supabase
    .from("shares")
    .update({ status: "paid", paid_at: today })
    .eq("id", share.id);

  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

export async function rejectClaim(
  groupId: string,
  input: { expenseId: string; personId: string },
) {
  const { supabase, user } = await requireUser();

  const { data: expense } = await supabase
    .from("expenses")
    .select("paid_by_id")
    .eq("id", input.expenseId)
    .maybeSingle();

  if (!expense) return { error: "Expense not found." };
  if (expense.paid_by_id !== user.id) {
    return { error: "Only the person who is owed can reject." };
  }

  const { data: share } = await supabase
    .from("shares")
    .select("id, status")
    .eq("expense_id", input.expenseId)
    .eq("person_id", input.personId)
    .maybeSingle();

  if (!share || share.status !== "pending") {
    return { error: "No pending claim to reject." };
  }

  await supabase
    .from("payment_claims")
    .update({
      status: "rejected",
      resolved_at: new Date().toISOString(),
      resolved_by: user.id,
    })
    .eq("share_id", share.id)
    .eq("status", "pending");

  const { error } = await supabase
    .from("shares")
    .update({ status: "unpaid", repaid_with: null, paid_at: null })
    .eq("id", share.id);

  if (error) return { error: error.message };
  revalidatePath(`/g/${groupId}`);
  return { ok: true as const };
}

export async function claimSettleWith(
  groupId: string,
  otherId: string,
  method: RepayMethod,
  monthKey?: string,
  tabOnly?: boolean,
) {
  const { supabase, user } = await requireUser();

  const { data: expenses } = await supabase
    .from("expenses")
    .select("id, paid_by_id, date, on_tab, shares(id, person_id, status)")
    .eq("group_id", groupId);

  let count = 0;
  for (const expense of expenses ?? []) {
    if (monthKey && String(expense.date).slice(0, 7) !== monthKey) continue;
    if (tabOnly && !expense.on_tab) continue;

    const shares = (expense.shares ?? []) as Array<{
      id: string;
      person_id: string;
      status: string;
    }>;
    for (const share of shares) {
      if (share.status !== "unpaid") continue;
      if (share.person_id !== user.id) continue;
      if (expense.paid_by_id !== otherId) continue;

      await supabase.from("payment_claims").insert({
        share_id: share.id,
        claimed_by: user.id,
        method,
        status: "pending",
      });
      await supabase
        .from("shares")
        .update({ status: "pending", repaid_with: method })
        .eq("id", share.id);
      count += 1;
    }
  }

  revalidatePath(`/g/${groupId}`);
  return { ok: true as const, count };
}

async function requireGroupMember(groupId: string) {
  const { supabase, user } = await requireUser();
  const { data: membership } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!membership) return { error: "Not a member of this group." } as const;
  return { supabase, user };
}

export async function setDailyBudget(groupId: string, amountCents: number) {
  const auth = await requireGroupMember(groupId);
  if ("error" in auth) return auth;
  const { supabase, user } = auth;

  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return { error: "Enter a budget greater than zero." };
  }

  const { error } = await supabase.from("daily_budgets").upsert(
    {
      group_id: groupId,
      user_id: user.id,
      amount_cents: Math.round(amountCents),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "group_id" },
  );
  if (error) return { error: error.message };

  revalidatePath(`/g/${groupId}/daily`);
  return { ok: true as const };
}

export async function addDailyExpense(
  groupId: string,
  input: {
    title: string;
    amountCents: number;
    date: string;
    notes?: string;
    billPaths?: string[];
    items?: Array<{ name: string; amountCents: number }>;
  },
) {
  const auth = await requireGroupMember(groupId);
  if ("error" in auth) return auth;
  const { supabase, user } = auth;

  const title = input.title.trim();
  if (!title) return { error: "Name this expense." };
  if (!Number.isFinite(input.amountCents) || input.amountCents <= 0) {
    return { error: "Enter an amount." };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    return { error: "Pick a valid date." };
  }

  const items = (input.items ?? [])
    .map((item) => ({
      name: item.name.trim(),
      amountCents: Math.round(item.amountCents),
    }))
    .filter((item) => item.name && item.amountCents >= 0);

  if (items.length > 0) {
    const itemsTotal = items.reduce((sum, item) => sum + item.amountCents, 0);
    if (itemsTotal !== Math.round(input.amountCents)) {
      return { error: "Item amounts must add up to the expense total." };
    }
  }

  const { data: expense, error } = await supabase
    .from("daily_expenses")
    .insert({
      group_id: groupId,
      user_id: user.id,
      title,
      amount_cents: Math.round(input.amountCents),
      date: input.date,
      notes: input.notes?.trim() || null,
      bill_paths: input.billPaths ?? [],
    })
    .select("id")
    .single();

  if (error || !expense) {
    return { error: error?.message ?? "Failed to save expense." };
  }

  if (items.length > 0) {
    const { error: itemsError } = await supabase
      .from("daily_expense_items")
      .insert(
        items.map((item, index) => ({
          expense_id: expense.id,
          name: item.name,
          amount_cents: item.amountCents,
          sort_order: index,
        })),
      );
    if (itemsError) return { error: itemsError.message };
  }

  revalidatePath(`/g/${groupId}/daily`);
  return { ok: true as const };
}

export async function deleteDailyExpense(groupId: string, expenseId: string) {
  const auth = await requireGroupMember(groupId);
  if ("error" in auth) return auth;
  const { supabase } = auth;

  const { data: existing } = await supabase
    .from("daily_expenses")
    .select("id, bill_paths")
    .eq("id", expenseId)
    .eq("group_id", groupId)
    .maybeSingle();
  if (!existing) return { error: "Expense not found." };

  const { error } = await supabase
    .from("daily_expenses")
    .delete()
    .eq("id", expenseId)
    .eq("group_id", groupId);
  if (error) return { error: error.message };

  const billPaths = (existing.bill_paths as string[] | null) ?? [];
  if (billPaths.length > 0) {
    await supabase.storage.from("bills").remove(billPaths);
  }

  revalidatePath(`/g/${groupId}/daily`);
  return { ok: true as const };
}
