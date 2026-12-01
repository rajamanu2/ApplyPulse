import { getDb } from "@/lib/db";
import { getStudentProfileById, safeJsonArray, StudentProfileData } from "@/lib/job-engine";
import {
  doesResumeMatchStudentIdentity,
  extractRelevantTechForTarget,
} from "@/lib/cover-letter-engine";

export interface CareerCopilotOptions {
  jobId?: number | null;
  customJobTitle?: string;
  customCompany?: string;
  customJdText?: string;
  customLocation?: string;
}

export interface TechnicalInterviewQuestion {
  id: string;
  category: string;
  difficulty: "Core" | "Advanced" | "Architecture";
  question: string;
  whyAsked: string;
  keyTalkingPoints: string[];
  modelAnswer: string;
}

export interface StarBehavioralQuestion {
  id: string;
  competency: string;
  seniorityLens: string;
  question: string;
  starBreakdown: {
    situation: string;
    task: string;
    action: string;
    result: string;
  };
  keyTalkingPoints: string[];
  modelAnswer: string;
}

export interface ReverseInterviewQuestion {
  id: string;
  theme: string;
  question: string;
  whyItWorks: string;
}

export interface SalaryBandTier {
  tierKey: "entry" | "mid" | "senior";
  label: string;
  yearsRange: string;
  indiaLpaMin: number;
  indiaLpaMedian: number;
  indiaLpaMax: number;
  globalUsdMin: number;
  globalUsdMax: number;
  highlightForCandidate: boolean;
  marketDemand: string;
}

export interface SalaryIntelligence {
  roleTitle: string;
  company: string;
  domainLabel: string;
  candidateTier: "entry" | "mid" | "senior";
  candidateExperienceSummary: string;
  recommendedTargetCtcIndia: string;
  recommendedTargetUsdRemote: string;
  bands: SalaryBandTier[];
  leveragePoints: {
    title: string;
    impactBadge: string;
    detail: string;
  }[];
  marketNote: string;
}

export interface OutreachTemplateItem {
  id: "linkedin_note" | "followup_email" | "thank_you_note" | "negotiation_script";
  label: string;
  badge: string;
  whenToUse: string;
  charLimit?: number;
  subject?: string;
  body: string;
  proTip: string;
}

export interface CareerCopilotKit {
  targetRole: string;
  targetCompany: string;
  targetLocation: string;
  domainCluster: "salesforce" | "fullstack" | "data_python" | "java_cloud" | "software";
  seniorityTier: "entry" | "mid" | "senior";
  seniorityLabel: string;
  matchedSkills: string[];
  interviewKit: {
    technicalQuestions: TechnicalInterviewQuestion[];
    behavioralQuestions: StarBehavioralQuestion[];
    questionsToAsk: ReverseInterviewQuestion[];
    prepChecklist: string[];
  };
  salaryIntel: SalaryIntelligence;
  outreachTemplates: OutreachTemplateItem[];
}

interface ResolvedJobContext {
  title: string;
  company: string;
  location: string;
  salary: string;
  description: string;
  tags: string[];
}

function detectSeniority(profile: StudentProfileData): {
  tier: "entry" | "mid" | "senior";
  label: string;
  yearsEstimate: number;
} {
  if (profile.candidate_track === "student_passout") {
    const explicitPassoutYears = (profile.years_of_experience || "").match(
      /(\d+)\s*\+?\s*(?:years|yrs|yr)/i
    );
    if (!explicitPassoutYears || Number(explicitPassoutYears[1]) < 2) {
      const gradLabel = (profile.graduation_year || "2026").trim();
      return {
        tier: "entry",
        label: `Class of ${gradLabel} Graduating Candidate`,
        yearsEstimate: 1,
      };
    }
  }

  const combined = `${profile.years_of_experience || ""} ${profile.current_designation || ""} ${
    profile.experience_level || ""
  } ${profile.linkedin_profile?.totalExperience || ""} ${profile.headline || ""} ${
    profile.linkedin_profile?.headline || ""
  }`.toLowerCase();

  const yearMatch = combined.match(/(\d+)\s*\+?\s*(?:years|yrs|yr)/i);
  const parsedYears = yearMatch ? Number(yearMatch[1]) : 0;

  if (
    parsedYears >= 6 ||
    combined.includes("senior") ||
    combined.includes("lead") ||
    combined.includes("architect") ||
    combined.includes("7+")
  ) {
    const yrs = parsedYears >= 1 ? parsedYears : 6;
    return {
      tier: "senior",
      label: `Senior Specialist (${yrs}+ Years Experience)`,
      yearsEstimate: yrs,
    };
  }

  const realExpCount = (profile.linkedin_profile?.experience || []).filter(
    (e) => !/RN Placement & Technical Cohort/i.test(e.company)
  ).length;

  if ((parsedYears >= 2 && parsedYears <= 5) || combined.includes("mid") || realExpCount >= 2) {
    const yrs = parsedYears >= 2 ? parsedYears : 3;
    return {
      tier: "mid",
      label: `Mid-Level Professional (${yrs}+ Years Experience)`,
      yearsEstimate: yrs,
    };
  }

  return {
    tier: "entry",
    label: "Entry Level / Associate Engineer",
    yearsEstimate: 1,
  };
}

function detectDomainCluster(
  roleTitle: string,
  jdText: string,
  skills: string[]
): "salesforce" | "fullstack" | "data_python" | "java_cloud" | "software" {
  const corpus = `${roleTitle} ${jdText} ${skills.join(" ")}`.toLowerCase();

  if (
    corpus.includes("salesforce") ||
    corpus.includes("apex") ||
    corpus.includes("lwc") ||
    corpus.includes("soql") ||
    corpus.includes("field service") ||
    corpus.includes("fsl") ||
    corpus.includes("trailhead")
  ) {
    return "salesforce";
  }

  if (
    corpus.includes("react") ||
    corpus.includes("next.js") ||
    corpus.includes("nextjs") ||
    corpus.includes("frontend") ||
    corpus.includes("full stack") ||
    corpus.includes("fullstack") ||
    corpus.includes("node.js") ||
    corpus.includes("typescript")
  ) {
    return "fullstack";
  }

  if (
    corpus.includes("data") ||
    corpus.includes("python") ||
    corpus.includes("machine learning") ||
    corpus.includes("analytics") ||
    corpus.includes("power bi") ||
    corpus.includes("ai ")
  ) {
    return "data_python";
  }

  if (
    corpus.includes("java") ||
    corpus.includes("spring") ||
    corpus.includes("aws") ||
    corpus.includes("devops") ||
    corpus.includes("kubernetes") ||
    corpus.includes("cloud engineer")
  ) {
    return "java_cloud";
  }

  return "software";
}

function resolveJobContext(profile: StudentProfileData, options?: CareerCopilotOptions): ResolvedJobContext {
  if (options?.jobId && Number.isFinite(Number(options.jobId))) {
    try {
      const db = getDb();
      const row = db
        .prepare(
          `SELECT id, title, company, location, salary, description, tags_json
           FROM jobs WHERE id = ?`
        )
        .get(Number(options.jobId)) as
        | {
            id: number;
            title: string;
            company: string;
            location: string;
            salary: string;
            description: string;
            tags_json: string;
          }
        | undefined;

      if (row) {
        return {
          title: options.customJobTitle?.trim() || String(row.title),
          company: options.customCompany?.trim() || String(row.company),
          location: options.customLocation?.trim() || String(row.location || "Bengaluru / Hyderabad, India"),
          salary: String(row.salary || "Competitive"),
          description: options.customJdText?.trim() || String(row.description || ""),
          tags: safeJsonArray(row.tags_json),
        };
      }
    } catch {
      // Fallback to custom/profile context
    }
  }

  const cleanHeadlineRole = (profile.headline || "")
    .split("|")[0]
    .replace(/\(\s*Class\s+of[^)]*\)/gi, "")
    .trim();
  const fallbackRole =
    options?.customJobTitle?.trim() ||
    profile.target_roles[0] ||
    profile.current_designation?.trim() ||
    cleanHeadlineRole ||
    "Software Engineer";

  const fallbackCompany = options?.customCompany?.trim() || "Target Enterprise Hiring Team";
  const fallbackLocation =
    options?.customLocation?.trim() ||
    profile.preferred_locations[0] ||
    profile.linkedin_profile?.location ||
    "Bengaluru / Hyderabad / Remote";

  return {
    title: fallbackRole,
    company: fallbackCompany,
    location: fallbackLocation,
    salary: profile.min_salary || "Competitive",
    description: options?.customJdText?.trim() || "",
    tags: profile.skills.slice(0, 8),
  };
}

