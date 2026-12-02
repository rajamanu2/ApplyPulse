export type RegulatedTrack = "student_passout" | "working_professional";

export interface TrackSignalInput {
  candidate_track?: string | null;
  years_of_experience?: string | null;
  experience_level?: string | null;
  current_company?: string | null;
  current_designation?: string | null;
  current_ctc?: string | null;
  headline?: string | null;
  resume_text?: string | null;
}

const NON_EMPLOYER_PLACEHOLDERS =
  /^(?:n\/?a|na|none|nil|null|fresher|student|intern|unemployed|self|college|university|-+|—)$/i;

const EXPERIENCED_ROLE_REGEX =
  /\b(?:senior|sr\.?|staff|principal|lead|tech\s*lead|team\s*lead|architect|manager|engineering\s*manager|director|vp|head\s+of)\b/i;

const EXPERIENCED_YEARS_REGEX =
  /\b([2-9]|\d{2,})(?:\.\d+)?\+?\s*(?:yrs?|years?)\b/i;

export function parseYearsNumeric(raw?: string | null): number {
  const s = String(raw || "").trim();
  if (!s) return 0;
  const match = s.match(/(\d+(?:\.\d+)?)/);
  return match ? parseFloat(match[1]) || 0 : 0;
}

export function hasWorkingProfessionalSignals(input: TrackSignalInput): boolean {
  if (parseYearsNumeric(input.years_of_experience) >= 2) {
    return true;
  }

  const company = String(input.current_company || "").trim();
  if (company && !NON_EMPLOYER_PLACEHOLDERS.test(company)) {
    return true;
  }

  const ctc = String(input.current_ctc || "").trim();
  if (ctc && !/^(?:0|0\.0+|n\/?a|na|none|nil|fresher|-+|—)$/i.test(ctc)) {
    return true;
  }

  const expLevel = String(input.experience_level || "").trim();
  if (
    expLevel &&
    !/fresher|student|entry|intern|0-1/i.test(expLevel) &&
    (EXPERIENCED_YEARS_REGEX.test(expLevel) || EXPERIENCED_ROLE_REGEX.test(expLevel))
  ) {
    return true;
  }

  const designation = String(input.current_designation || "").trim();
  if (designation && EXPERIENCED_ROLE_REGEX.test(designation)) {
    return true;
  }

  const headline = String(input.headline || "").trim();
  if (
    headline &&
    !/graduating\s+student|class\s+of\s+\d{4}/i.test(headline) &&
    (EXPERIENCED_YEARS_REGEX.test(headline) || EXPERIENCED_ROLE_REGEX.test(headline))
  ) {
    return true;
  }

  const resumeText = String(input.resume_text || "");
  if (
    resumeText &&
    /\b([2-9]|\d{2,})\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp|industry|software|development|engineering)\b/i.test(
      resumeText
    )
  ) {
    return true;
  }

  return false;
}
