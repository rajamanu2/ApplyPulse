export type AiReplyTone = "accept" | "availability" | "negotiate" | "followup";

export interface GenerateAiHrReplyParams {
  studentName: string;
  studentHeadline: string;
  studentPhone: string;
  linkedinUrl: string;
  fromName: string;
  company: string;
  roleTitle: string;
  subject: string;
  snippet: string;
  category: string;
  detectedDate?: string;
  meetingLink?: string;
  tone?: AiReplyTone;
}

export interface AiHrReplyDraft {
  subject: string;
  body: string;
  toneLabel: string;
  quickTips: string[];
}

export interface BuildInterviewIcsParams {
  company: string;
  roleTitle: string;
  dateStr?: string;
  meetingLink?: string;
  recruiterEmail?: string;
  studentEmail?: string;
}

function resolveRecruiterSalutation(fromName: string, company: string): string {
  const cleaned = (fromName || "")
    .replace(/<[^>]*>/g, "")
    .replace(/\b(hr|recruiting|recruitment|talent|acquisition|careers|team|hiring|india|notifications?|noreply|no-reply)\b/gi, "")
    .replace(/[|—–\-()[\]"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned && !cleaned.includes("@") && cleaned.toLowerCase() !== company.toLowerCase()) {
    const firstToken = cleaned.split(" ")[0];
    if (firstToken && firstToken.length >= 2 && /^[A-Za-z]+$/.test(firstToken)) {
      return `Dear ${firstToken},`;
    }
    return `Dear ${cleaned},`;
  }
  return `Dear ${company || "Hiring"} Recruiting Team,`;
}

function formatReplySubject(subject: string, roleTitle: string, company: string): string {
  const cleanSub = (subject || "").trim();
  if (!cleanSub) {
    return `Re: ${roleTitle || "Opportunity"} at ${company || "Your Organization"}`;
  }
  if (/^re:/i.test(cleanSub)) {
    return cleanSub;
  }
  return `Re: ${cleanSub}`;
}

function buildSignatureBlock(
  studentName: string,
  studentHeadline: string,
  studentPhone: string,
  linkedinUrl: string
): string {
  const lines = ["Best regards,", studentName || "Candidate"];
  if (studentHeadline?.trim()) {
    lines.push(studentHeadline.trim());
  }
  if (studentPhone?.trim()) {
    lines.push(`Phone: ${studentPhone.trim()}`);
  }
  if (linkedinUrl?.trim()) {
    lines.push(`LinkedIn: ${linkedinUrl.trim()}`);
  }
  return lines.join("\n");
}

function inferVideoPlatform(meetingLink?: string): string {
  if (!meetingLink) return "video";
  const lower = meetingLink.toLowerCase();
  if (lower.includes("meet.google")) return "Google Meet";
  if (lower.includes("zoom.us")) return "Zoom";
  if (lower.includes("teams.")) return "Microsoft Teams";
  if (lower.includes("webex")) return "Cisco Webex";
  if (lower.includes("calendly")) return "Calendly";
  return "video meeting";
}

export function generateAiHrReplyDraft(params: GenerateAiHrReplyParams): AiHrReplyDraft {
  const company = (params.company || "your organization").trim();
  const roleTitle = (params.roleTitle || "Software / Engineering Role").trim();
  const studentName = (params.studentName || "Applicant").trim();
  const studentHeadline = (params.studentHeadline || "Software & Cloud Engineering Professional").trim();
  const salutation = resolveRecruiterSalutation(params.fromName || "", company);
  const subject = formatReplySubject(params.subject || "", roleTitle, company);
  const signature = buildSignatureBlock(
    studentName,
    studentHeadline,
    params.studentPhone || "",
    params.linkedinUrl || ""
  );

  const normalizedCategory = (params.category || "hr_reply").toLowerCase();
  const tone: AiReplyTone =
    params.tone ||
    (normalizedCategory === "interview" || normalizedCategory === "assessment" || normalizedCategory === "offer"
      ? "accept"
      : "availability");

  const scheduleRef = params.detectedDate?.trim()
    ? `for ${params.detectedDate.trim()}`
    : "for the proposed schedule";
  const platformName = inferVideoPlatform(params.meetingLink);
  const linkConfirmation = params.meetingLink?.trim()
    ? ` I have verified the ${platformName} link (${params.meetingLink.trim()}) and added the session to my calendar.`
    : "";

  // 1. INTERVIEW INVITE
  if (normalizedCategory === "interview") {
    if (tone === "availability") {
      return {
        subject,
        toneLabel: "Propose Interview Availability",
        body: [
          salutation,
          "",
          `Thank you for shortlisting my profile for the ${roleTitle} position at ${company}. I am excited about the opportunity to speak with your team.`,
          "",
          `To help coordinate the interview smoothly, here are a few windows where I have full availability (IST):`,
          `• Tomorrow: 11:00 AM – 1:00 PM IST or 3:30 PM – 5:30 PM IST`,
          `• Next Business Day: 10:30 AM – 12:30 PM IST or 4:00 PM – 6:00 PM IST`,
          "",
          `With my background as ${studentHeadline}, I look forward to walking through relevant production projects and discussing how I can contribute immediately at ${company}. Please let me know which slot works best.`,
          "",
          signature,
        ].join("\n"),
        quickTips: [
          "Keep all proposed time windows in the recruiter's local timezone (IST/UTC) with 2-hour buffers.",
          "Test camera, microphone, and screen sharing 10 minutes before the confirmed slot.",
          "Prepare 2 concise STAR architecture stories aligned to the role description.",
        ],
      };
    }

    if (tone === "followup") {
      return {
        subject,
        toneLabel: "Polite Interview Follow-Up",
        body: [
          salutation,
          "",
          `Thank you again for connecting regarding the ${roleTitle} interview process at ${company}. I wanted to follow up briefly to confirm next steps and share my continued enthusiasm for the role.`,
          "",
          `My experience (${studentHeadline}) aligns closely with your team's engineering goals, and I remain flexible for any upcoming technical or hiring-manager discussions.`,
          "",
          `Please let me know if any additional portfolio links, references, or details would be helpful.`,
          "",
          signature,
        ].join("\n"),
        quickTips: [
          "Send follow-ups during weekday morning hours (9:30 AM – 11:30 AM) for highest HR response rates.",
          "Keep follow-up notes under 120 words and executive-friendly.",
        ],
      };
    }

    // Default / accept for Interview Invite
    return {
      subject,
      toneLabel: "Confirm Interview Slot & Link",
      body: [
        salutation,
        "",
        `Thank you for inviting me to interview for the ${roleTitle} role at ${company}. I am pleased to confirm my attendance ${scheduleRef}.${linkConfirmation}`,
        "",
        `Having focused extensively on ${studentHeadline}, I am eager to discuss how my hands-on implementation experience can drive impact for your team at ${company}.`,
        "",
        `Please let me know if there is any specific focus area or pre-read you would like me to review ahead of our conversation.`,
        "",
        signature,
      ].join("\n"),
      quickTips: [
        "Download the .ics calendar invite right now so a 15-minute reminder triggers automatically.",
        params.meetingLink
          ? `Join the ${platformName} lobby 5 minutes early to verify audio/screen-share permissions.`
          : "Keep an eye out for the calendar invite link if not yet attached.",
        `Review ${company}'s recent product launches and prepare 2 sharp engineering questions for the panel.`,
      ],
    };
  }

  // 2. ONLINE ASSESSMENT
  if (normalizedCategory === "assessment") {
    if (tone === "availability" || tone === "followup") {
      return {
        subject,
        toneLabel: "Assessment Status & Timeline Update",
        body: [
          salutation,
          "",
          `Thank you for sharing the online technical assessment for the ${roleTitle} position at ${company}.`,
          "",
          `I wanted to confirm that I have scheduled a dedicated window to complete the assessment cleanly ahead of the deadline${params.detectedDate ? ` (${params.detectedDate})` : ""} and will notify you immediately once submitted.`,
          "",
          `Thank you for moving my application forward, and I look forward to the technical interview rounds.`,
          "",
          signature,
        ].join("\n"),
        quickTips: [
          "Complete assessments in an uninterrupted Chrome window with stable power and Wi-Fi.",
          "Prioritize clean edge-case handling and readable time/space complexity.",
        ],
      };
    }

    return {
      subject,
      toneLabel: "Confirm Assessment Receipt & Completion Timeline",
      body: [
        salutation,
        "",
        `Thank you for advancing my application for the ${roleTitle} role at ${company} and sharing the online assessment details.`,
        "",
        `I confirm receipt of the assessment link and instructions. I will complete and submit the test well within the stipulated window${params.detectedDate ? ` (${params.detectedDate})` : " over the next 24 hours"}.`,
        "",
        `I appreciate the opportunity to demonstrate my problem-solving and engineering fundamentals (${studentHeadline}), and I will send a quick confirmation note as soon as my submission is finalized.`,
        "",
        signature,
      ].join("\n"),
      quickTips: [
        "Verify webcam/proctoring permissions and IDE language selection before starting the timer.",
        "Submit at least 12–24 hours prior to the deadline — early high-scoring submissions get reviewed first.",
        "Reply briefly once submitted so the recruiter moves your card to Technical Interview immediately.",
      ],
    };
  }

  // 3. OFFER LETTER
  if (normalizedCategory === "offer") {
    if (tone === "negotiate") {
      return {
        subject,
        toneLabel: "Enthusiastic Offer Appreciation + CTC Discussion",
        body: [
          salutation,
          "",
          `Thank you very much for extending the offer for the ${roleTitle} position at ${company}! I thoroughly enjoyed meeting the interviewing team and have tremendous conviction in ${company}'s technical roadmap.`,
          "",
          `Before finalizing the formal acceptance, I would appreciate a brief 10-minute conversation to discuss the compensation structure and total rewards package in alignment with my scope and experience (${studentHeadline}).`,
          "",
          `Please let me know a convenient time today or tomorrow for a quick call. I am genuinely excited about joining ${company} and contributing from day one.`,
          "",
          signature,
        ].join("\n"),
        quickTips: [
          "Lead with genuine enthusiasm — recruiters negotiate best with candidates clearly committed to joining.",
          "Anchor compensation discussions on scope, specialized skills, and market benchmarks rather than personal expenses.",
          "Ask about fixed base vs. variable bonus, joining bonus, and first performance review cycle.",
        ],
      };
    }

    return {
      subject,
      toneLabel: "Express Offer Enthusiasm & Next Steps",
      body: [
        salutation,
        "",
        `Thank you so much for extending the offer to join ${company} as ${roleTitle}! I am thrilled about the opportunity and grateful to you and the hiring panel for a thoughtful interview experience.`,
        "",
        `I am reviewing the offer details carefully and would be delighted to confirm the onboarding timeline, documentation checklist, and joining formalities with you.`,
        "",
        `Looking forward to building impactful solutions with the ${company} team!`,
        "",
        signature,
      ].join("\n"),
      quickTips: [
        "Verify fixed base pay, variable payout conditions, location/hybrid policy, and joining date before signing.",
        "Keep copies of all signed offer documents and background verification receipts organized.",
      ],
    };
  }

  // 4. GENERAL HR SCREENING REPLY (default)
  if (tone === "negotiate") {
    return {
      subject,
      toneLabel: "Share Screening Details & Compensation Alignment",
      body: [
        salutation,
        "",
        `Thank you for reaching out regarding the ${roleTitle} opening at ${company}. I am very interested in exploring this opportunity further.`,
        "",
        `Quick snapshot of my profile:`,
        `• Current Focus: ${studentHeadline}`,
        `• Interview Availability: Weekdays 10:30 AM – 6:00 PM IST (flexible on short notice)`,
        `• Compensation Expectation: Open to competitive market CTC aligned with role scope and total rewards`,
        "",
        `I would welcome a quick 15-minute screening call at your convenience. My direct contact details and LinkedIn profile are included below.`,
        "",
        signature,
      ].join("\n"),
      quickTips: [
        "Keep compensation expectations flexible during initial HR screening while signaling market awareness.",
        "Attach or keep your tailored ATS-optimized PDF resume handy during the screening call.",
      ],
    };
  }

  if (tone === "followup") {
    return {
      subject,
      toneLabel: "Executive HR Screening Follow-Up",
      body: [
        salutation,
        "",
        `Hope you are having a productive week. I wanted to follow up on your earlier message regarding the ${roleTitle} role at ${company}.`,
        "",
        `With hands-on expertise as ${studentHeadline}, I remain strongly interested in contributing to ${company} and am available for an introductory screening call anytime this week.`,
        "",
        `Please let me know a convenient slot, or feel free to reach me directly via phone or LinkedIn below.`,
        "",
        signature,
      ].join("\n"),
      quickTips: [
        "Concise 3-paragraph follow-ups convert 2.4x higher than long multi-page emails.",
        "Ensure your LinkedIn headline matches the target role before sending.",
      ],
    };
  }

  // Default / availability / accept for General HR Screening
  return {
    subject,
    toneLabel: "Share Availability & Resume Highlights",
    body: [
      salutation,
      "",
      `Thank you for reaching out regarding the ${roleTitle} opportunity at ${company}. I am very excited to take this forward with your team.`,
      "",
      `Here is a quick summary for your screening notes:`,
      `• Profile Summary: ${studentHeadline}`,
      `• Availability for Call / Interview: Today or tomorrow between 10:30 AM – 6:00 PM IST`,
      params.studentPhone ? `• Direct Phone: ${params.studentPhone.trim()}` : null,
      params.linkedinUrl ? `• LinkedIn: ${params.linkedinUrl.trim()}` : null,
      "",
      `Please let me know what time works best for a brief introductory discussion${params.meetingLink ? `, or confirm if we should connect via ${params.meetingLink}` : ""}.`,
      "",
      signature,
    ]
      .filter((line): line is string => line !== null)
      .join("\n"),
    quickTips: [
      "Respond to initial HR screening emails within 2 hours to land in the first interview batch.",
      "Keep your phone ringer active — recruiters frequently call right after receiving availability replies.",
      "Review your top 3 quantified resume achievements before the screening call.",
    ],
  };
}

function escapeIcsText(value: string): string {
  return (value || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatUtcIcsDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function defaultTomorrowElevenAmIst(): Date {
  // Tomorrow at 11:00 AM IST = 05:30 UTC on (current IST date + 1 day)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const nowIst = new Date(Date.now() + istOffsetMs);
  const tomorrowUtcForIst11Am = Date.UTC(
    nowIst.getUTCFullYear(),
    nowIst.getUTCMonth(),
    nowIst.getUTCDate() + 1,
    5, // 11:00 IST - 5h30m = 05:30 UTC
    30,
    0
  );
  return new Date(tomorrowUtcForIst11Am);
}

function parseInterviewStartDate(dateStr?: string): Date {
  if (!dateStr || !dateStr.trim()) {
    return defaultTomorrowElevenAmIst();
  }

  const raw = dateStr.trim();

  // Handle explicit "tomorrow" phrasing with optional time (e.g., "Tomorrow at 11:00 AM IST" or "Tomorrow 3:30 PM")
  if (/\btomorrow\b/i.test(raw)) {
    const base = defaultTomorrowElevenAmIst();
    const timeMatch = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM|am|pm)?/);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1], 10);
      const mins = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
      const meridiem = (timeMatch[3] || "").toUpperCase();
      if (meridiem === "PM" && hours < 12) hours += 12;
      if (meridiem === "AM" && hours === 12) hours = 0;
      if (hours >= 0 && hours <= 23 && mins >= 0 && mins <= 59) {
        const istOffsetMs = 5.5 * 60 * 60 * 1000;
        const nowIst = new Date(Date.now() + istOffsetMs);
        const utcMs =
          Date.UTC(nowIst.getUTCFullYear(), nowIst.getUTCMonth(), nowIst.getUTCDate() + 1, hours, mins, 0) -
          istOffsetMs;
        return new Date(utcMs);
      }
    }
    return base;
  }

  // Normalize "at" / ordinal suffixes / IST timezone hints for Date.parse
  const normalized = raw
    .replace(/(\d{1,2})(st|nd|rd|th)\b/gi, "$1")
    .replace(/\s+(?:at|@)\s+/gi, " ")
    .replace(/\bIST\b/gi, "GMT+0530")
    .trim();

  const directParsed = Date.parse(normalized);
  if (!Number.isNaN(directParsed)) {
    const candidate = new Date(directParsed);
    // If year defaulted to 2001 or far past when year was omitted (e.g., "Nov 30 11:00 AM"), adjust to current/next year
    if (candidate.getUTCFullYear() < 2024) {
      candidate.setUTCFullYear(new Date().getUTCFullYear());
    }
    return candidate;
  }

  // Handle DD/MM/YYYY or DD-MM-YYYY formats common in India
  const dmyMatch = raw.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})\s*(AM|PM|am|pm)?)?/
  );
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    let year = parseInt(dmyMatch[3], 10);
    if (year < 100) year += 2000;
    let hours = dmyMatch[4] ? parseInt(dmyMatch[4], 10) : 11;
    const mins = dmyMatch[5] ? parseInt(dmyMatch[5], 10) : 0;
    const meridiem = (dmyMatch[6] || "").toUpperCase();
    if (meridiem === "PM" && hours < 12) hours += 12;
    if (meridiem === "AM" && hours === 12) hours = 0;
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const utcMs = Date.UTC(year, month, day, hours, mins, 0) - istOffsetMs;
    const d = new Date(utcMs);
    if (!Number.isNaN(d.getTime())) {
      return d;
    }
  }

  return defaultTomorrowElevenAmIst();
}