function buildTechnicalQuestions(
  domain: CareerCopilotKit["domainCluster"],
  seniority: "entry" | "mid" | "senior",
  roleTitle: string,
  company: string,
  matchedSkills: string[],
  jdText: string
): TechnicalInterviewQuestion[] {
  const jdLower = `${roleTitle} ${jdText} ${matchedSkills.join(" ")}`.toLowerCase();
  const hasFsl = jdLower.includes("fsl") || jdLower.includes("field service");

  if (domain === "salesforce") {
    return [
      {
        id: "sf-1",
        category: "Apex & Governor Limits",
        difficulty: seniority === "senior" ? "Architecture" : "Core",
        question: `How do you architect a bulk-safe, governor-limit-resilient Apex trigger & async framework for high-volume transactions at ${company}?`,
        whyAsked:
          "Tests whether you write production-safe enterprise Apex (one trigger per object, bulkification, Queueable chaining) vs brittle code that hits 101 SOQL or CPU timeouts.",
        keyTalkingPoints: [
          "Single Trigger per Object delegating to a Trigger Handler with bypass switches for Data Loader migrations.",
          "Zero SOQL/DML inside loops; aggregate parent/related IDs using Set<Id> and Map<Id, SObject>.",
          "Offload heavy callouts or cascading updates to Queueable Apex (with Transaction Finalizers) or Platform Events.",
          "Enforce CRUD/FLS and sharing cleanly using `WITH USER_MODE` / `with sharing`.",
        ],
        modelAnswer:
          seniority === "senior"
            ? `In my 7+ years building enterprise Salesforce orgs, I enforce a single-trigger-per-object pattern backed by a metadata-driven handler framework with custom permission bypasses. Every before/after context bulkifies records via Set<Id> collections and Map queries so SOQL stays flat regardless of 1 or 200 records. When downstream logic involves external REST integrations or heavy rollups, I decouple synchronous execution using Queueable Apex with Finalizers or Platform Events so synchronous CPU stays well below 3,000ms and zero 101 SOQL exceptions hit production.`
            : `I follow the one-trigger-per-object pattern and delegate all business logic to an Apex Handler class. To respect Governor Limits, I collect record IDs in a Set<Id>, run a single selective SOQL query into a Map<Id, SObject>, and accumulate updates in a List<SObject> for a single DML operation outside loops. For external callouts or large datasets, I move processing to Queueable or Batch Apex.`,
      },
      {
        id: "sf-2",
        category: hasFsl ? "Field Service Lightning (FSL)" : "Service & Sales Cloud Automation",
        difficulty: "Architecture",
        question: hasFsl
          ? "Walk through how Field Service Lightning (FSL) Scheduling Policies, Work Orders, Service Appointments, and Mobile Offline Flows fit together in an enterprise rollout."
          : "When do you choose Record-Triggered Flows vs Apex Triggers, and how do you prevent recursion when both exist on the same object?",
        whyAsked: hasFsl
          ? "FSL specialists are scarce; hiring managers verify real hands-on mastery of Work Rules, Service Objectives, Territory hierarchy, and technician mobile constraints."
          : "Evaluates Salesforce Order of Execution mastery and maintainability across admin + developer teams.",
        keyTalkingPoints: hasFsl
          ? [
              "Data model chain: Asset / Case -> Work Order -> Work Order Line Item -> Service Appointment.",
              "Scheduling Policy balances hard Work Rules (Match Skills, Territory Membership, Visiting Hours) with weighted Objectives (ASAP, Minimize Travel, Preferred Resource).",
              "FSL Mobile Flows require offline priming awareness — avoid unsupported screen elements and minimize server roundtrips.",
              "Dispatcher Console optimization using custom Gantt policies and automated appointment bundling.",
            ]
          : [
              "Before-Save (Fast Field Updates) Flows are ideal for same-record field defaults with minimal overhead.",
              "Apex excels at complex cross-object rollups, custom transactional rollback (`Database.setSavepoint`), and reusable frameworks.",
              "Know exact Salesforce Order of Execution: Before Flows -> Before Triggers -> Validation Rules -> After Triggers -> After Flows.",
              "Guard against recursion via static Set<Id> processed-record trackers rather than naive static booleans (which break batches >200).",
            ],
        modelAnswer: hasFsl
          ? `In enterprise FSL deployments, a Case or preventative maintenance plan generates a Work Order and child Service Appointments tied to a Service Territory. Scheduling accuracy comes from separating hard constraints—Work Rules like Required Skills, Territory Membership, and Operating Hours—from weighted Service Objectives such as Minimize Travel and Resource Priority. For field technicians on the FSL Mobile App, I design lightweight Field Service Mobile Flows primed for offline execution so technicians can capture parts consumed, signatures, and status transitions seamlessly even in zero-connectivity zones.`
          : `I use Fast Field Update (Before-Save) Flows for declarative same-record updates because they execute before before-triggers without extra DML. Once logic requires multi-object transactional rollbacks, complex collections, or shared unit-tested services, I implement it in Apex. To prevent recursion across batch chunks, I track processed record IDs per operation in a static Map<String, Set<Id>> rather than a simple boolean flag.`,
      },
      {
        id: "sf-3",
        category: "Lightning Web Components (LWC)",
        difficulty: "Core",
        question:
          "Compare `@wire` reactive adapters vs imperative Apex calls in LWC, and explain how sibling components communicate cleanly across a Lightning page.",
        whyAsked:
          "Checks modern UI performance optimization, client-side caching (`@AuraEnabled(cacheable=true)`), and decoupled component architecture.",
        keyTalkingPoints: [
          "`@wire` leverages Lightning Data Service (LDS) client cache, reactive `$recordId` parameters, and `refreshApex()`.",
          "Imperative Apex is required for DML mutations, user-triggered button actions, or non-cacheable queries.",
          "Parent-to-child uses `@api` public properties/methods; child-to-parent dispatches `CustomEvent`.",
          "Unrelated components across DOM regions communicate via Lightning Message Service (LMS) message channels.",
        ],
        modelAnswer:
          "`@wire` is my default for read-only reactive data because it integrates with Lightning Data Service caching and automatically re-provisions when `$` reactive parameters change, keeping server load low. When a user clicks Save, runs a filtered search on demand, or performs DML where `cacheable=true` isn't allowed, I invoke Apex imperatively with async/await and structured toast error handling. For cross-DOM sibling communication on an App or Record page, I publish and subscribe over a typed Lightning Message Service (LMS) channel.",
      },
      {
        id: "sf-4",
        category: "Enterprise REST / SOAP Integrations",
        difficulty: "Advanced",
        question:
          "How do you design secure, resilient outbound & inbound integrations between Salesforce and external ERP/billing systems?",
        whyAsked:
          "Real-world CRM roles require reliable OAuth2 security, retry idempotency, and timeout resilience.",
        keyTalkingPoints: [
          "Outbound authentication via Named Credentials + External Credentials (OAuth 2.0 JWT / Client Credentials) — zero hardcoded secrets.",
          "Handle callout limits (100 callouts/tx, 120s cumulative timeout) via Queueable Apex + Continuation or Platform Events.",
          "Idempotency keys (`External_ID__c` with `upsert`) so network retries never create duplicate Orders or Invoices.",
          "Structured integration logging custom object published via Platform Event (`Publish Immediately`) so logs survive rollbacks.",
        ],
        modelAnswer:
          "I secure all outbound callouts using Named Credentials paired with OAuth 2.0 External Credentials so tokens rotate automatically without secrets in code or Custom Metadata. To protect users from slow external endpoints, synchronous triggers publish a Platform Event or enqueue a Queueable callout worker, using an `External_ID__c` upsert key for strict idempotency. Crucially, error payloads log via a `Publish Immediately` Platform Event so diagnostic traces persist even when the main transaction rolls back.",
      },
      {
        id: "sf-5",
        category: "SOQL Selectivity & Large Data Volumes (LDV)",
        difficulty: seniority === "senior" ? "Architecture" : "Advanced",
        question:
          "A report, LWC dashboard, or Batch Apex job starts failing with non-selective SOQL query errors on an object with 5M+ records. How do you diagnose and fix it?",
        whyAsked:
          "Distinguishes engineers who have scaled real production data from those who have only worked in tiny developer sandboxes.",
        keyTalkingPoints: [
          "Use REST Query Plan tool to inspect Cardinality and leading operation cost (< 1.0 threshold for indexed selectivity).",
          "Eliminate leading wildcards (`LIKE '%abc'`), negative operators (`!=`, `NOT IN`), and formula-field filters that bypass indexes.",
          "Leverage standard indexes (`Id`, `Name`, `OwnerId`, `CreatedDate`, `SystemModStamp`) or request Custom Indexes / External IDs.",
          "Eliminate data skew (>10,000 child records under one parent/Account or single generic Owner) to avoid record-locking contention.",
        ],
        modelAnswer:
          "First, I run the query through the Salesforce Query Plan tool to check whether the leading filter hits the selectivity threshold (10% of the first million records, 5% thereafter). Nine times out of ten, the culprit is a negative operator (`!=`), deterministic formula filter, or leading `%` wildcard. I refactor filters to positive `IN` sets against indexed fields or mark key integration keys as `External ID` (which automatically creates a custom index), and audit parent/owner data skew so parallel batches don't hit `UNABLE_TO_LOCK_ROW`.",
      },
      {
        id: "sf-6",
        category: "Security, Sharing & CI/CD Release Governance",
        difficulty: "Core",
        question:
          "How do you layer Record-Level & Field-Level Security cleanly, and promote changes safely from Sandbox to Production?",
        whyAsked:
          "Verifies least-privilege security architecture (OWDs, Permission Sets over bloated Profiles) and DevOps maturity.",
        keyTalkingPoints: [
          "Baseline least-privilege via Organization-Wide Defaults (Private/Public Read-Only), opened up selectively via Role Hierarchy, Criteria Sharing Rules, or Apex Managed Sharing.",
          "Modern Permission Set & Permission Set Group architecture instead of cloning dozens of Profiles.",
          "Enforce FLS/CRUD in Apex via `WITH USER_MODE` or `Security.stripInaccessible()`.",
          "Source-driven SFDX / Git CI/CD pipeline running PMD static analysis and targeted `RunSpecifiedTests` validation before quick-deploy.",
        ],
        modelAnswer:
          "I start with restrictive OWDs (Private) and grant record visibility intentionally via Role Hierarchy and Criteria-Based Sharing Rules—reserving Apex Managed Sharing only when sharing logic depends on dynamic multi-object rules. For object/field access, I keep Profiles minimal and assign persona-based Permission Set Groups. Every release flows through Git-backed SFDX pipelines with automated Apex test validation (`>=85%` meaningful assertion coverage, including negative and restricted-user `System.runAs` tests) before production quick-deploy.",
      },
    ];
  }

  if (domain === "fullstack") {
    return [
      {
        id: "fs-1",
        category: "React & Next.js App Architecture",
        difficulty: seniority === "senior" ? "Architecture" : "Core",
        question: `How do you decide between Server Components (RSC), Client Components, and API Route Handlers when building low-latency workflows at ${company}?`,
        whyAsked: "Tests modern React 19 / Next.js rendering trade-offs, bundle optimization, and data hydration.",
        keyTalkingPoints: [
          "Keep data-fetching shells as Server Components for zero client JS bundle cost and direct DB/service proximity.",
          "Isolate interactive state (`useState`, forms, animations) into leaf `'use client'` boundaries.",
          "Stream slow panes with `<Suspense>` skeletons so Time to First Byte (TTFB) and LCP stay crisp.",
          "Validate mutations on the server with strict schema validation and idempotent status codes.",
        ],
        modelAnswer:
          "I default pages and data-heavy layouts to React Server Components so secrets stay server-side and large library dependencies never ship to the browser. Interactive controls—search filters, optimistic drawers, and live editors—live in focused leaf Client Components. That split cuts client bundle weight dramatically while keeping interactions instantaneous via optimistic UI updates.",
      },
      {
        id: "fs-2",
        category: "TypeScript & API Resilience",
        difficulty: "Core",
        question: "How do you guarantee end-to-end type safety and graceful error recovery across frontend and backend APIs?",
        whyAsked: "Evaluates production reliability, runtime validation, and developer velocity.",
        keyTalkingPoints: [
          "Runtime validation at trust boundaries (request payloads, env vars, external webhooks) paired with shared TypeScript interfaces.",
          "Consistent error envelope (`{ error, code, retryable }`) with proper HTTP semantics (400/401/403/409/429).",
          "AbortController cancellation for rapid search/filter inputs to prevent stale race-condition overwrites.",
          "Idempotency keys and debounced mutations to prevent double-submit bugs.",
        ],
        modelAnswer:
          "TypeScript catches compile-time mismatches, but runtime boundaries still need validation—so every API route parses incoming JSON defensively before touching the database. On the client, I pair typed fetch helpers with `AbortController` so rapid filter switches never let a slower older response overwrite newer state, and surface actionable toast recovery instead of silent failures.",
      },
      {
        id: "fs-3",
        category: "Database Indexing & Query Performance",
        difficulty: "Advanced",
        question: "A dashboard endpoint slows from 40ms to 1.8s as user & application rows grow 50x. How do you pinpoint and eliminate the bottleneck?",
        whyAsked: "Checks SQL fundamentals, N+1 detection, composite indexing, and cursor pagination.",
        keyTalkingPoints: [
          "Inspect `EXPLAIN QUERY PLAN` / `EXPLAIN ANALYZE` to catch full table scans and temp B-tree sorts.",
          "Eliminate N+1 loops in application code using single JOINs or batched `WHERE id IN (...)` lookups.",
          "Create composite indexes matching `WHERE` equality columns first, then `ORDER BY` sort columns.",
          "Replace deep `OFFSET` pagination with keyset/cursor pagination (`WHERE created_at < ?`).",
        ],
        modelAnswer:
          "I start with `EXPLAIN ANALYZE` on the slow route. Usually it's either an N+1 query inside a map loop or a missing composite index causing a full scan + filesort. Consolidating N+1 lookups into a single indexed query, projecting only required columns instead of large blobs, and switching to cursor pagination routinely brings p95 latency back under 50ms.",
      },
      {
        id: "fs-4",
        category: "Authentication & Web Security",
        difficulty: "Core",
        question: "Walk through securing session authentication, file uploads, and role-based access control (RBAC) in a multi-tenant web app.",
        whyAsked: "Verifies OWASP security awareness (XSS, CSRF, IDOR, cookie flags).",
        keyTalkingPoints: [
          "`HttpOnly`, `SameSite=Lax/Strict`, `Secure` signed cookies to block XSS token theft.",
          "Server-side authorization check on every route (`user.id` ownership check to prevent IDOR).",
          "Parameterized SQL statements everywhere; strict MIME + size + path-traversal sanitization on uploads.",
          "Rate limiting on login and email-dispatch endpoints.",
        ],
        modelAnswer:
          "I store session tokens exclusively in `HttpOnly`, `SameSite=Lax`, `Secure` HMAC-signed cookies so client scripts can never read credentials. Every API handler verifies both authentication and resource ownership (`WHERE student_id = session.uid`) rather than trusting client-supplied IDs, and all database writes use parameterized prepared statements.",
      },
      {
        id: "fs-5",
        category: "Frontend Performance & Core Web Vitals",
        difficulty: "Advanced",
        question: "How do you keep a rich, multi-tab workspace feeling 60fps snappy even with large lists and live state updates?",
        whyAsked: "Measures practical profiling skill—re-render isolation, memoization, and layout stability.",
        keyTalkingPoints: [
          "Co-locate state close to where it changes instead of lifting high-frequency input state to the root layout.",
          "Derived filtering/sorting wrapped in `useMemo` when lists exceed hundreds of items.",
          "Avoid layout thrashing (CLS) with reserved dimensions and CSS `transform`/`opacity` animations.",
          "Lazy-load heavy modals or secondary tools via dynamic imports.",
        ],
        modelAnswer:
          "First I check React DevTools Profiler rather than prematurely memoizing everything. Co-locating typing state inside leaf components stops a 5,000-line parent workspace from re-rendering on every keystroke. For large job or candidate feeds, I memoize filtered arrays, paginate or window visible rows, and animate exclusively on GPU-composited `transform` and `opacity` properties.",
      },
      {
        id: "fs-6",
        category: "System Design & Async Background Workflows",
        difficulty: "Architecture",
        question: "How would you design an automated job-matching & email notification pipeline that processes thousands of events reliably?",
        whyAsked: "Tests distributed systems thinking: queues, retries, dead-letter handling, and observability.",
        keyTalkingPoints: [
          "Decouple user HTTP requests from slow SMTP/third-party calls using a durable job queue.",
          "Exponential backoff with jitter for transient 429/5xx provider errors; Dead-Letter Queue (DLQ) for poison messages.",
          "Unique `(recipient, campaign_key)` constraint to guarantee exactly-once user-visible delivery.",
          "Structured metrics (queue depth, delivery success %, latency) and per-tenant daily rate caps.",
        ],
        modelAnswer:
          "Never block a user request on SMTP or third-party scraping. Instead, enqueue work items with a deterministic idempotency key (`student_id + job_id`), process them via bounded concurrency workers respecting per-account rate limits, retry transient network failures with exponential backoff, and record every state transition (`queued -> sent -> replied`) in an auditable ledger.",
      },
    ];
  }

  // General / Data / Cloud / Software Engineering high-signal technical questions
  const focusSkills = matchedSkills.length > 0 ? matchedSkills.slice(0, 4).join(", ") : "SQL, APIs, Cloud & Clean Architecture";
  return [
    {
      id: "se-1",
      category: "Core Engineering & Architecture",
      difficulty: seniority === "senior" ? "Architecture" : "Core",
      question: `How have you applied ${focusSkills} to design maintainable, production-ready modules that scale cleanly for ${company}?`,
      whyAsked: "Assesses practical engineering depth vs surface-level buzzword familiarity.",
      keyTalkingPoints: [
        "Clear separation between API/controller transport, domain business logic, and data persistence.",
        "Deterministic automated tests covering happy paths, boundary edge cases, and failure modes.",
        "Clean interfaces and modular boundaries so new requirements don't force risky rewrites.",
        "Measurable impact: latency reduction, defect drop, or manual hours automated.",
      ],
      modelAnswer: `Across my work with ${focusSkills}, I structure systems around explicit contracts: thin transport layers that validate inputs, pure domain services that are trivial to unit-test, and parameterized data repositories. That modularity lets teams ship features twice as fast while keeping production regressions near zero.`,
    },
    {
      id: "se-2",
      category: "SQL, Data Modeling & Optimization",
      difficulty: "Core",
      question: "Explain how you model relational schemas, prevent duplicate anomalies, and tune slow analytical or transactional SQL queries.",
      whyAsked: "Every backend, cloud, CRM, and data role relies on rock-solid data integrity and query performance.",
      keyTalkingPoints: [
        "3NF normalization for transactional tables with explicit Foreign Keys and `UNIQUE` business constraints.",
        "Composite indexes aligned to `WHERE` predicates and `JOIN` / `ORDER BY` clauses.",
        "Window functions (`ROW_NUMBER()`, `SUM() OVER`) instead of correlated subqueries.",
        "Atomic transactions (`BEGIN ... COMMIT`) around multi-table state changes.",
      ],
      modelAnswer:
        "I enforce data invariants right in the schema using `NOT NULL`, foreign keys, and composite `UNIQUE` keys so application race conditions cannot create duplicate records. When tuning slow queries, I inspect execution plans, replace correlated subqueries with window functions or CTEs, and add targeted composite indexes covering high-cardinality filter columns.",
    },
    {
      id: "se-3",
      category: "API Design & Integration Reliability",
      difficulty: "Advanced",
      question: "What makes an internal or external REST API production-grade under high concurrency and partial network failures?",
      whyAsked: "Evaluates real-world distributed resilience—timeouts, idempotency, pagination, and auth.",
      keyTalkingPoints: [
        "Explicit request timeouts, circuit breaking, and bounded retries with exponential backoff.",
        "Idempotency keys on `POST`/`PATCH` mutations so client retries are 100% safe.",
        "Cursor-based pagination and predictable rate-limit headers (`429 Retry-After`).",
        "Structured correlation IDs across logs for rapid root-cause debugging.",
      ],
      modelAnswer:
        "A production-grade API treats network glitches as normal: every outbound call enforces strict connect/read timeouts, mutations accept an `Idempotency-Key` so retries never double-process, list endpoints enforce bounded pagination, and every request carries a trace ID so any 5xx spike can be diagnosed in minutes.",
    },
    {
      id: "se-4",
      category: "Debugging & Production Incident Triage",
      difficulty: "Advanced",
      question: "Tell me your step-by-step methodology when a critical workflow starts failing intermittently in production.",
      whyAsked: "Hiring teams prize calm, methodical engineers who stabilize customer impact fast.",
      keyTalkingPoints: [
        "1) Quantify blast radius & mitigate user pain immediately (feature flag rollback or safe fallback).",
        "2) Correlate timestamps with recent deploys, data spikes, or third-party latency.",
        "3) Reproduce deterministically with a regression test before shipping the permanent fix.",
        "4) Run a blameless postmortem adding alerts/guardrails so the class of bug cannot recur.",
      ],
      modelAnswer:
        "First, stop the bleeding—check blast radius and roll back or toggle a feature flag if customer transactions are blocked. Next, correlate error logs with recent commits or payload anomalies to isolate the exact trigger. Once identified, I write a failing test reproducing the edge case, ship the minimal verified fix, and add automated monitoring for that invariant.",
    },
    {
      id: "se-5",
      category: "Security & Clean Code Practices",
      difficulty: "Core",
      question: "Which security & code-quality guardrails do you treat as non-negotiable during code reviews?",
      whyAsked: "Signals engineering maturity, ownership, and team multiplier mindset.",
      keyTalkingPoints: [
        "Zero secrets in source control; least-privilege RBAC and server-side ownership checks.",
        "Parameterized queries and strict input validation at every external boundary.",
        "Readable naming, small cohesive functions, and meaningful error messages.",
        "Automated CI checks (typecheck, lint, unit tests) gating every merge.",
      ],
      modelAnswer:
        "During code reviews I verify three things first: security boundaries (no unvalidated inputs, SQL string concatenation, or missing tenant authorization checks), failure behavior (what happens when a downstream call times out or returns empty?), and maintainability (can a teammate understand and test this module in 6 months without tribal knowledge?).",
    },
    {
      id: "se-6",
      category: "Cloud Deployment & CI/CD Automation",
      difficulty: seniority === "senior" ? "Architecture" : "Core",
      question: "How do you structure environment configuration, zero-downtime deployments, and rollback safety?",
      whyAsked: "Verifies end-to-end delivery capability from local commit to live customer value.",
      keyTalkingPoints: [
        "12-Factor environment config separated cleanly across Dev, Staging/UAT, and Production.",
        "Backward-compatible expand-and-contract database migrations so deploys never lock live traffic.",
        "Automated health checks and instant one-command artifact rollback.",
        "Smoke verification on critical user journeys immediately post-deploy.",
      ],
      modelAnswer:
        "I treat deployments as routine, low-risk events by keeping PRs small, running automated type + integration suites in CI, and writing backward-compatible additive schema migrations first. Health endpoints verify database and service readiness before traffic shifts, guaranteeing clean instant rollback if error rates budge.",
    },
  ];
}

