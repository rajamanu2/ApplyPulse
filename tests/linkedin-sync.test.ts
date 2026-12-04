import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, test } from "node:test";
import type * as TestRuntimeMod from "./helpers/test-runtime";

const require = createRequire(import.meta.url);
const { createJiti } = require("jiti") as typeof import("jiti");
const helperJiti = createJiti(import.meta.url, { interopDefault: true });
const {
  assertNoRealNetworkCalls,
  buildMinimalPdfBuffer,
  PortalTestRuntime,
} = helperJiti("./helpers/test-runtime") as typeof TestRuntimeMod;

const SAMPLE_LINKEDIN_PDF_LINES = [
  "Contact",
  "www.linkedin.com/in/gathala-raja-manohar-7517a096 (LinkedIn)",
  "Top Skills",
  "Salesforce Lightning",
  "Apex",
  "Certifications",
  "Salesforce Certified Platform Developer I",
  "Raja Manohar Gathala",
  "Senior Software Developer | Salesforce Certified Administrator, Platform Developer",
  "Hyderabad, Telangana, India",
  "Summary",
  "8+ years building enterprise Salesforce and cloud applications.",
  "Experience",
  "ATBOD",
  "Senior Software Developer",
  "June 2022 - Present (2 years 6 months)",
  "Hyderabad, Telangana, India",
  "CloudQ",
  "Salesforce Developer",
  "March 2020 - May 2022 (2 years 3 months)",
  "Hyderabad, Telangana, India",
  "Google Developer Experts",
  "Community Mentor",
  "January 2019 - February 2020 (1 year 2 months)",
  "DESIRE IT SOLUTIONS",
  "Junior Software Engineer",
  "June 2016 - December 2018 (2 years 7 months)",
  "Page 1 of 2",
  "Education",
  "Jawaharlal Nehru Technological University",
  "B.Tech in Computer Science (2012 - 2016)",
];

