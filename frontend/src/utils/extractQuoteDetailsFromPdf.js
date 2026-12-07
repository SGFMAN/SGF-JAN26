import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import pdfjsWorker from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import { parseAustralianAddress, deriveStateFromText } from "./parseAustralianAddress.js";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?61|0)[\s-]?(?:\(?\d{1,4}\)?[\s-]?){2,4}\d{2,4}/;
const DATE_VALUE_RE = /\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/;
const POSTCODE_RE = /\b\d{4}\b/;
const INTERNAL_EMAIL_HINTS = ["steelgarage", "sgf", "example.com", "noreply", "no-reply"];
const MAX_PAGES_TO_SCAN = 6;

function normalizeWhitespace(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

/** Keep letters/numbers/spaces/hyphens/apostrophes; drop commas and other punctuation. */
function cleanSuburb(value) {
  return normalizeWhitespace(
    String(value || "")
      .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
      .replace(/\s+/g, " ")
  );
}

function looksInternalEmail(email) {
  const lower = String(email || "").toLowerCase();
  return INTERNAL_EMAIL_HINTS.some((hint) => lower.includes(hint));
}

function itemPosition(item) {
  const t = item?.transform;
  if (!Array.isArray(t) || t.length < 6) return { x: 0, y: 0 };
  return { x: Number(t[4]) || 0, y: Number(t[5]) || 0 };
}

function linesFromTextItems(items, pageHeight) {
  const usable = (items || [])
    .filter((item) => item && typeof item.str === "string" && item.str.trim())
    .map((item) => {
      const { x, y } = itemPosition(item);
      return { str: item.str, x, y };
    });

  const sorted = [...usable].sort((a, b) => b.y - a.y || a.x - b.x);
  const lineGroups = [];
  const yTolerance = Math.max(2, (pageHeight || 800) * 0.008);

  for (const item of sorted) {
    const last = lineGroups[lineGroups.length - 1];
    if (last && Math.abs(last.y - item.y) <= yTolerance) {
      last.items.push(item);
    } else {
      lineGroups.push({ y: item.y, items: [item] });
    }
  }

  return lineGroups.map((group) => {
    const ordered = [...group.items].sort((a, b) => a.x - b.x);
    return normalizeWhitespace(ordered.map((i) => i.str).join(" "));
  }).filter(Boolean);
}

function isDateLine(line) {
  return /^date\b/i.test(line) && DATE_VALUE_RE.test(line);
}

function stripLabel(line, label) {
  const re = new RegExp(`^${label}\\b\\s*[:\\-]?\\s*`, "i");
  return normalizeWhitespace(String(line || "").replace(re, ""));
}

function extractPhone(text) {
  const match = String(text || "").match(PHONE_RE);
  return match ? normalizeWhitespace(match[0]) : "";
}

function extractEmail(text) {
  const matches = Array.from(String(text || "").matchAll(new RegExp(EMAIL_RE.source, "gi"))).map((m) => m[0]);
  if (!matches.length) return "";
  const external = matches.find((email) => !looksInternalEmail(email));
  return external || matches[0] || "";
}

/**
 * Expected block:
 *   Date        xx/xx/xxxx
 *   Customer    <whatever text is on that line>
 *   <phone>                 (no heading)
 *   <email>                 (no heading)
 *   Job Site    <street, suburb>
 *   <STATE> <postcode> Australia
 */
function parseClientBlockFromLines(lines, pageUsed) {
  const dateIndex = lines.findIndex((line) => isDateLine(line));
  if (dateIndex < 0) return null;

  const block = lines.slice(dateIndex, dateIndex + 10);
  let customerIndex = -1;
  let name = "";

  for (let i = 0; i < block.length; i += 1) {
    if (!/^customer\b/i.test(block[i])) continue;
    customerIndex = i;
    const rest = stripLabel(block[i], "customer");
    if (rest) {
      name = rest;
    } else if (block[i + 1] && !/^job\s*site\b/i.test(block[i + 1])) {
      // "Customer" alone on its line — take the whole next line as the name.
      name = stripLabel(block[i + 1], "customer");
      customerIndex = i + 1;
    }
    break;
  }

  if (customerIndex < 0) return null;

  const afterName = block.slice(customerIndex + 1);
  let phone = "";
  let email = "";
  let jobSiteLine = "";
  let stateLine = "";

  for (let i = 0; i < afterName.length; i += 1) {
    const line = afterName[i];

    if (!phone) {
      phone = extractPhone(line);
      if (phone && !email) {
        email = extractEmail(line);
      }
      if (phone) continue;
    }

    if (phone && !email) {
      email = extractEmail(line);
      if (email) continue;
    }

    if (/^job\s*site\b/i.test(line)) {
      jobSiteLine = stripLabel(line, "job\\s*site");
      // Sometimes "Job Site" is alone and street/suburb is next line.
      if (!jobSiteLine && afterName[i + 1] && !/^australia\b/i.test(afterName[i + 1])) {
        jobSiteLine = afterName[i + 1];
        stateLine = afterName[i + 2] || "";
      } else {
        stateLine = afterName[i + 1] || "";
      }
      break;
    }
  }

  // If phone/email weren't isolated cleanly, scan the short window after Customer.
  if (!phone || !email) {
    const windowText = afterName.slice(0, 4).join(" ");
    if (!phone) phone = extractPhone(windowText);
    if (!email) email = extractEmail(windowText);
  }

  let street = "";
  let suburb = "";
  let state = "";

  if (jobSiteLine) {
    // Job Site is usually "street, suburb" — suburb may be multi-word (e.g. NEW NEIGHT).
    if (jobSiteLine.includes(",")) {
      const parts = jobSiteLine.split(",").map((p) => normalizeWhitespace(p)).filter(Boolean);
      street = parts[0] || "";
      const suburbParts = [];
      for (let i = 1; i < parts.length; i += 1) {
        const part = parts[i];
        if (deriveStateFromText(part) || POSTCODE_RE.test(part) || /^australia$/i.test(part)) {
          state = deriveStateFromText(part) || state;
          continue;
        }
        suburbParts.push(part);
      }
      suburb = cleanSuburb(suburbParts.join(" "));
    } else {
      const parsed = parseAustralianAddress(jobSiteLine);
      street = parsed.street || jobSiteLine;
      suburb = cleanSuburb(parsed.suburb || "");
      state = parsed.state || "";
    }
  }

  if (stateLine) {
    const cleanedStateLine = normalizeWhitespace(stateLine.replace(/\bAustralia\b/gi, ""));
    state = deriveStateFromText(cleanedStateLine) || state;
    if (!suburb) {
      const withoutPostcode = cleanedStateLine.replace(POSTCODE_RE, "").trim();
      // Suburb may sit on the state line, possibly multi-word, before VIC/QLD + postcode.
      const maybeSuburb = cleanSuburb(
        withoutPostcode.replace(/\b(VIC|QLD|Victoria|Queensland)\b/gi, "")
      );
      if (maybeSuburb && !street.toLowerCase().includes(maybeSuburb.toLowerCase())) {
        suburb = maybeSuburb;
      }
    }
    if (!street && !suburb) {
      const parsed = parseAustralianAddress(`${jobSiteLine}, ${cleanedStateLine}`);
      street = parsed.street || street;
      suburb = cleanSuburb(parsed.suburb || suburb);
      state = parsed.state || state;
    }
  }

  suburb = cleanSuburb(suburb);

  const address = normalizeWhitespace(
    [street, suburb, state, (stateLine.match(POSTCODE_RE) || [])[0]].filter(Boolean).join(", ")
  );

  const dateMatch = String(block[0] || "").match(DATE_VALUE_RE);
  const dateAdded = dateMatch ? dateMatch[0] : "";

  return {
    name,
    phone,
    email,
    address,
    street,
    suburb,
    state,
    dateAdded,
    dateLine: block[0] || "",
    pageUsed,
    textPreview: block.join("\n"),
    pageTextLength: block.join("\n").trim().length,
  };
}

/**
 * Find the Date / Customer / Job Site block (usually page 2 or 3, but scan nearby pages).
 */
async function findClientBlock(file) {
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data, verbosity: 0 }).promise;
  try {
    const pageCount = doc.numPages || 0;
    if (!pageCount) return null;

    const limit = Math.min(pageCount, MAX_PAGES_TO_SCAN);
    // Prefer pages 2–3 first, then the rest.
    const pageOrder = [];
    for (const preferred of [2, 3]) {
      if (preferred <= limit) pageOrder.push(preferred);
    }
    for (let p = 1; p <= limit; p += 1) {
      if (!pageOrder.includes(p)) pageOrder.push(p);
    }

    for (const pageNum of pageOrder) {
      const page = await doc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const lines = linesFromTextItems(content.items, viewport.height);
      const parsed = parseClientBlockFromLines(lines, pageNum);
      if (parsed && (parsed.name || parsed.email || parsed.phone || parsed.street)) {
        return parsed;
      }
    }
    return null;
  } finally {
    try {
      await doc.destroy();
    } catch {
      /* ignore */
    }
  }
}

/**
 * @param {File} file
 */
export async function extractQuoteDetailsFromPdf(file) {
  const found = await findClientBlock(file);
  if (!found) {
    return {
      name: "",
      email: "",
      phone: "",
      address: "",
      street: "",
      suburb: "",
      state: "",
      dateAdded: "",
      fileName: file?.name || "document.pdf",
      textPreview: "",
      pageTextLength: 0,
      pageUsed: 0,
    };
  }

  return {
    name: found.name || "",
    email: found.email || "",
    phone: found.phone || "",
    address: found.address || "",
    street: found.street || "",
    suburb: found.suburb || "",
    state: found.state || "",
    dateAdded: found.dateAdded || "",
    fileName: file?.name || "document.pdf",
    textPreview: found.textPreview || "",
    pageTextLength: found.pageTextLength || 0,
    pageUsed: found.pageUsed || 0,
  };
}