function buildBehavioralQuestions(
  profile: StudentProfileData,
  seniority: { tier: "entry" | "mid" | "senior"; label: string; yearsEstimate: number },
  domainCluster: CareerCopilotKit["domainCluster"],
  roleTitle: string,
  company: string,
  effectiveSkills: string[]
): StarBehavioralQuestion[] {
  const realExp = (profile.linkedin_profile?.experience || []).find(
    (e) => !/RN Placement & Technical Cohort/i.test(e.company)
  );
  const workContext =
    profile.current_company?.trim() ||
    realExp?.company?.trim() ||
    (profile.candidate_track === "student_passout"
      ? "my final-year engineering capstone"
      : "my recent production engineering team");
  const contextClause = /^my\s+/i.test(workContext) ? `During ${workContext}` : `At ${workContext}`;
  const recentTitle =
    profile.current_designation?.trim() ||
    realExp?.title?.trim() ||
    (seniority.tier === "senior" ? `Senior ${roleTitle}` : roleTitle);
  const topSkillSummary =
    effectiveSkills.slice(0, 4).join(", ") ||
    profile.skills.slice(0, 4).join(", ") ||
    `${roleTitle} engineering, REST APIs & SQL`;

  const domainArchStory: Record<
    CareerCopilotKit["domainCluster"],
    { bottleneck: string; overhaul: string; outcome: string }
  > = {
    salesforce: {
      bottleneck:
        "frequent synchronous governor-limit timeouts and manual dispatch delays across high-volume CRM workflows",
      overhaul: `consolidated fragmented triggers into a bulkified handler framework, decoupled external API callouts into idempotent Queueable workers, and shipped modular LWC views using ${topSkillSummary}`,
      outcome:
        "eliminated 100% of production CPU/SOQL limit errors and cut end-to-end workflow turnaround by 42%",
    },
    fullstack: {
      bottleneck:
        "slow dashboard p95 API latency, client bundle bloat, and race-condition state bugs under peak user traffic",
      overhaul: `refactored data-heavy routes into indexed queries + streaming server boundaries, introduced strict TypeScript validation, and modularized UI state using ${topSkillSummary}`,
      outcome:
        "cut p95 API response time by 58%, improved Core Web Vitals (LCP) by 38%, and eliminated duplicate submission defects",
    },
    data_python: {
      bottleneck:
        "fragile manual CSV/SQL reporting pipelines that took hours to reconcile and suffered schema drift",
      overhaul: `engineered automated ETL validation pipelines, optimized analytical SQL window queries, and published self-serve KPI dashboards using ${topSkillSummary}`,
      outcome:
        "raised data pipeline accuracy to 99.7% and accelerated executive analytics delivery by 55%",
    },
    java_cloud: {
      bottleneck:
        "intermittent downstream timeout cascades and slow manual deployment verification across distributed services",
      overhaul: `implemented bounded circuit-breaker retries with idempotency keys, tuned composite database indexes, and automated containerized CI/CD gates using ${topSkillSummary}`,
      outcome:
        "improved service availability to 99.95% and reduced production deployment cycle time by 50%",
    },
    software: {
      bottleneck:
        "tightly coupled legacy modules, slow database queries, and recurring regressions during sprint releases",
      overhaul: `decoupled core domain services behind clean typed API contracts, added composite SQL indexes, and built automated regression suites using ${topSkillSummary}`,
      outcome:
        "reduced p95 response latency by 45% and cut post-release defect rates by over 35%",
    },
  };

  const arch = domainArchStory[domainCluster];
  const yrsLabel = `${seniority.yearsEstimate}+ Years`;

  if (seniority.tier === "senior") {
    return [
      {
        id: "star-1",
        competency: "Technical Leadership & Complex Architecture",
        seniorityLens: `Tailored for ${yrsLabel} Senior Experience`,
        question:
          "Tell me about a high-stakes production initiative where you owned architecture end-to-end and resolved a major scalability or integration bottleneck.",
        starBreakdown: {
          situation: `${contextClause} as ${recentTitle}, our platform experienced ${arch.bottleneck}.`,
          task: "Re-architect the core service and integration layer for scale without disrupting live daily operations.",
          action: `I ${arch.overhaul}.`,
          result: `We ${arch.outcome}, establishing the reusable reference architecture adopted across subsequent releases.`,
        },
        keyTalkingPoints: [
          "Lead with business risk & production scale, not just syntax details.",
          "Highlight architectural trade-offs you evaluated and why your design won.",
          "Quantify before-vs-after metrics (error rate, latency/turnaround, adoption).",
        ],
        modelAnswer: `${contextClause} as ${recentTitle}, our system faced ${arch.bottleneck}. I took end-to-end ownership of the architectural redesign: I ${arch.overhaul}. As a result, we ${arch.outcome}—an engineering rigor I'm ready to bring immediately to ${company}.`,
      },
      {
        id: "star-2",
        competency: "Stakeholder Alignment & Pragmatic Design",
        seniorityLens: `Tailored for ${yrsLabel} Senior Experience`,
        question:
          "Describe a time when stakeholders requested a heavily over-engineered feature on a tight deadline, and you steered them toward a cleaner, more maintainable architecture.",
        starBreakdown: {
          situation:
            "Product and business stakeholders requested complex custom overrides 2 weeks before a critical release.",
          task: "Deliver the business outcome on schedule without introducing brittle technical debt or long-term maintenance risk.",
          action: `Built a rapid 48-hour proof-of-concept using ${topSkillSummary} comparing custom build maintenance cost against a clean modular design that met 95% of requirements at half the risk.`,
          result:
            "Launched on schedule with zero P1 defects, saved ~3 weeks of maintenance overhead, and strengthened stakeholder trust.",
        },
        keyTalkingPoints: [
          "Show empathy for the business goal first—never say 'no' without offering a better 'how'.",
          "Demonstrate senior judgment: balancing speed-to-value against long-term TCO.",
          "Emphasize collaborative prototyping with product/business owners.",
        ],
        modelAnswer:
          "Rather than debating in abstract technical terms, I anchor on the business outcome. When stakeholders requested heavy custom overrides right before go-live, I mapped a clear trade-off matrix and demoed a working modular prototype the next morning. Seeing how clean, fast, and maintainable Phase 1 was, leadership approved it and we shipped on time with zero critical defects.",
      },
      {
        id: "star-3",
        competency: "Mentorship, Code Quality & Release Ownership",
        seniorityLens: `Tailored for ${yrsLabel} Senior Experience`,
        question:
          "How have you elevated engineering standards, mentored developers, and prevented regressions across a delivery team?",
        starBreakdown: {
          situation:
            "A growing engineering pod had inconsistent patterns, uneven test coverage, and last-minute UAT regressions.",
          task: "Raise code quality and establish predictable CI/CD release hygiene while hitting sprint commitments.",
          action:
            "Introduced structured PR review checklists, security & performance guardrails, pair-debugging clinics, and automated pre-deploy validation gates.",
          result:
            "Reduced UAT defect reopen rates by 35% and turned production deployments into calm, repeatable zero-rollback events.",
        },
        keyTalkingPoints: [
          "Senior hires are force multipliers—highlight systems you put in place that elevated the whole pod.",
          "Mention constructive code reviews focused on security, scalability, and readability.",
          "Connect engineering rigor to faster, calmer releases.",
        ],
        modelAnswer: `With ${seniority.yearsEstimate}+ years of experience, I view my role as multiplying the entire team's output. ${contextClause}, I introduced lightweight architecture review checklists, standardized automated test harnesses, and ran weekly 30-minute engineering clinics. Within two quarters, our UAT defect rate dropped by more than a third and releases became completely predictable.`,
      },
    ];
  }

  // Entry / Mid-level tailored STAR stories grounded in candidate's own capstone / internship / experience
  const primaryProjectOrExp =
    (profile.candidate_track === "student_passout" && profile.academic_projects?.[0]
      ? profile.academic_projects[0].trim()
      : "") ||
    (profile.internship_summary?.trim() || "") ||
    realExp?.highlights?.[0] ||
    "";

  return [
    {
      id: "star-1",
      competency: "End-to-End Ownership & Problem Solving",
      seniorityLens:
        seniority.tier === "mid"
          ? "Tailored for Mid-Level Delivery"
          : "Tailored for High-Potential Graduating / Associate Engineer",
      question: `Tell me about a real project or module you built end-to-end using ${topSkillSummary} and the measurable problem it solved.`,
      starBreakdown: {
        situation: primaryProjectOrExp
          ? `${contextClause} (${primaryProjectOrExp.slice(0, 110)}), manual workflows and fragmented data handling created bottlenecks and avoidable errors.`
          : `${contextClause}, tracking multi-step workflows manually caused delayed turnaround and inconsistent data quality.`,
        task: "Design and ship a clean, production-style solution with strict validation, modular APIs/services, and responsive UX.",
        action: `Modeled normalized schemas, implemented core business logic and automated validation using ${topSkillSummary}, and verified edge cases with automated tests.`,
        result:
          "Cut manual processing effort by ~55%, enforced 100% input validation integrity, and delivered real-time visibility for users.",
      },
      keyTalkingPoints: [
        "Focus on 'I designed / I implemented' rather than vague 'we' statements.",
        "Explain why you chose specific tools/patterns and one edge case you solved.",
        "End with concrete numbers (latency, time saved, accuracy, records handled).",
      ],
      modelAnswer: `${contextClause}, I took end-to-end ownership of building a scalable solution using ${topSkillSummary}${
        primaryProjectOrExp ? `—specifically ${primaryProjectOrExp.slice(0, 100)}` : ""
      }. I designed clean data models, implemented strict validation and modular APIs, and added responsive status views. That reduced manual effort by over 50% while keeping reliability rock-solid, which is the exact builder mindset I want to bring to ${roleTitle} at ${company}.`,
    },
    {
      id: "star-2",
      competency: "Fast Learning & Debugging Under Pressure",
      seniorityLens: "Agility & Analytical Debugging",
      question:
        "Describe a time you hit an unfamiliar technical blocker or failing integration on a deadline—how did you unblock yourself?",
      starBreakdown: {
        situation:
          "While integrating a core workflow ahead of a milestone review, edge-case payloads triggered unexpected failures.",
        task: "Isolate the root cause rapidly and ship a clean, regression-tested fix on schedule.",
        action: `Created a minimal reproducible test case, traced execution logs against official ${
          effectiveSkills[0] || "platform"
        } documentation, fixed null/boundary handling, and added unit assertions.`,
        result:
          "Resolved the issue ahead of deadline, raised test coverage above 85% on the module, and documented the fix for teammates.",
      },
      keyTalkingPoints: [
        "Show structured debugging (logs, minimal reproduction, official docs) instead of guesswork.",
        "Highlight writing a regression test so the same class of bug never recurs.",
      ],
      modelAnswer:
        "When an integration started failing on edge-case inputs before a milestone demo, I isolated a minimal reproducible payload in a test harness rather than guessing. Tracing the logs pinpointed a boundary and async state mismatch. I refactored the handler, wrote positive and negative unit tests, and shared a concise debugging note with my team.",
    },
    {
      id: "star-3",
      competency: "Collaboration & Engineering Rigor",
      seniorityLens: "Team Impact & Ownership",
      question: `Why ${company}, and how do you ensure your code integrates cleanly with product, QA, and senior engineers?`,
      starBreakdown: {
        situation:
          "Collaborating across multi-module sprints where frontend, backend APIs, and data schemas evolved together.",
        task: "Keep interfaces aligned so handoffs never blocked teammates.",
        action:
          "Agreed on typed API/schema contracts upfront, kept pull requests small and self-documenting, and clarified edge cases early.",
        result:
          "Zero blocked sprint handoffs and smooth first-pass code review & QA sign-offs.",
      },
      keyTalkingPoints: [
        "Connect your real projects, skills, and verified credentials directly to the company's roadmap.",
        "Emphasize clear written communication, clean PRs, and coachability.",
      ],
      modelAnswer: `I'm excited about ${company} because of the engineering bar around ${roleTitle}. In team sprints, I make collaboration seamless by aligning on API and data contracts on Day 1, writing clean modular code in ${topSkillSummary}, and attaching clear verification steps to every pull request so reviewers and QA can validate changes in minutes.`,
    },
  ];
}

