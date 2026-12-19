/**
 * Candidate Anonymity Engine (Section 2.7 of Master Plan)
 * Strips PII, university names, big-tech prestige signals, gendered pronouns,
 * and normalizes code formatting so AI & human evaluators judge only work quality.
 */

const UNIVERSITY_PATTERNS = [
  /\b(MIT|Stanford|Harvard|Berkeley|CMU|Carnegie Mellon|Oxford|Cambridge|Caltech|Princeton|Yale|Columbia|Cornell|IIT|ETH Zurich|Waterloo)\b/gi,
  /\b(University of [A-Z][a-z]+(?:\s+[A-Z][a-z]+)?|[A-Z][a-z]+\s+University|[A-Z][a-z]+\s+Institute of Technology)\b/g,
];

const PRESTIGE_EMPLOYERS =
  "Google|Meta|Facebook|Amazon|Apple|Netflix|Microsoft|OpenAI|Anthropic|Stripe|Uber|Airbnb|McKinsey|Goldman Sachs|BCG|Bain|Deloitte";

const PRONOUN_MAP = [
  { regex: /\b(he|she)\b/gi, replacement: "they" },
  { regex: /\b(him|her)\b/gi, replacement: "them" },
  { regex: /\b(his|hers)\b/gi, replacement: "their" },
  { regex: /\b(himself|herself)\b/gi, replacement: "themselves" },
  { regex: /\b(Mr\.|Mrs\.|Ms\.|Miss|Sir|Madam)\s+[A-Z][a-z]+/g, replacement: "[Candidate]" },
];

export function anonymizeText(rawText = "", candidateIdentity = {}) {
  if (!rawText || typeof rawText !== "string") {
    return { anonymized: "", redactedCount: 0, redactedTypes: [] };
  }

  let text = rawText;
  let redactedCount = 0;
  const redactedTypes = new Set();

  const mark = (type) => {
    redactedCount += 1;
    redactedTypes.add(type);
  };

  // 1. Strip explicit candidate name / email parts if provided
  if (candidateIdentity.name && candidateIdentity.name.trim().length >= 2) {
    const parts = candidateIdentity.name.trim().split(/\s+/).filter((p) => p.length >= 2);
    for (const part of parts) {
      const escaped = part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`\\b${escaped}\\b`, "gi");
      if (re.test(text)) {
        text = text.replace(re, "[CANDIDATE]");
        mark("candidate_name");
      }
    }
  }

  // 2. Emails
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  if (emailRegex.test(text)) {
    text = text.replace(emailRegex, "[REDACTED_EMAIL]");
    mark("email");
  }

  // 3. Phone numbers
  const phoneRegex = /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g;
  if (phoneRegex.test(text)) {
    text = text.replace(phoneRegex, "[REDACTED_PHONE]");
    mark("phone");
  }

  // 4. Social / profile links (LinkedIn, GitHub, personal domains)
  const socialRegex = /https?:\/\/(?:www\.)?(?:linkedin\.com|github\.com|twitter\.com|x\.com|behance\.net|dribbble\.com)\/[^\s)]+/gi;
  if (socialRegex.test(text)) {
    text = text.replace(socialRegex, "[REDACTED_PROFILE_URL]");
    mark("social_profile");
  }

  // 5. Universities (pedigree bias removal)
  for (const uniRe of UNIVERSITY_PATTERNS) {
    if (uniRe.test(text)) {
      text = text.replace(uniRe, "[UNIVERSITY]");
      mark("university_pedigree");
    }
  }

  // 6. Prestige employer references in self-descriptions ("At Google I...")
  const employerSelfRef = new RegExp(
    `\\b(at|from|worked at|ex-|former)\\s+(${PRESTIGE_EMPLOYERS})\\b`,
    "gi"
  );
  if (employerSelfRef.test(text)) {
    text = text.replace(employerSelfRef, "$1 [PRIOR_ORG]");
    mark("employer_pedigree");
  }

  // 7. Gendered titles / pronouns
  for (const { regex, replacement } of PRONOUN_MAP) {
    if (regex.test(text)) {
      text = text.replace(regex, replacement);
      mark("gendered_marker");
    }
  }

  return {
    anonymized: text,
    redactedCount,
    redactedTypes: Array.from(redactedTypes),
  };
}

export function normalizeCodeStyle(rawCode = "", candidateIdentity = {}) {
  if (!rawCode || typeof rawCode !== "string") return "";

  // Strip author header comments (@author, Created by ..., email in comments)
  let normalized = rawCode
    .replace(/@author\s+[^\n*/]+/gi, "@author [ANONYMIZED]")
    .replace(/(created|written|authored)\s+by\s+[^\n*/]+/gi, "$1 by [ANONYMIZED]");

  const { anonymized } = anonymizeText(normalized, candidateIdentity);

  // Normalize line endings, convert tabs to 2 spaces, trim trailing whitespace
  return anonymized
    .replace(/\r\n/g, "\n")
    .replace(/\t/g, "  ")
    .split("\n")
    .map((line) => line.replace(/\s+$/, ""))
    .join("\n")
    .trim();
}

export function anonymizeSubmissionSections(sections = [], candidateIdentity = {}) {
  let totalRedacted = 0;
  const allTypes = new Set();
  let codeNormalized = false;

  const processed = sections.map((sec) => {
    const isCode = sec.sectionType === "code" || sec.sectionType === "code_review";
    if (isCode) {
      codeNormalized = true;
      const cleanCode = normalizeCodeStyle(sec.rawContent || "", candidateIdentity);
      return {
        ...sec,
        anonymizedContent: cleanCode,
      };
    }

    const { anonymized, redactedCount, redactedTypes } = anonymizeText(
      sec.rawContent || "",
      candidateIdentity
    );
    totalRedacted += redactedCount;
    redactedTypes.forEach((t) => allTypes.add(t));

    return {
      ...sec,
      anonymizedContent: anonymized,
    };
  });

  return {
    sections: processed,
    report: {
      redactedCount: totalRedacted,
      redactedTypes: Array.from(allTypes),
      codeNormalized,
    },
  };
}