export function buildInterviewIcs(params: BuildInterviewIcsParams): string {
  const company = (params.company || "Hiring Partner").trim();
  const roleTitle = (params.roleTitle || "Software Engineering Interview").trim();
  const meetingLink = (params.meetingLink || "").trim();
  const recruiterEmail = (params.recruiterEmail || "").trim();
  const studentEmail = (params.studentEmail || "").trim();

  const startDate = parseInterviewStartDate(params.dateStr);
  const endDate = new Date(startDate.getTime() + 45 * 60 * 1000); // 45-min duration
  const nowDate = new Date();

  const uid = `apc-interview-${Date.now()}-${Math.random().toString(36).slice(2, 10)}@applypulse.ai`;
  const locationText = meetingLink || `${company} Video / Phone Interview`;

  const descriptionLines = [
    `Interview for ${roleTitle} at ${company}`,
    meetingLink ? `Join Video Call: ${meetingLink}` : "Mode: HR / Technical Interview",
    params.dateStr ? `Detected Schedule Note: ${params.dateStr}` : "Default Slot: 11:00 AM IST (45 mins)",
    recruiterEmail ? `Recruiter Contact: ${recruiterEmail}` : "",
    "",
    "Preparation Checklist (ApplyPulse AI Copilot):",
    "1. Join the meeting link 5 minutes early and test microphone & screen-sharing.",
    "2. Keep your tailored PDF resume and project architecture notes open.",
    "3. Prepare 2 concise questions for the interviewer.",
  ].filter(Boolean);

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ApplyPulse Career Cloud//Real-Time Gmail Interview Sync//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${formatUtcIcsDate(nowDate)}`,
    `DTSTART:${formatUtcIcsDate(startDate)}`,
    `DTEND:${formatUtcIcsDate(endDate)}`,
    `SUMMARY:${escapeIcsText(`Interview: ${roleTitle} — ${company}`)}`,
    `LOCATION:${escapeIcsText(locationText)}`,
    `DESCRIPTION:${escapeIcsText(descriptionLines.join("\n"))}`,
  ];

  if (meetingLink && /^https?:\/\//i.test(meetingLink)) {
    lines.push(`URL:${meetingLink}`);
  }
  if (recruiterEmail && recruiterEmail.includes("@")) {
    lines.push(`ORGANIZER;CN=${escapeIcsText(`${company} Recruiting`)}:mailto:${recruiterEmail}`);
  }
  if (studentEmail && studentEmail.includes("@")) {
    lines.push(`ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED:mailto:${studentEmail}`);
  }

  lines.push(
    "STATUS:CONFIRMED",
    "SEQUENCE:0",
    "BEGIN:VALARM",
    "TRIGGER:-PT15M",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcsText(`Reminder: ${company} (${roleTitle}) interview starts in 15 minutes`)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR"
  );

  return `${lines.join("\r\n")}\r\n`;
}