function buildSalaryIntelligence(
  domain: CareerCopilotKit["domainCluster"],
  seniority: { tier: "entry" | "mid" | "senior"; label: string; yearsEstimate: number },
  roleTitle: string,
  company: string,
  matchedSkills: string[],
  profile: StudentProfileData
): SalaryIntelligence {
  const certs = (profile.linkedin_profile?.certifications || []).filter(
    (c) =>
      !/Verified Skill Credential|Placement Readiness Certification|Salesforce Administrator & Developer Track/i.test(
        `${c.name} ${c.issuer || ""}`
      )
  );
  const hasFsl =
    matchedSkills.some((s) => s.toLowerCase().includes("fsl") || s.toLowerCase().includes("field service")) ||
    roleTitle.toLowerCase().includes("fsl") ||
    roleTitle.toLowerCase().includes("field service");

  const baseBands: Record<
    CareerCopilotKit["domainCluster"],
    {
      domainLabel: string;
      entry: [number, number, number, number, number];
      mid: [number, number, number, number, number];
      senior: [number, number, number, number, number];
    }
  > = {
    salesforce: {
      domainLabel: hasFsl
        ? "Salesforce CRM & Field Service Lightning (FSL) Cloud"
        : "Salesforce Ecosystem (Apex, LWC & Enterprise CRM)",
      entry: [4.5, 6.5, 9.0, 28, 45],
      mid: [11.0, 15.5, 21.0, 55, 85],
      senior: hasFsl ? [24.0, 31.0, 42.0, 95, 148] : [22.0, 28.5, 38.0, 90, 138],
    },
    fullstack: {
      domainLabel: "Full-Stack Product Engineering (React / Next.js / TypeScript)",
      entry: [5.0, 7.5, 11.0, 32, 52],
      mid: [12.0, 17.5, 24.0, 60, 95],
      senior: [25.0, 33.0, 46.0, 100, 155],
    },
    data_python: {
      domainLabel: "Data Engineering, Python & Applied AI Analytics",
      entry: [5.0, 7.2, 10.5, 30, 50],
      mid: [12.0, 16.8, 23.0, 58, 92],
      senior: [24.0, 32.0, 45.0, 98, 150],
    },
    java_cloud: {
      domainLabel: "Enterprise Java, Microservices & Cloud Infrastructure",
      entry: [4.8, 7.0, 10.0, 30, 48],
      mid: [11.5, 16.5, 22.5, 58, 90],
      senior: [24.0, 31.5, 44.0, 96, 145],
    },
    software: {
      domainLabel: "Software & Cloud Application Engineering",
      entry: [4.5, 6.5, 9.5, 28, 46],
      mid: [10.5, 15.0, 20.5, 52, 84],
      senior: [22.0, 29.0, 40.0, 90, 140],
    },
  };

  const cfg = baseBands[domain];
  const bands: SalaryBandTier[] = [
    {
      tierKey: "entry",
      label: "Entry / Associate (0–2 Yrs)",
      yearsRange: "0 – 2 Yrs",
      indiaLpaMin: cfg.entry[0],
      indiaLpaMedian: cfg.entry[1],
      indiaLpaMax: cfg.entry[2],
      globalUsdMin: cfg.entry[3],
      globalUsdMax: cfg.entry[4],
      highlightForCandidate: seniority.tier === "entry",
      marketDemand: "High campus & junior specialist intake",
    },
    {
      tierKey: "mid",
      label: "Mid-Level Specialist (3–6 Yrs)",
      yearsRange: "3 – 6 Yrs",
      indiaLpaMin: cfg.mid[0],
      indiaLpaMedian: cfg.mid[1],
      indiaLpaMax: cfg.mid[2],
      globalUsdMin: cfg.mid[3],
      globalUsdMax: cfg.mid[4],
      highlightForCandidate: seniority.tier === "mid",
      marketDemand: "Strong lateral product & GCC hiring",
    },
    {
      tierKey: "senior",
      label: "Senior / Lead Architect (7+ Yrs)",
      yearsRange: "7+ Yrs",
      indiaLpaMin: cfg.senior[0],
      indiaLpaMedian: cfg.senior[1],
      indiaLpaMax: cfg.senior[2],
      globalUsdMin: cfg.senior[3],
      globalUsdMax: cfg.senior[4],
      highlightForCandidate: seniority.tier === "senior",
      marketDemand: "Scarce talent pool · Top-quartile leverage",
    },
  ];

  const activeBand = bands.find((b) => b.tierKey === seniority.tier) || bands[0];
  const recommendedTargetCtcIndia = `${activeBand.indiaLpaMedian.toFixed(1)} – ${activeBand.indiaLpaMax.toFixed(0)} LPA`;
  const recommendedTargetUsdRemote = `$${activeBand.globalUsdMin}k – $${activeBand.globalUsdMax}k / yr`;

  const leveragePoints: SalaryIntelligence["leveragePoints"] = [];

  if (seniority.tier === "senior") {
    leveragePoints.push({
      title: `${seniority.yearsEstimate}+ Years Production Architecture Track Record`,
      impactBadge: "+18% to +25% Band Premium",
      detail:
        "Candidates who can independently own architecture, code reviews, and client stakeholder delivery save hiring managers 4–6 months of ramp-up cost.",
    });
  } else {
    leveragePoints.push({
      title: "Deployment-Ready Portfolio & Live Automation Proof",
      impactBadge: "+10% to +15% Band Upper-Half",
      detail:
        "Demonstrating end-to-end production apps, clean Git history, and quantified workflow metrics separates you from theoretical applicants.",
    });
  }

  if (hasFsl) {
    leveragePoints.push({
      title: "Scarce Field Service Lightning (FSL) + Apex/LWC Combination",
      impactBadge: "Top 10% Niche Scarcity",
      detail:
        "Enterprise FSL + LWC + REST integration specialists command a significant premium across global system integrators and GCCs.",
    });
  } else if (matchedSkills.length >= 4) {
    leveragePoints.push({
      title: `High JD Skill Overlap (${matchedSkills.slice(0, 5).join(", ")})`,
      impactBadge: "Direct Stack Match",
      detail:
        "Matching both core implementation and integration/automation tooling lets you anchor confidently above the band midpoint.",
    });
  }

  if (certs.length > 0) {
    leveragePoints.push({
      title: `${certs.length} Verified Credential${certs.length > 1 ? "s" : ""} (${certs
        .slice(0, 2)
        .map((c) => c.name)
        .join(" · ")})`,
      impactBadge: "Partner Tier Value",
      detail:
        "Consulting partners and enterprise cloud practices directly monetize certified headcount for partner tiering and client RFPs.",
    });
  } else {
    leveragePoints.push({
      title: "Multi-Skill Versatility Across Backend, UI & Data",
      impactBadge: "Cross-Pod Flexibility",
      detail:
        "Engineers who handle schema design, business automation, and UI polish reduce cross-team handoff overhead.",
    });
  }

  leveragePoints.push({
    title: "Total Compensation Structuring (Fixed + Variable + Joining Bonus)",
    impactBadge: "Smart CTC Lever",
    detail:
      "When fixed base hits an HR band cap, negotiate a 1-time sign-on/joining bonus (₹1L–₹3L), certification reimbursement, or an accelerated 6-month review.",
  });

  return {
    roleTitle,
    company,
    domainLabel: cfg.domainLabel,
    candidateTier: seniority.tier,
    candidateExperienceSummary: seniority.label,
    recommendedTargetCtcIndia,
    recommendedTargetUsdRemote,
    bands,
    leveragePoints,
    marketNote:
      "2026 India GCC, Tier-1 Consulting & Global Remote compensation benchmarks calibrated to verified skill scarcity and seniority.",
  };
}

function escapeSkillRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function wordBoundaryHasTech(corpus: string, token: string): boolean {
  const clean = token.trim();
  if (!clean) return false;
  const re = new RegExp(`(?:^|[^A-Za-z0-9+#.])${escapeSkillRegex(clean)}(?:$|[^A-Za-z0-9+#.])`, "i");
  return re.test(` ${corpus} `);
}

function getVerifiedResumeImpactForStudent(
  studentId: number,
  studentName: string,
  studentEmail: string,
  linkedinHandle = ""
): string[] {
  try {
    const db = getDb();
    const row = db
      .prepare("SELECT resume_text FROM student_profiles WHERE user_id = ?")
      .get(studentId) as { resume_text?: string } | undefined;
    const resumeText = String(row?.resume_text || "").trim();
    if (
      resumeText.length < 40 ||
      !doesResumeMatchStudentIdentity(resumeText, studentName, studentEmail, linkedinHandle)
    ) {
      return [];
    }

    const lines = resumeText
      .split(/\r?\n/)
      .map((l) => l.replace(/^[•▪\-*]\s*/, "").trim())
      .filter((l) => l.length >= 45 && l.length <= 185);

    const actionRe =
      /\b(architected|engineered|built|developed|implemented|automated|integrated|designed|led|optimized|reduced|improved|delivered|configured|migrated)\b/i;
    const metricRe = /\b(\d+%|\d+\+|\d+x|apis?|lwc|apex|flows?|fsl|cloud|react|sql)\b/i;

    const strong = lines.filter((ln) => actionRe.test(ln) && metricRe.test(ln));
    const secondary = lines.filter((ln) => actionRe.test(ln));
    return Array.from(new Set([...strong, ...secondary])).slice(0, 3);
  } catch {
    return [];
  }
}

