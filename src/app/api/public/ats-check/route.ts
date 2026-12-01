import { NextRequest, NextResponse } from "next/server";

const SKILL_DICTIONARY = [
  "Python", "JavaScript", "TypeScript", "React", "Next.js", "Node.js", "Java", "Spring Boot",
  "C++", "Go", "SQL", "PostgreSQL", "MySQL", "MongoDB", "Redis", "Docker", "Kubernetes",
  "AWS", "Azure", "GCP", "CI/CD", "Git", "REST API", "GraphQL", "Microservices",
  "System Design", "Machine Learning", "Deep Learning", "PyTorch", "TensorFlow", "LLM",
  "RAG", "LangChain", "OpenAI", "Data Structures", "Algorithms", "Linux", "Terraform",
  "Salesforce", "Apex", "LWC", "Sales Cloud", "Service Cloud", "Flows", "SOQL",
  "HTML", "CSS", "Tailwind CSS", "Express.js", "FastAPI", "Django", "Flask",
  "Power BI", "Tableau", "Excel", "Pandas", "NumPy", "Spark", "Kafka", "Agile", "Scrum",
];

const STRONG_ACTION_VERBS = [
  "architected", "built", "engineered", "designed", "developed", "launched", "led",
  "optimized", "reduced", "increased", "automated", "scaled", "migrated", "delivered",
  "implemented", "spearheaded", "improved", "accelerated", "deployed", "integrated",
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function extractSkills(text: string): string[] {
  const found: string[] = [];
  for (const skill of SKILL_DICTIONARY) {
    const regex = new RegExp(`(^|[^a-zA-Z0-9])${escapeRegex(skill)}([^a-zA-Z0-9]|$)`, "i");
    if (regex.test(text)) {
      found.push(skill);
    }
  }
  return found;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const resumeText = String(body?.resumeText || "").trim();
    const targetRole = String(body?.targetRole || "Software Engineer").trim();
    const jobDescription = String(body?.jobDescription || "").trim();

    if (resumeText.length < 80) {
      return NextResponse.json(
        { ok: false, error: "Please paste at least 80 characters of your resume text." },
        { status: 400 }
      );
    }

    const resumeSkills = extractSkills(resumeText);
    const jdSkills = jobDescription
      ? extractSkills(`${targetRole} ${jobDescription}`)
      : extractSkills(targetRole);

    const targetSkillPool =
      jdSkills.length > 0
        ? jdSkills
        : ["Python", "JavaScript", "TypeScript", "React", "Node.js", "SQL", "AWS", "Docker", "Git", "REST API"];

    const resumeLowerSet = new Set(resumeSkills.map((s) => s.toLowerCase()));
    const matchedKeywords = targetSkillPool.filter((s) =>
      resumeLowerSet.has(s.toLowerCase())
    );
    const missingKeywords = targetSkillPool.filter(
      (s) => !resumeLowerSet.has(s.toLowerCase())
    );

    // 1. Skills Match (0-35)
    const matchRatio =
      targetSkillPool.length > 0
        ? matchedKeywords.length / targetSkillPool.length
        : 0.5;
    const skillsMatch = Math.min(
      35,
      Math.round(matchRatio * 29 + Math.min(resumeSkills.length, 6))
    );

    // 2. Impact Metrics (0-20)
    const metricMatches =
      resumeText.match(/(\d+%|\$\d+|\₹\d+|\d+\+?\s*(?:users|ms|x|hrs|hours|days|clients|requests|pipelines|projects|million|k\b))/gi) ||
      [];
    const impactMetrics = Math.min(20, metricMatches.length * 4 + (metricMatches.length > 0 ? 4 : 0));

    // 3. Section Completeness (0-20)
    const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(resumeText);
    const hasPhoneOrLink =
      /(\+?\d[\d\s\-()]{8,}|linkedin\.com|github\.com)/i.test(resumeText);
    const hasExperience = /\b(experience|internship|employment|work history|projects?)\b/i.test(
      resumeText
    );
    const hasEducation = /\b(education|b\.?tech|b\.?e\.?|bachelor|master|university|college|cgpa|gpa)\b/i.test(
      resumeText
    );
    const hasSkillsSection = /\b(skills|technologies|tech stack|tools)\b/i.test(resumeText);

    const sectionCompleteness =
      (hasEmail ? 4 : 0) +
      (hasPhoneOrLink ? 4 : 0) +
      (hasExperience ? 4 : 0) +
      (hasEducation ? 4 : 0) +
      (hasSkillsSection ? 4 : 0);

    // 4. Action Verbs (0-15)
    const lowerResume = resumeText.toLowerCase();
    const matchedVerbs = STRONG_ACTION_VERBS.filter((v) =>
      new RegExp(`\\b${v}\\b`, "i").test(lowerResume)
    );
    const actionVerbs = Math.min(15, matchedVerbs.length * 3);

    // 5. Role Alignment (0-10)
    const roleTokens = targetRole
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 2);
    const roleHits = roleTokens.filter((t) => lowerResume.includes(t)).length;
    const roleAlignment =
      roleTokens.length > 0
        ? Math.min(10, Math.round((roleHits / roleTokens.length) * 10))
        : 6;

    const overallScore = Math.min(
      100,
      skillsMatch + impactMetrics + sectionCompleteness + actionVerbs + roleAlignment
    );

    const grade =
      overallScore >= 85
        ? "A+ ATS Ready"
        : overallScore >= 75
          ? "A Strong"
          : overallScore >= 62
            ? "B Good"
            : overallScore >= 48
              ? "C Needs Tuning"
              : "D High Risk";

    const passProbabilityPct = Math.min(97, Math.max(18, Math.round(overallScore * 0.96)));

    const wordCount = resumeText.split(/\s+/).filter(Boolean).length;
    const formatChecks = [
      {
        label: "Contact email detected",
        passed: hasEmail,
        fix: "Add a professional email address at the top of your resume.",
      },
      {
        label: "LinkedIn / GitHub / Phone detected",
        passed: hasPhoneOrLink,
        fix: "Include a clickable LinkedIn or GitHub URL and phone number.",
      },
      {
        label: "Quantified impact metrics (%, $, ms, scale)",
        passed: metricMatches.length >= 2,
        fix: "Add at least 3 quantified results (e.g., 'Reduced API latency by 42%').",
      },
      {
        label: "Ideal ATS resume length (250–900 words)",
        passed: wordCount >= 220 && wordCount <= 950,
        fix:
          wordCount < 220
            ? "Expand your project and experience bullets with concrete outcomes."
            : "Trim filler lines so your resume fits cleanly on 1–2 pages.",
      },
      {
        label: "Core sections (Experience, Education, Skills)",
        passed: hasExperience && hasEducation && hasSkillsSection,
        fix: "Use standard headings: Experience, Projects, Education, and Technical Skills.",
      },
    ];

    const quickFixes: string[] = [];
    if (missingKeywords.length > 0) {
      quickFixes.push(
        `Add missing target keywords you know: ${missingKeywords.slice(0, 6).join(", ")}.`
      );
    }
    if (impactMetrics < 12) {
      quickFixes.push(
        "Rewrite passive bullets using Google XYZ format: 'Accomplished [X] as measured by [Y], by doing [Z]'."
      );
    }
    if (actionVerbs < 9) {
      quickFixes.push(
        "Start experience bullets with strong verbs like Architected, Automated, Optimized, Built, or Scaled."
      );
    }
    if (!hasEmail || !hasPhoneOrLink) {
      quickFixes.push("Ensure your header contains email, phone, LinkedIn, and GitHub links.");
    }
    if (quickFixes.length === 0) {
      quickFixes.push("Strong ATS foundation! You are ready to auto-apply to matching roles.");
    }

    return NextResponse.json({
      ok: true,
      result: {
        overallScore,
        grade,
        passProbabilityPct,
        wordCount,
        pillars: {
          skillsMatch,
          impactMetrics,
          sectionCompleteness,
          actionVerbs,
          roleAlignment,
        },
        matchedKeywords: Array.from(new Set([...matchedKeywords, ...resumeSkills])).slice(0, 18),
        missingKeywords: missingKeywords.slice(0, 14),
        formatChecks,
        quickFixes,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Could not analyze resume text. Please try again." },
      { status: 500 }
    );
  }
}
