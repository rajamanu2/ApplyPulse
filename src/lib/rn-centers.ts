export const RN_CENTERS = [
  "Hyderabad",
  "Bengaluru",
  "Chennai",
  "Pune",
  "Mumbai",
  "Delhi NCR",
  "Visakhapatnam",
  "Remote / Global",
] as const;

export const INTERVIEW_ROUNDS = [
  "",
  "HR Screening",
  "Online / Coding Assessment",
  "Technical Round 1",
  "Technical Round 2",
  "Managerial / Final Round",
  "Offer / Placed",
] as const;

export const INTERVIEW_MODES = [
  "",
  "Google Meet",
  "Zoom / Teams",
  "Phone Call",
  "Online Test",
  "In-Person / Campus",
] as const;

export function inferJobCategory(roleTitle: string, company = ""): string {
  const s = `${roleTitle} ${company}`.toLowerCase();
  if (s.includes("salesforce") || s.includes("sfdc") || s.includes("crm") || s.includes("apex") || s.includes("lwc")) {
    return "Salesforce / CRM";
  }
  if (s.includes("react") || s.includes("frontend") || s.includes("full stack") || s.includes("full-stack") || s.includes("web") || s.includes("next")) {
    return "Full-Stack / Web";
  }
  if (s.includes("java") || s.includes("python") || s.includes("backend") || s.includes("node") || s.includes("software")) {
    return "Software / Backend";
  }
  if (s.includes("data") || s.includes("analyst") || s.includes("cloud") || s.includes("aws") || s.includes("devops")) {
    return "Data / Cloud";
  }
  if (s.includes("qa") || s.includes("test") || s.includes("automation")) {
    return "Testing / QA";
  }
  return "IT / Other Roles";
}