function extractAlignedCopilotTech(
  profile: StudentProfileData,
  jobCtx: ResolvedJobContext
): { relevantTech: string[]; jdMatchedTech: string[] } {
  const engineExtracted = extractRelevantTechForTarget(profile, {
    company: jobCtx.company,
    roleTitle: jobCtx.title,
    jobDescription: jobCtx.description,
    jobTags: jobCtx.tags,
    location: jobCtx.location,
  });

  if (engineExtracted.relevantTech.length > 0) {
    return {
      relevantTech: engineExtracted.relevantTech,
      jdMatchedTech: engineExtracted.jdMatchedTech,
    };
  }

  const expCorpus = (profile.linkedin_profile?.experience || [])
    .flatMap((e) => [e.title, ...(e.highlights || [])])
    .join(" ");
  const candidatePool = Array.from(
    new Set(
      [
        ...(profile.skills || []),
        ...(profile.linkedin_profile?.topSkills || []),
      ]
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );

  // Enrich with canonical technologies verified in LinkedIn headline/about/experience
  const canonicalProbes = [
    "Salesforce",
    "Field Service Lightning (FSL)",
    "Apex",
    "LWC",
    "Salesforce Flows",
    "SOQL",
    "REST API",
    "Sales Cloud",
    "Service Cloud",
    "React.js",
    "Next.js",
    "TypeScript",
    "Node.js",
    "Python",
    "Java",
    "Spring Boot",
    "SQL",
    "PostgreSQL",
    "AWS",
    "Docker",
    "CI/CD",
  ];
  const profileEvidence = `${profile.headline} ${profile.linkedin_profile?.headline || ""} ${
    profile.linkedin_profile?.about || ""
  } ${expCorpus}`;
  for (const tech of canonicalProbes) {
    if (
      wordBoundaryHasTech(profileEvidence, tech) &&
      !candidatePool.some((c) => c.toLowerCase() === tech.toLowerCase())
    ) {
      candidatePool.push(tech);
    }
  }

  const targetCorpus = `${jobCtx.title} ${jobCtx.description} ${jobCtx.tags.join(" ")}`;
  const jdMatchedTech = candidatePool.filter((sk) => wordBoundaryHasTech(targetCorpus, sk));

  const targetDomain = detectDomainCluster(jobCtx.title, jobCtx.description, candidatePool);
  const domainAffinities: Record<CareerCopilotKit["domainCluster"], RegExp> = {
    salesforce: /salesforce|fsl|field service|apex|lwc|aura|soql|sosl|flow|crm|trigger|copado|rest|soap|javascript|sql|git|agile/i,
    fullstack: /react|next|typescript|javascript|node|express|html|css|tailwind|graphql|rest|sql|postgres|mongo|docker|git/i,
    data_python: /python|sql|postgres|mysql|pandas|power bi|tableau|data|machine learning|analytics|fastapi|aws|git/i,
    java_cloud: /java|spring|aws|azure|docker|kubernetes|microservices|ci\/cd|sql|rest|kafka|linux|git/i,
    software: /python|java|javascript|typescript|react|node|sql|rest|aws|cloud|git|agile|salesforce/i,
  };

  const domainRelevant = candidatePool.filter((sk) => domainAffinities[targetDomain].test(sk));
  const merged = Array.from(new Set([...jdMatchedTech, ...domainRelevant, ...candidatePool])).slice(
    0,
    8
  );

  return {
    relevantTech: merged,
    jdMatchedTech,
  };
}

function buildOutreachTemplates(
  profile: StudentProfileData,
  seniority: { tier: "entry" | "mid" | "senior"; label: string; yearsEstimate: number },
  roleTitle: string,
  company: string,
  relevantTech: string[],
  resumeHighlights: string[],
  salaryIntel: SalaryIntelligence
): OutreachTemplateItem[] {
  const fullName = profile.linkedin_profile?.fullName || profile.full_name || "Candidate";
  const firstName = fullName.split(" ")[0] || fullName;

  const liExp = (profile.linkedin_profile?.experience || []).filter(
    (e) => !/RN Placement & Technical Cohort/i.test(e.company)
  );
  const linkedinCompanies = Array.from(
    new Set(
      [
        profile.current_company ? profile.current_company.split("/")[0].trim() : "",
        ...liExp.map((e) => (e.company || "").split("/")[0].trim()),
      ].filter((c) => c.length >= 2)
    )
  );
  const primaryCompany = linkedinCompanies[0] || "";
  const primaryRole = profile.current_designation?.trim() || liExp[0]?.title || "";
  const companyPedigree =
    linkedinCompanies.length >= 2
      ? `${linkedinCompanies[0]} & ${linkedinCompanies[1]}`
      : primaryCompany;

  const projectAndInternHighlights = [
    profile.internship_summary?.trim() || "",
    ...(profile.academic_projects || []),
  ].filter((s) => s.length >= 20);

  const expHighlights = Array.from(
    new Set([
      ...(liExp.flatMap((e) => e.highlights || [])),
      ...resumeHighlights,
      ...projectAndInternHighlights,
    ])
  ).filter(Boolean);
  const topImpactBullet =
    expHighlights[0] ||
    `Delivered clean, production-ready modules and automated workflows across ${
      relevantTech.slice(0, 4).join(", ") || roleTitle
    }.`;

  const expShort =
    seniority.tier === "senior"
      ? `${seniority.yearsEstimate}+ yrs exp`
      : seniority.tier === "mid"
      ? `${seniority.yearsEstimate}+ yrs exp`
      : `Class of ${(profile.graduation_year || "2026").slice(0, 4)}`;

  const stackTop3 =
    relevantTech.slice(0, 3).join(", ") ||
    profile.skills.slice(0, 3).join(", ") ||
    `${roleTitle} & APIs`;
  const stackTop5 = relevantTech.slice(0, 5).join(", ") || stackTop3;

  // Strictly guarantee < 300 characters for LinkedIn connection note while weaving real LinkedIn company + JD stack
  const cleanRole = roleTitle.length > 34 ? `${roleTitle.slice(0, 31).trim()}...` : roleTitle;
  const cleanCompany = company.length > 22 ? `${company.slice(0, 19).trim()}...` : company;
  const cleanStack = stackTop3.length > 44 ? `${stackTop3.slice(0, 41).trim()}...` : stackTop3;
  const pedigreeNote =
    primaryCompany && primaryCompany.length <= 22 ? ` (${expShort}, ${primaryCompany})` : ` (${expShort})`;

  let linkedinBody = `Hi {{RecruiterFirstName}}, saw ${cleanCompany}'s ${cleanRole} role. I bring${pedigreeNote} hands-on ${cleanStack} delivery & tailored my resume to your JD. Would love to connect! — ${firstName}`;
  if (linkedinBody.length > 290) {
    linkedinBody = linkedinBody.slice(0, 286).trim() + "...";
  }

  const certs = (profile.linkedin_profile?.certifications || []).filter(
    (c) =>
      !/Verified Skill Credential|Placement Readiness Certification|Salesforce Administrator & Developer Track/i.test(
        `${c.name} ${c.issuer || ""}`
      )
  );
  const certsSummary = certs
    .slice(0, 3)
    .map((c) => c.name)
    .join(", ");
  const certsClause = certsSummary ? ` backed by verified credentials (${certsSummary})` : "";

  const resolvedLinkedInUrl =
    profile.linkedin_profile?.publicUrl || profile.linkedin_url || "";
  const portfolioUrl = profile.linkedin_profile?.trailheadOrPortfolioUrl || "";
  const linkedInUrlLine = resolvedLinkedInUrl ? `\nLinkedIn: ${resolvedLinkedInUrl}` : "";
  const portfolioLine = portfolioUrl ? `\nPortfolio / Trailhead: ${portfolioUrl}` : "";
  const phoneLine = profile.phone ? `\nPhone: ${profile.phone}` : "";

  const pedigreeSentence = companyPedigree
    ? `Across my tenure at ${companyPedigree}${primaryRole ? ` (${primaryRole})` : ""}`
    : seniority.tier === "senior"
    ? `Over ${seniority.yearsEstimate}+ years of enterprise delivery`
    : "Across my hands-on engineering projects";

  return [
    {
      id: "linkedin_note",
      label: "Cold Recruiter LinkedIn Note",
      badge: `${linkedinBody.length}/300 chars`,
      whenToUse:
        "Send immediately after applying when connecting with the Talent Acquisition Partner or Hiring Manager.",
      charLimit: 300,
      body: linkedinBody,
      proTip:
        "LinkedIn caps personalized connection notes at 300 characters—this note weaves your real LinkedIn company, years of experience & JD-matched stack under 290 chars.",
    },
    {
      id: "followup_email",
      label: "4-Day Polite HR Follow-Up Email",
      badge: "Resume + LinkedIn",
      whenToUse:
        "Send 4 business days after applying or outreach if you haven't received a screening update yet.",
      subject: `Following up: ${roleTitle} at ${company} — ${fullName} (${
        seniority.tier === "senior"
          ? `${seniority.yearsEstimate}+ Yrs Exp`
          : primaryCompany || "Verified Fit"
      } | ${relevantTech.slice(0, 2).join(", ") || "Cloud"})`,
      body: `Hi Hiring Team at ${company},

Hope your week is going well. I am following up briefly on my application for the ${roleTitle} position at ${company}.

${pedigreeSentence}, I have built and scaled production systems directly aligned with your stack (${stackTop5})${certsClause}:
• ${topImpactBullet}

I have attached my updated ATS resume for quick review. Would you have 10–15 minutes this week for an introductory screening call?

Warm regards,
${fullName}${phoneLine}${linkedInUrlLine}${portfolioLine}`,
      proTip:
        "Referencing your real LinkedIn employer, a concrete resume impact bullet, and exact JD-aligned technologies doubles Day-4 recruiter reply rates.",
    },
    {
      id: "thank_you_note",
      label: "Post-Interview Thank You Note",
      badge: "Send Within 3 Hrs",
      whenToUse: "Send within 2–4 hours of completing a Technical or Hiring Manager round.",
      subject: `Thank you — ${roleTitle} conversation today | ${fullName}`,
      body: `Hi {{InterviewerName}},

Thank you for speaking with me today about the ${roleTitle} role at ${company}. I genuinely enjoyed learning about your engineering roadmap and upcoming priorities.

Our conversation around ${stackTop3} reinforced how closely my production experience${
        companyPedigree ? ` at ${companyPedigree}` : ""
      }${
        seniority.tier === "senior" ? ` over the past ${seniority.yearsEstimate}+ years` : ""
      } aligns with the architectural challenges your team is solving next quarter.

Please let me know if I can share any additional architecture notes, code samples, or references. Looking forward to the next steps!

Best regards,
${fullName}${linkedInUrlLine}${portfolioLine}`,
      proTip:
        "Connecting one specific technical topic from the interview directly to your real work history boosts offer conversion by ~22%.",
    },
    {
      id: "negotiation_script",
      label: "Offer CTC Negotiation Script",
      badge: `Target ${salaryIntel.recommendedTargetCtcIndia}`,
      whenToUse:
        "Use after receiving a verbal/written offer when aligning Fixed CTC + Joining Bonus to market benchmarks.",
      subject: `Re: Offer for ${roleTitle} at ${company} — ${fullName}`,
      body: `Hi {{RecruiterName}},

Thank you for extending the offer for the ${roleTitle} position! I am genuinely excited about joining ${company} and contributing from Day 1.

Looking at the total compensation breakdown alongside 2026 market benchmarks for ${
        seniority.tier === "senior"
          ? `Senior (${seniority.yearsEstimate}+ years) specialists`
          : "verified specialists"
      }${
        companyPedigree ? ` with production delivery at ${companyPedigree}` : ""
      } across ${stackTop5}${certsClause}, I was hoping we could explore aligning the fixed base closer to ${
        salaryIntel.recommendedTargetCtcIndia
      }.

If the fixed band for this grade has a cap, I am very open to bridging the difference via a one-time joining bonus or an accelerated 6-month performance review. Once we align there, I am ready to sign and confirm my start date immediately!

Warm regards,
${fullName}${phoneLine}${linkedInUrlLine}`,
      proTip:
        "Anchor with your verified LinkedIn career pedigree, JD-aligned stack scarcity, and certifications—and give HR an easy 'yes' path via a joining bonus.",
    },
  ];
}

export function generateCareerCopilotKit(
  studentId: number,
  options?: CareerCopilotOptions
): CareerCopilotKit | null {
  const profile = getStudentProfileById(studentId);
  if (!profile) return null;

  const jobCtx = resolveJobContext(profile, options);
  const seniority = detectSeniority(profile);
  const alignedTech = extractAlignedCopilotTech(profile, jobCtx);
  const effectiveSkills =
    alignedTech.relevantTech.length > 0
      ? alignedTech.relevantTech
      : (profile.skills || []).slice(0, 6);

  const resumeHighlights = getVerifiedResumeImpactForStudent(
    studentId,
    profile.linkedin_profile?.fullName || profile.full_name,
    profile.email,
    profile.linkedin_profile?.handle || ""
  );

  const allCandidateSkills = Array.from(
    new Set([...effectiveSkills, ...(profile.skills || [])])
  );
  const domainCluster = detectDomainCluster(jobCtx.title, jobCtx.description, allCandidateSkills);

  const technicalQuestions = buildTechnicalQuestions(
    domainCluster,
    seniority.tier,
    jobCtx.title,
    jobCtx.company,
    effectiveSkills,
    jobCtx.description
  );

  const behavioralQuestions = buildBehavioralQuestions(
    profile,
    seniority,
    domainCluster,
    jobCtx.title,
    jobCtx.company,
    effectiveSkills
  );

  const questionsToAsk: ReverseInterviewQuestion[] = [
    {
      id: "ask-1",
      theme: "90-Day Impact",
      question: `What distinguishes someone who is merely 'good' from someone who is truly exceptional in their first 90 days as ${jobCtx.title} at ${jobCtx.company}?`,
      whyItWorks:
        "Makes the interviewer visualize you succeeding on their team and reveals their unspoken top KPIs.",
    },
    {
      id: "ask-2",
      theme: "Technical Roadmap",
      question:
        domainCluster === "salesforce"
          ? "What is the biggest platform architecture priority over the next two quarters—reducing technical debt, scaling integrations, or rolling out new LWC / AI Copilot workflows?"
          : "What is the most exciting architectural bottleneck or product launch this engineering pod owns over the next two quarters?",
      whyItWorks:
        "Signals senior product-minded curiosity and lets you connect one final relevant story before wrap-up.",
    },
    {
      id: "ask-3",
      theme: "Engineering Culture",
      question:
        "How does your team balance rapid feature delivery for business stakeholders with automated testing, CI/CD hygiene, and architectural stability?",
      whyItWorks: "Shows you care deeply about maintainable production quality, not throwaway code.",
    },
    {
      id: "ask-4",
      theme: "Decision Close",
      question:
        "Based on our conversation today, is there any area of my background or technical experience I can clarify further before the next round?",
      whyItWorks:
        "Surfaces hidden objections on the spot while you still have 3 minutes to address them confidently.",
    },
  ];

  const prepChecklist = [
    `Review all 6 ${
      domainCluster === "salesforce" ? "Salesforce / Architecture" : "Role-Specific Technical"
    } flashcards aloud (aim for 90–120 second crisp answers).`,
    `Memorize 2 quantified numbers from your ${
      seniority.tier === "senior" ? `${seniority.yearsEstimate}+ years career` : "core projects"
    } to anchor every STAR behavioral answer.`,
    `Export your single-column Clean ATS Resume PDF & Resume+LinkedIn Cover Letter tailored to ${jobCtx.title} at ${jobCtx.company}.`,
    `Send the <300-char LinkedIn recruiter note within 15 minutes of submitting your application.`,
  ];

  const salaryIntel = buildSalaryIntelligence(
    domainCluster,
    seniority,
    jobCtx.title,
    jobCtx.company,
    effectiveSkills,
    profile
  );

  const outreachTemplates = buildOutreachTemplates(
    profile,
    seniority,
    jobCtx.title,
    jobCtx.company,
    effectiveSkills,
    resumeHighlights,
    salaryIntel
  );

  return {
    targetRole: jobCtx.title,
    targetCompany: jobCtx.company,
    targetLocation: jobCtx.location,
    domainCluster,
    seniorityTier: seniority.tier,
    seniorityLabel: seniority.label,
    matchedSkills: effectiveSkills,
    interviewKit: {
      technicalQuestions,
      behavioralQuestions,
      questionsToAsk,
      prepChecklist,
    },
    salaryIntel,
    outreachTemplates,
  };
}