describe("LinkedIn Profile Sync Regression Tests", () => {
  test("Syncing /in/gathala-raja-manohar-7517a096 without PDF/livePayload never injects hardcoded CR Infotech or Cerebraix", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "li.nomock@test.local",
        password: "Password123!",
        full_name: "Raja Manohar Gathala",
      });
      assert.equal(reg.status, 201);

      const syncMod = await rt.importMod<typeof import("@/app/api/student/linkedin-sync/route")>(
        "@/app/api/student/linkedin-sync/route"
      );

      const res = await rt.withJar(jar, () =>
        syncMod.POST(
          rt.jsonRequest("/api/student/linkedin-sync", "POST", {
            linkedinUrl: "https://www.linkedin.com/in/gathala-raja-manohar-7517a096",
          })
        )
      );
      assert.equal(res.status, 200);
      const data = (await res.json()) as {
        ok: boolean;
        linkedinProfile: {
          publicUrl: string;
          headline: string;
          experience: Array<{ title: string; company: string; duration: string }>;
        };
        profile: { current_company?: string };
      };

      assert.equal(data.ok, true);
      const serialized = JSON.stringify(data.linkedinProfile);
      assert.ok(!/CR Infotech/i.test(serialized), "Must not inject CR Infotech");
      assert.ok(!/Cerebraix/i.test(serialized), "Must not inject Cerebraix");
      assert.ok(!/RN Placement/i.test(serialized), "Must not inject RN Placement");
      assert.ok(
        !/CR Infotech|Cerebraix/i.test(String(data.profile?.current_company || "")),
        "Profile current_company must not be synthetic"
      );

      // GET /api/student/linkedin-sync must also remain clean
      const getRes = await rt.withJar(jar, () => syncMod.GET());
      assert.equal(getRes.status, 200);
      const getData = (await getRes.json()) as { linkedinProfile: unknown };
      assert.ok(!/CR Infotech|Cerebraix/i.test(JSON.stringify(getData.linkedinProfile)));
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("Syncing LinkedIn PDF and text with ATBOD, CloudQ, Google Developer Experts, DESIRE IT SOLUTIONS extracts real companies, titles, dates, and headline", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "li.pdfreal@test.local",
        password: "Password123!",
        full_name: "Raja Manohar Gathala",
      });
      assert.equal(reg.status, 201);

      const syncMod = await rt.importMod<typeof import("@/app/api/student/linkedin-sync/route")>(
        "@/app/api/student/linkedin-sync/route"
      );

      // 1. Test via pastedText (LinkedIn PDF / copy-pasted profile text)
      const pastedRes = await rt.withJar(jar, () =>
        syncMod.POST(
          rt.jsonRequest("/api/student/linkedin-sync", "POST", {
            linkedinUrl: "https://www.linkedin.com/in/gathala-raja-manohar-7517a096",
            pastedText: SAMPLE_LINKEDIN_PDF_LINES.join("\n"),
          })
        )
      );
      assert.equal(pastedRes.status, 200);
      const pastedData = (await pastedRes.json()) as {
        ok: boolean;
        linkedinProfile: {
          headline: string;
          experience: Array<{ title: string; company: string; duration: string }>;
        };
        profile: { current_company?: string; current_designation?: string };
      };

      assert.equal(pastedData.ok, true);
      assert.equal(
        pastedData.linkedinProfile.headline,
        "Senior Software Developer | Salesforce Certified Administrator, Platform Developer"
      );

      const expCompanies = pastedData.linkedinProfile.experience.map((e) => e.company);
      assert.ok(expCompanies.includes("ATBOD"), `Expected ATBOD in ${JSON.stringify(expCompanies)}`);
      assert.ok(expCompanies.includes("CloudQ"), `Expected CloudQ in ${JSON.stringify(expCompanies)}`);
      assert.ok(
        expCompanies.includes("Google Developer Experts"),
        `Expected Google Developer Experts in ${JSON.stringify(expCompanies)}`
      );
      assert.ok(
        expCompanies.includes("DESIRE IT SOLUTIONS"),
        `Expected DESIRE IT SOLUTIONS in ${JSON.stringify(expCompanies)}`
      );

      const atbod = pastedData.linkedinProfile.experience.find((e) => e.company === "ATBOD");
      assert.equal(atbod?.title, "Senior Software Developer");
      assert.ok(atbod?.duration.includes("June 2022"), `Expected June 2022 in ${atbod?.duration}`);

      const cloudq = pastedData.linkedinProfile.experience.find((e) => e.company === "CloudQ");
      assert.equal(cloudq?.title, "Salesforce Developer");
      assert.ok(cloudq?.duration.includes("March 2020"), `Expected March 2020 in ${cloudq?.duration}`);

      const gde = pastedData.linkedinProfile.experience.find(
        (e) => e.company === "Google Developer Experts"
      );
      assert.equal(gde?.title, "Community Mentor");
      assert.ok(gde?.duration.includes("January 2019"), `Expected January 2019 in ${gde?.duration}`);

      assert.equal(pastedData.profile.current_company, "ATBOD");
      assert.equal(pastedData.profile.current_designation, "Senior Software Developer");

      // 2. Test via uploaded LinkedIn PDF multipart FormData (valid PDF + corrupted/empty PDF -> 400)
      const pdfBytes = buildMinimalPdfBuffer(SAMPLE_LINKEDIN_PDF_LINES);
      const fd = new FormData();
      fd.append("linkedinUrl", "https://www.linkedin.com/in/gathala-raja-manohar-7517a096");
      fd.append("file", new Blob([new Uint8Array(pdfBytes)], { type: "application/pdf" }), "Profile.pdf");
      const pdfRes = await rt.withJar(jar, () =>
        syncMod.POST(
          new Request("http://127.0.0.1/api/student/linkedin-sync", {
            method: "POST",
            body: fd,
          })
        )
      );
      assert.equal(pdfRes.status, 200);
      const pdfData = (await pdfRes.json()) as { ok: boolean; linkedinProfile: unknown };
      assert.equal(pdfData.ok, true);
      assert.ok(!/CR Infotech|Cerebraix/i.test(JSON.stringify(pdfData.linkedinProfile)));

      const badFd = new FormData();
      badFd.append(
        "file",
        new Blob([Buffer.from("not a pdf")], { type: "text/plain" }),
        "profile.txt"
      );
      const badPdfRes = await rt.withJar(jar, () =>
        syncMod.POST(
          new Request("http://127.0.0.1/api/student/linkedin-sync", {
            method: "POST",
            body: badFd,
          })
        )
      );
      assert.equal(badPdfRes.status, 400);
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("Syncing livePayload with real companies preserves all experience entries and headline", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "li.livepayload@test.local",
        password: "Password123!",
        full_name: "Raja Manohar Gathala",
      });
      assert.equal(reg.status, 201);

      const syncMod = await rt.importMod<typeof import("@/app/api/student/linkedin-sync/route")>(
        "@/app/api/student/linkedin-sync/route"
      );

      const liveRes = await rt.withJar(jar, () =>
        syncMod.POST(
          rt.jsonRequest("/api/student/linkedin-sync", "POST", {
            linkedinUrl: "https://www.linkedin.com/in/gathala-raja-manohar-7517a096",
            livePayload: {
              fullName: "Raja Manohar Gathala",
              headline: "Senior Software Developer | Salesforce Certified Administrator, Platform Developer",
              location: "Hyderabad, Telangana, India",
              experience: [
                {
                  title: "Senior Software Developer",
                  company: "ATBOD",
                  duration: "Jun 2022 - Present",
                  summary: "Leading Salesforce Lightning & Apex architecture.",
                },
                {
                  title: "Salesforce Developer",
                  company: "CloudQ",
                  duration: "Mar 2020 - May 2022",
                  summary: "Built LWC and integration pipelines.",
                },
                {
                  title: "Community Mentor",
                  company: "Google Developer Experts",
                  duration: "Jan 2019 - Feb 2020",
                  summary: "Mentored developers on cloud & web.",
                },
                {
                  title: "Junior Software Engineer",
                  company: "DESIRE IT SOLUTIONS",
                  duration: "Jun 2016 - Dec 2018",
                  summary: "Full-stack web development.",
                },
              ],
              topSkills: ["Salesforce Lightning", "Apex", "TypeScript"],
            },
          })
        )
      );
      assert.equal(liveRes.status, 200);
      const liveData = (await liveRes.json()) as {
        linkedinProfile: {
          headline: string;
          experience: Array<{ title: string; company: string; duration: string }>;
        };
      };
      assert.equal(
        liveData.linkedinProfile.headline,
        "Senior Software Developer | Salesforce Certified Administrator, Platform Developer"
      );
      assert.equal(liveData.linkedinProfile.experience.length, 4);
      assert.deepEqual(
        liveData.linkedinProfile.experience.map((e) => e.company),
        ["ATBOD", "CloudQ", "Google Developer Experts", "DESIRE IT SOLUTIONS"]
      );
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });

  test("Section headings (AI & AGENTIC AI PROJECTS) and skill lists (API, Git, Azure DevOps) are never extracted or retained as company/title", async () => {
    const rt = new PortalTestRuntime();
    try {
      await rt.seedControlledCatalog({ jobCount: 3 });
      const jar = rt.createJar();
      const reg = await rt.registerStudent(jar, {
        email: "li.noheading@test.local",
        password: "Password123!",
        full_name: "Test Engineer",
      });
      assert.equal(reg.status, 201);
      const userId = Number((reg.data.user as { id: number }).id);

      const parserMod = await rt.importMod<typeof import("@/lib/resume-parser")>("@/lib/resume-parser");
      assert.equal(parserMod.isSectionHeadingLike("AI & AGENTIC AI PROJECTS"), true);
      assert.equal(parserMod.isSkillListLike("API, Git, Azure DevOps"), true);

      const resumeWithProjectsAndSkills = [
        "Test Engineer",
        "Senior Backend Engineer",
        "SKILLS",
        "API, Git, Azure DevOps",
        "AI & AGENTIC AI PROJECTS",
        "API, Git, Azure DevOps",
        "June 2023 - Present",
        "Built autonomous agent workflows.",
        "EXPERIENCE",
        "Acme Cloud Systems",
        "Senior Backend Engineer",
        "January 2021 - May 2023",
      ].join("\n");

      const parsed = parserMod.extractStructuredFieldsFromResume(resumeWithProjectsAndSkills);
      assert.notEqual(parsed.currentCompany, "AI & AGENTIC AI PROJECTS");
      assert.notEqual(parsed.currentDesignation, "API, Git, Azure DevOps");
      assert.equal(parsed.currentCompany, "Acme Cloud Systems");
      assert.equal(parsed.currentDesignation, "Senior Backend Engineer");

      const syncMod = await rt.importMod<typeof import("@/app/api/student/linkedin-sync/route")>(
        "@/app/api/student/linkedin-sync/route"
      );

      // 1. Syncing pastedText containing section heading + skill list must never produce them as company/title
      const postRes = await rt.withJar(jar, () =>
        syncMod.POST(
          rt.jsonRequest("/api/student/linkedin-sync", "POST", {
            linkedinUrl: "https://www.linkedin.com/in/test-engineer-123",
            pastedText: resumeWithProjectsAndSkills,
          })
        )
      );
      assert.equal(postRes.status, 200);
      const postData = (await postRes.json()) as {
        linkedinProfile: { experience: Array<{ title: string; company: string }> };
        profile: { current_company?: string; current_designation?: string };
      };
      for (const exp of postData.linkedinProfile.experience) {
        assert.ok(!/AI & AGENTIC AI PROJECTS/i.test(exp.company), `Bad company: ${exp.company}`);
        assert.ok(!/API, Git, Azure DevOps/i.test(exp.title), `Bad title: ${exp.title}`);
      }
      assert.notEqual(postData.profile.current_company, "AI & AGENTIC AI PROJECTS");
      assert.notEqual(postData.profile.current_designation, "API, Git, Azure DevOps");

      // 2. Polluted DB values from legacy sync must be automatically cleaned on GET /api/student/linkedin-sync
      const db = await rt.getDb();
      db.prepare(
        `UPDATE student_profiles
         SET current_company = ?, current_designation = ?, linkedin_profile_json = ?
         WHERE user_id = ?`
      ).run(
        "AI & AGENTIC AI PROJECTS",
        "API, Git, Azure DevOps",
        JSON.stringify({
          synced: true,
          experience: [
            {
              title: "API, Git, Azure DevOps",
              company: "AI & AGENTIC AI PROJECTS",
              duration: "7+ Years · Full-time",
              location: "India",
              highlights: [],
            },
          ],
        }),
        userId
      );

      const getRes = await rt.withJar(jar, () => syncMod.GET());
      assert.equal(getRes.status, 200);
      const getData = (await getRes.json()) as {
        linkedinProfile: { experience: Array<{ title: string; company: string }> };
      };
      for (const exp of getData.linkedinProfile.experience) {
        assert.ok(!/AI & AGENTIC AI PROJECTS/i.test(exp.company), `Retained bad company: ${exp.company}`);
        assert.ok(!/API, Git, Azure DevOps/i.test(exp.title), `Retained bad title: ${exp.title}`);
      }

      const rowAfter = db
        .prepare("SELECT current_company, current_designation FROM student_profiles WHERE user_id = ?")
        .get(userId) as { current_company: string; current_designation: string };
      assert.notEqual(rowAfter.current_company, "AI & AGENTIC AI PROJECTS");
      assert.notEqual(rowAfter.current_designation, "API, Git, Azure DevOps");
      assertNoRealNetworkCalls(rt);
    } finally {
      rt.cleanup();
    }
  });
});
