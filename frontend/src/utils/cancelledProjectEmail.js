/**
 * Cancelled Project team email: Settings → Email Settings → General → Cancelled Project.
 */

import { getUserPrimaryPositionName } from "./userPosition";
import {
  formatDepositPaidToken,
  formatDepositStatusToken,
  replaceDepositBalanceToken,
} from "./projectDeposit";
import { replaceLoggedInUserEmailTokens, replaceStreamEmailToken } from "./emailUserTokens";
import { replaceClientContactTokens } from "./emailClientTokens";
import { convertEmailBodyNewlinesToBr } from "./emailBodyNewlines";
import {
  getGeneralCancelledProjectBranch,
  newProjectTeamEmailToForPersist,
} from "./emailGeneralSettings";

export const CANCELLED_JOB_INTERNAL_TEMPLATE = "CANCELLED JOB - Internal";

export function resolveCancelledProjectTeamFrom(settings, project) {
  const branch = getGeneralCancelledProjectBranch(settings, project);
  return branch.teamEmailFrom != null ? String(branch.teamEmailFrom).trim() : "";
}

export function resolveCancelledProjectTeamToEmails(settings, project) {
  const branch = getGeneralCancelledProjectBranch(settings, project);
  return newProjectTeamEmailToForPersist(branch.teamEmailTo);
}

async function getSalespersonDetails(salespersonName, apiBaseUrl = "") {
  if (!salespersonName) return { position: "", phone: "", email: "" };
  try {
    const response = await fetch(`${apiBaseUrl}/api/users`);
    if (!response.ok) return { position: "", phone: "", email: "" };
    const users = await response.json();
    const user = users.find((u) => u.name === salespersonName);
    if (!user) return { position: "", phone: "", email: "" };
    return {
      position: getUserPrimaryPositionName(user),
      phone: user.phone || "",
      email: user.email || "",
    };
  } catch {
    return { position: "", phone: "", email: "" };
  }
}

async function replaceCancelledTokens(text, project, opts = {}) {
  if (!text || !project) return text;
  const html = !!opts.html;
  let replaced = text;

  replaced = replaced.replace(/{ProjectName}/g, project.name || "");
  replaced = replaceStreamEmailToken(replaced, project);
  replaced = replaced.replace(/{ClientName}/g, project.client_name || "");
  replaced = replaceClientContactTokens(replaced, project);

  let projectCostDisplay = "";
  if (project.project_cost != null && project.project_cost !== "") {
    const costNum =
      typeof project.project_cost === "string"
        ? parseFloat(project.project_cost.replace(/[$,\s]/g, ""))
        : Number(project.project_cost);
    if (!Number.isNaN(costNum)) {
      projectCostDisplay = `$${costNum.toLocaleString()}`;
    }
  }
  replaced = replaced.replace(/{ProjectCost}/g, projectCostDisplay);
  replaced = replaced.replace(/{Street}/g, project.street || "");
  replaced = replaced.replace(/{Suburb}/g, project.suburb || "");
  replaced = replaced.replace(/{DepositPaid}/g, formatDepositPaidToken(project));
  replaced = replaced.replace(/{DepositStatus}/g, formatDepositStatusToken(project));
  replaced = await replaceDepositBalanceToken(replaced, project, opts.settings, opts.apiBaseUrl || "");

  replaced = replaced.replace(
    /{Contact1}/g,
    project.client1_email && project.client1_active ? project.client1_email : ""
  );
  replaced = replaced.replace(
    /{Contact2}/g,
    project.client2_email && project.client2_active ? project.client2_email : ""
  );
  replaced = replaced.replace(
    /{Contact3}/g,
    project.client3_email && project.client3_active ? project.client3_email : ""
  );
  replaced = replaced.replace(/{Salesperson}/g, project.salesperson || "");

  const needsDetails =
    replaced.includes("{SalespersonPosition}") ||
    replaced.includes("{SalespersonPhone}") ||
    replaced.includes("{SalespersonEmail}");
  if (needsDetails) {
    const { position, phone, email } = await getSalespersonDetails(
      project.salesperson,
      opts.apiBaseUrl || ""
    );
    const formattedPosition = position ? (html ? `<br>${position}` : `\n${position}`) : "";
    replaced = replaced.replace(/{SalespersonPosition}/g, formattedPosition);
    replaced = replaced.replace(/{SalespersonPhone}/g, phone);
    replaced = replaced.replace(/{SalespersonEmail}/g, email);
  }

  if (html) {
    replaced = convertEmailBodyNewlinesToBr(replaced);
  }

  return replaceLoggedInUserEmailTokens(replaced);
}

/**
 * Build preview fields for CANCELLED JOB - Internal.
 * @returns {Promise<{ to: string[], from: string, subject: string, htmlBody: string }>}
 */
export async function prepareCancelledJobInternalEmail(project, { apiBaseUrl = "" } = {}) {
  if (!project?.id) {
    throw new Error("Project is required.");
  }

  const [templatesResponse, settingsResponse] = await Promise.all([
    fetch(`${apiBaseUrl}/api/email-templates`),
    fetch(`${apiBaseUrl}/api/settings`),
  ]);
  if (!templatesResponse.ok) {
    throw new Error("Failed to fetch email templates");
  }
  const templates = await templatesResponse.json();
  const settings = settingsResponse.ok ? await settingsResponse.json() : {};

  const template = (Array.isArray(templates) ? templates : []).find(
    (t) =>
      t.name &&
      String(t.name).toLowerCase().trim() === CANCELLED_JOB_INTERNAL_TEMPLATE.toLowerCase()
  );
  if (!template) {
    throw new Error(
      `Template "${CANCELLED_JOB_INTERNAL_TEMPLATE}" not found. Create it under Settings → Email Templates → Cancelled.`
    );
  }

  const from = resolveCancelledProjectTeamFrom(settings, project);
  if (!from) {
    throw new Error(
      "No From address for the cancelled-job email. Set Settings → Email Settings → General → Cancelled Project → Email to Team — From for this project's state (VIC or QLD)."
    );
  }

  const toAddresses = resolveCancelledProjectTeamToEmails(settings, project);
  if (toAddresses.length === 0) {
    throw new Error(
      "No Team Email — To addresses. Configure Settings → Email Settings → General → Cancelled Project."
    );
  }

  const subject = await replaceCancelledTokens(template.subject || "", project, {
    settings,
    apiBaseUrl,
  });
  const htmlBody = await replaceCancelledTokens(template.body || "", project, {
    html: true,
    settings,
    apiBaseUrl,
  });

  return { to: toAddresses, from, subject, htmlBody };
}

/**
 * Prepare and send CANCELLED JOB - Internal using General → Cancelled Project From/To.
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
export async function sendCancelledJobInternalEmail(project, { apiBaseUrl = "", runWithEmailOverlay } = {}) {
  if (!project?.id) {
    return { ok: false, error: "Project is required." };
  }

  const send = async () => {
    const prepared = await prepareCancelledJobInternalEmail(project, { apiBaseUrl });
    const res = await fetch(`${apiBaseUrl}/api/emails/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: prepared.to,
        from: prepared.from,
        subject: prepared.subject,
        htmlBody: prepared.htmlBody,
        projectId: project.id,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Send failed (${res.status})`);
    }
    return data;
  };

  try {
    if (typeof runWithEmailOverlay === "function") {
      await runWithEmailOverlay(send);
    } else {
      await send();
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "Failed to send cancelled-job email." };
  }
}
