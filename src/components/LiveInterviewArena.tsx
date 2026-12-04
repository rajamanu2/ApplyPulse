"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Camera,
  CameraOff,
  Sparkles,
  Lock,
  Unlock,
  CheckCircle2,
  Award,
  Trophy,
  Play,
  ArrowRight,
  RotateCcw,
  Printer,
  ChevronDown,
  ChevronUp,
  Clock,
  Zap,
  ShieldCheck,
  Target,
  AlertCircle,
  BookOpen,
  Lightbulb,
  X,
  SkipForward,
  GraduationCap,
  Briefcase,
} from "lucide-react";
import { MatchRing } from "./MatchRing";

export interface LiveInterviewArenaProps {
  profile: {
    full_name: string;
    headline?: string;
    experience_level?: string;
    candidate_track?: "student_passout" | "working_professional" | string;
    skills: string[];
    target_roles: string[];
    college_branch?: string;
    graduation_year?: string;
    current_company?: string;
    current_designation?: string;
    years_of_experience?: string;
  };
  jobs?: Array<{ id: number; title: string; company: string; location?: string }>;
  onStageUnlocked?: () => void;
}

/* -------------------------------------------------------------------------- */
/* Browser Web Speech API Minimal Type Declarations (Zero External Packages)  */
/* -------------------------------------------------------------------------- */
interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

interface BrowserSpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionResultList {
  readonly length: number;
  [index: number]: BrowserSpeechRecognitionResult;
}

interface BrowserSpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: BrowserSpeechRecognitionResultList;
}

interface BrowserSpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message?: string;
}

interface BrowserSpeechRecognitionInstance extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognitionInstance;

function getSpeechRecognitionCtor(): BrowserSpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: BrowserSpeechRecognitionConstructor;
    webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

/* -------------------------------------------------------------------------- */
/* Normalized Data Contracts                                                  */
/* -------------------------------------------------------------------------- */
interface StageSummaryItem {
  level: number;
  title: string;
  shortTitle: string;
  description: string;
  questionCount: number;
  timerSec: number;
  passThreshold: number;
  isProLevel: boolean;
  unlocked: boolean;
  completed: boolean;
  bestScore: number;
  attempts: number;
  badgeEarned: string;
}

interface NormalizedQuestion {
  id: string;
  questionNumber: number;
  prompt: string;
  category: string;
  focusHints: string[];
  expectedConcepts: string[];
  timerSec: number;
  isFollowUp: boolean;
  starterOutline: string;
}

interface RubricPillars {
  technicalDepth: number; // /30
  starStructure: number; // /20
  resumeGrounding: number; // /20
  communicationClarity: number; // /15
  productionReadiness: number; // /15
}

interface NormalizedEvaluation {
  totalScore: number; // /100
  pillars: RubricPillars;
  spokenFeedback: string;
  matchedConcepts: string[];
  improvementTips: string[];
  modelAnswer: string;
  followUpBonus: number;
}

interface QuestionTurnReview {
  questionNumber: number;
  prompt: string;
  category: string;
  isFollowUp: boolean;
  answerText: string;
  evaluation: NormalizedEvaluation;
}

interface ActiveSessionState {
  sessionId: number;
  sessionToken?: string;
  level: number;
  stageTitle: string;
  targetRole: string;
  targetCompany: string;
  totalQuestions: number;
  passThreshold: number;
  timerSec: number;
  interviewerGreeting: string;
}

interface NormalizedStageResult {
  level: number;
  stageTitle: string;
  targetRole: string;
  targetCompany: string;
  overallScore: number;
  passThreshold: number;
  passed: boolean;
  unlockedNextLevel: number | null;
  badgeEarned: string;
  pillars: RubricPillars;
  turns: QuestionTurnReview[];
  completedAt: string;
}

interface RecentSessionItem {
  id: number;
  level: number;
  stageTitle: string;
  targetRole: string;
  targetCompany: string;
  status: string;
  overallScore: number;
  passed: boolean;
  startedAt: string;
  completedAt: string;
}

type PendingAdvanceState =
  | {
      kind: "next_question";
      nextQuestion: NormalizedQuestion;
      followUpTriggered: boolean;
    }
  | {
      kind: "complete_stage";
      stageResult: NormalizedStageResult;
    };

const DEFAULT_STAGE_CATALOG: StageSummaryItem[] = [
  {
    level: 1,
    title: "Stage 1: Elevator Pitch, Resume & Core Foundations",
    shortTitle: "Elevator Pitch & Foundations",
    description:
      "Persona-tailored self-introduction, real resume/project deep-dive, and core technical stack fundamentals.",
    questionCount: 4,
    timerSec: 90,
    passThreshold: 62,
    isProLevel: false,
    unlocked: true,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
  {
    level: 2,
    title: "Stage 2: Technical Stack Deep-Dive",
    shortTitle: "Technical Stack Deep-Dive",
    description:
      "Domain-specific engineering internals, framework execution lifecycle, security, and query optimization.",
    questionCount: 4,
    timerSec: 120,
    passThreshold: 65,
    isProLevel: false,
    unlocked: false,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
  {
    level: 3,
    title: "Stage 3: Live Debugging, Optimization & Logic",
    shortTitle: "Live Debugging & Logic",
    description:
      "Root-cause debugging scenarios, bottleneck elimination, governor/rate limits, and algorithmic walkthroughs.",
    questionCount: 4,
    timerSec: 150,
    passThreshold: 68,
    isProLevel: false,
    unlocked: false,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
  {
    level: 4,
    title: "Stage 4: System Design, Architecture & Integrations",
    shortTitle: "System Design & Architecture",
    description:
      "End-to-end scalable system architecture, API contracts, fault-tolerant webhooks/queues, caching, and RBAC.",
    questionCount: 4,
    timerSec: 150,
    passThreshold: 70,
    isProLevel: false,
    unlocked: false,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
  {
    level: 5,
    title: "Stage 5: Behavioral STAR, Leadership & Offer/CTC Strategy",
    shortTitle: "Behavioral STAR & Offer Strategy",
    description:
      "Structured STAR leadership scenarios, stakeholder conflict resolution, and strategic readiness/CTC positioning.",
    questionCount: 4,
    timerSec: 120,
    passThreshold: 70,
    isProLevel: false,
    unlocked: false,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
  {
    level: 6,
    title: "Stage 6 PRO: Live Bar-Raiser Gauntlet (Pro Certification)",
    shortTitle: "PRO Bar-Raiser Gauntlet",
    description:
      "Executive war-room incident triage, resume stress-test cross-examination, scale trade-offs & top-1% closing pitch.",
    questionCount: 5,
    timerSec: 120,
    passThreshold: 75,
    isProLevel: true,
    unlocked: false,
    completed: false,
    bestScore: 0,
    attempts: 0,
    badgeEarned: "",
  },
];

/* -------------------------------------------------------------------------- */
/* Helper Normalizers & Formatters                                            */
/* -------------------------------------------------------------------------- */
function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === "string" ? item.trim() : String(item ?? "").trim()))
      .filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    return val
      .split(/[,;|•]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function clampOptionLabel(label: string, maxChars = 72): string {
  const clean = label.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, maxChars - 1).trimEnd()}…`;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function normalizeStages(rawList: unknown): StageSummaryItem[] {
  const arr = Array.isArray(rawList) ? rawList.map(asRecord) : [];
  return DEFAULT_STAGE_CATALOG.map((def) => {
    const found = arr.find((item) => Number(item.level) === def.level);
    if (!found) return { ...def };
    const completed = Boolean(
      found.completed ?? found.passed ?? found.cleared ?? false
    );
    const unlocked =
      def.level === 1
        ? true
        : Boolean(found.unlocked ?? completed ?? false);
    const bestScore = Math.max(
      0,
      Math.min(100, Math.round(Number(found.bestScore ?? found.best_score ?? 0)))
    );
    const attempts = Math.max(0, Math.round(Number(found.attempts ?? 0)));
    const badgeEarned = String(
      found.badgeEarned ??
        found.badge_earned ??
        found.badge ??
        (def.level === 6 && completed ? "🏆 Level 6 PRO Interview Certified" : "")
    );
    return {
      level: def.level,
      title: String(found.title ?? found.stageTitle ?? found.stage_title ?? def.title),
      shortTitle: def.shortTitle,
      description: String(
        found.description ?? found.subtitle ?? found.focus ?? def.description
      ),
      questionCount: Math.max(
        1,
        Number(
          found.questionCount ??
            found.totalQuestions ??
            found.total_questions ??
            def.questionCount
        )
      ),
      timerSec: Math.max(
        30,
        Number(
          found.timerSec ??
            found.timePerQuestionSec ??
            found.timeLimitSec ??
            found.secondsPerQuestion ??
            def.timerSec
        )
      ),
      passThreshold: Math.max(
        50,
        Math.min(
          95,
          Number(
            found.passThreshold ??
              found.passMark ??
              found.pass_threshold ??
              def.passThreshold
          )
        )
      ),
      isProLevel: Boolean(found.isProLevel ?? found.is_pro_level ?? def.level === 6),
      unlocked,
      completed,
      bestScore,
      attempts,
      badgeEarned,
    };
  });
}

function normalizeQuestion(
  raw: unknown,
  fallbackNumber: number,
  fallbackTimerSec: number
): NormalizedQuestion {
  const obj = asRecord(raw);
  const rawNum =
    typeof obj.questionNumber === "number"
      ? obj.questionNumber
      : typeof obj.number === "number"
      ? obj.number
      : typeof obj.index === "number"
      ? obj.index + 1
      : typeof obj.questionIndex === "number"
      ? obj.questionIndex + 1
      : fallbackNumber;

  const focusHints = asStringArray(
    obj.focusHints ?? obj.expectedFocus ?? obj.hints ?? obj.focusAreas ?? obj.rubricFocus
  );
  const expectedConcepts = asStringArray(
    obj.expectedConcepts ?? obj.keywords ?? obj.concepts ?? obj.expectedKeywords
  );
  const mergedHints =
    focusHints.length > 0 ? focusHints : expectedConcepts.slice(0, 6);

  return {
    id: String(obj.id ?? obj.questionId ?? `q-${rawNum}`),
    questionNumber: Math.max(1, Math.round(rawNum)),
    prompt: String(
      obj.prompt ??
        obj.question ??
        obj.questionText ??
        obj.text ??
        "Walk me through a production technical challenge you solved and the measurable impact you delivered."
    ),
    category: String(
      obj.category ?? obj.topic ?? obj.pillar ?? obj.type ?? "Technical & Role Fit"
    ),
    focusHints: mergedHints,
    expectedConcepts:
      expectedConcepts.length > 0 ? expectedConcepts : mergedHints,
    timerSec: Math.max(
      30,
      Number(
        obj.timerSec ??
          obj.timeLimitSec ??
          obj.timePerQuestionSec ??
          obj.seconds ??
          fallbackTimerSec
      )
    ),
    isFollowUp: Boolean(
      obj.isFollowUp ?? obj.is_follow_up ?? obj.followUp ?? false
    ),
    starterOutline: String(obj.starterOutline ?? obj.starterHint ?? ""),
  };
}

function normalizeEvaluation(raw: unknown): NormalizedEvaluation {
  const obj = asRecord(raw);
  const rub = asRecord(obj.rubric ?? obj.pillars ?? obj.breakdown ?? obj.scores ?? obj);

  const technicalDepth = Math.max(
    0,
    Math.min(
      30,
      Math.round(
        Number(
          rub.technicalDepth ??
            rub.technical_depth ??
            rub.technical ??
            obj.technicalDepth ??
            0
        )
      )
    )
  );
  const starStructure = Math.max(
    0,
    Math.min(
      20,
      Math.round(
        Number(
          rub.starStructure ??
            rub.star_structure ??
            rub.star ??
            obj.starStructure ??
            0
        )
      )
    )
  );
  const resumeGrounding = Math.max(
    0,
    Math.min(
      20,
      Math.round(
        Number(
          rub.resumeGrounding ??
            rub.resume_grounding ??
            rub.grounding ??
            obj.resumeGrounding ??
            0
        )
      )
    )
  );
  const communicationClarity = Math.max(
    0,
    Math.min(
      15,
      Math.round(
        Number(
          rub.communicationClarity ??
            rub.communication_clarity ??
            rub.clarityAndPace ??
            rub.clarity ??
            obj.communicationClarity ??
            0
        )
      )
    )
  );
  const productionReadiness = Math.max(
    0,
    Math.min(
      15,
      Math.round(
        Number(
          rub.productionReadiness ??
            rub.production_readiness ??
            rub.edgeCasesAndProd ??
            rub.edgeCases ??
            obj.productionReadiness ??
            0
        )
      )
    )
  );

  const sumScore =
    technicalDepth +
    starStructure +
    resumeGrounding +
    communicationClarity +
    productionReadiness;

  const totalScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        Number(obj.totalScore ?? obj.score ?? obj.overallScore ?? sumScore)
      )
    )
  );

  return {
    totalScore,
    pillars: {
      technicalDepth,
      starStructure,
      resumeGrounding,
      communicationClarity,
      productionReadiness,
    },
    spokenFeedback: String(
      obj.spokenFeedback ??
        obj.interviewerFeedback ??
        obj.feedback ??
        obj.summary ??
        "Thank you for walking through your approach. Review the 5-pillar rubric breakdown and matched concepts below."
    ),
    matchedConcepts: asStringArray(
      obj.matchedConcepts ?? obj.matchedKeywords ?? obj.strengths
    ),
    improvementTips: asStringArray(
      obj.improvementTips ??
        obj.improvements ??
        obj.coachingTips ??
        obj.missedConcepts
    ),
    modelAnswer: String(
      obj.modelAnswer ??
        obj.referenceAnswer ??
        obj.idealAnswer ??
        obj.sampleAnswer ??
        ""
    ),
    followUpBonus: Math.max(
      0,
      Math.round(Number(obj.followUpBonus ?? obj.probeBoost ?? obj.bonusPoints ?? 0))
    ),
  };
}

function normalizeStageResult(
  raw: unknown,
  session: ActiveSessionState,
  localTurns: QuestionTurnReview[]
): NormalizedStageResult {
  const obj = asRecord(raw);

  // Parse backend turn list if present, otherwise use localTurns
  const rawTurns = Array.isArray(obj.questionReviews)
    ? obj.questionReviews
    : Array.isArray(obj.turns)
    ? obj.turns
    : Array.isArray(obj.answers)
    ? obj.answers
    : [];

  const turns: QuestionTurnReview[] =
    rawTurns.length > 0
      ? rawTurns.map((item, idx) => {
          const r = asRecord(item);
          const qObj = asRecord(r.question);
          const evalNorm = normalizeEvaluation(r.evaluation ?? r);
          return {
            questionNumber: Number(
              r.questionNumber ?? qObj.questionNumber ?? idx + 1
            ),
            prompt: String(
              r.prompt ??
                r.questionText ??
                (typeof r.question === "string" ? r.question : qObj.prompt ?? qObj.question) ??
                localTurns[idx]?.prompt ??
                `Question ${idx + 1}`
            ),
            category: String(
              r.category ?? qObj.category ?? localTurns[idx]?.category ?? "Interview Turn"
            ),
            isFollowUp: Boolean(
              r.isFollowUp ?? qObj.isFollowUp ?? localTurns[idx]?.isFollowUp ?? false
            ),
            answerText: String(
              r.answerText ?? r.answer ?? localTurns[idx]?.answerText ?? "(Skipped)"
            ),
            evaluation: evalNorm,
          };
        })
      : localTurns;

  const avgFromTurns =
    turns.length > 0
      ? Math.round(
          turns.reduce((acc, t) => acc + t.evaluation.totalScore, 0) / turns.length
        )
      : 0;

  const overallScore = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        Number(
          obj.overallScore ??
            obj.overall_score ??
            obj.averageScore ??
            obj.score ??
            avgFromTurns
        )
      )
    )
  );

  const passThreshold = Number(
    obj.passThreshold ?? obj.pass_threshold ?? session.passThreshold
  );
  const passed = Boolean(obj.passed ?? overallScore >= passThreshold);
  const level = Number(obj.level ?? session.level);

  const rawPillarAvg = asRecord(
    obj.pillarAverages ?? obj.rubricAverage ?? obj.pillars ?? obj.rubric
  );
  const hasRawPillars =
    rawPillarAvg.technicalDepth !== undefined ||
    rawPillarAvg.starStructure !== undefined;

  const pillars: RubricPillars = hasRawPillars
    ? {
        technicalDepth: Math.round(Number(rawPillarAvg.technicalDepth ?? 0)),
        starStructure: Math.round(Number(rawPillarAvg.starStructure ?? 0)),
        resumeGrounding: Math.round(Number(rawPillarAvg.resumeGrounding ?? 0)),
        communicationClarity: Math.round(
          Number(rawPillarAvg.communicationClarity ?? rawPillarAvg.clarityAndPace ?? 0)
        ),
        productionReadiness: Math.round(
          Number(rawPillarAvg.productionReadiness ?? rawPillarAvg.edgeCasesAndProd ?? 0)
        ),
      }
    : turns.length > 0
    ? {
        technicalDepth: Math.round(
          turns.reduce((a, t) => a + t.evaluation.pillars.technicalDepth, 0) /
            turns.length
        ),
        starStructure: Math.round(
          turns.reduce((a, t) => a + t.evaluation.pillars.starStructure, 0) /
            turns.length
        ),
        resumeGrounding: Math.round(
          turns.reduce((a, t) => a + t.evaluation.pillars.resumeGrounding, 0) /
            turns.length
        ),
        communicationClarity: Math.round(
          turns.reduce((a, t) => a + t.evaluation.pillars.communicationClarity, 0) /
            turns.length
        ),
        productionReadiness: Math.round(
          turns.reduce((a, t) => a + t.evaluation.pillars.productionReadiness, 0) /
            turns.length
        ),
      }
    : {
        technicalDepth: 0,
        starStructure: 0,
        resumeGrounding: 0,
        communicationClarity: 0,
        productionReadiness: 0,
      };

  const unlockedNext =
    typeof obj.unlockedNextLevel === "number" && obj.unlockedNextLevel > level
      ? obj.unlockedNextLevel
      : typeof obj.nextLevelUnlocked === "number" && obj.nextLevelUnlocked > level
      ? obj.nextLevelUnlocked
      : passed && level < 6
      ? level + 1
      : null;

  return {
    level,
    stageTitle: String(obj.stageTitle ?? obj.stage_title ?? session.stageTitle),
    targetRole: String(obj.targetRole ?? obj.target_role ?? session.targetRole),
    targetCompany: String(
      obj.targetCompany ?? obj.target_company ?? session.targetCompany
    ),
    overallScore,
    passThreshold,
    passed,
    unlockedNextLevel: unlockedNext,
    badgeEarned: String(
      obj.badgeEarned ??
        obj.badge ??
        (passed && level === 6 ? "🏆 Level 6 PRO Interview Certified" : "")
    ),
    pillars,
    turns,
    completedAt: String(obj.completedAt ?? new Date().toISOString()),
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* -------------------------------------------------------------------------- */
/* Main Component: LiveInterviewArena                                         */
/* -------------------------------------------------------------------------- */
export function LiveInterviewArena({
  profile,
  jobs = [],
  onStageUnlocked,
}: LiveInterviewArenaProps): React.JSX.Element {
  // View state: "roadmap" | "room" | "summary"
  const [viewMode, setViewMode] = useState<"roadmap" | "room" | "summary">("roadmap");
  const [loadingRoadmap, setLoadingRoadmap] = useState<boolean>(true);
  const [startingLevel, setStartingLevel] = useState<number | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string>("");

  // Roadmap & Stats state
  const [apiTrack, setApiTrack] = useState<string>("");
  const [stages, setStages] = useState<StageSummaryItem[]>(DEFAULT_STAGE_CATALOG);
  const [recentSessions, setRecentSessions] = useState<RecentSessionItem[]>([]);
  const [resumableSession, setResumableSession] = useState<{
    session: ActiveSessionState;
    question: NormalizedQuestion;
    turns: QuestionTurnReview[];
  } | null>(null);
  const [stats, setStats] = useState<{
    highestUnlockedLevel: number;
    levelsCompleted: number;
    averageScore: number;
    proCertified: boolean;
  }>({
    highestUnlockedLevel: 1,
    levelsCompleted: 0,
    averageScore: 0,
    proCertified: false,
  });

  // Target Role / Job Selection state
  const [selectedTargetValue, setSelectedTargetValue] = useState<string>("auto");
  const [customRole, setCustomRole] = useState<string>("");
  const [customCompany, setCustomCompany] = useState<string>("");

  // Active Interview Room state
  const [activeSession, setActiveSession] = useState<ActiveSessionState | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<NormalizedQuestion | null>(null);
  const [answerText, setAnswerText] = useState<string>("");
  const [interimSpeech, setInterimSpeech] = useState<string>("");
  const [usedVoiceInTurn, setUsedVoiceInTurn] = useState<boolean>(false);
  const [timeRemainingSec, setTimeRemainingSec] = useState<number>(90);
  const [questionElapsedSec, setQuestionElapsedSec] = useState<number>(0);

  // Turn-by-turn evaluation & progression state
  const [latestEvaluation, setLatestEvaluation] =
    useState<NormalizedEvaluation | null>(null);
  const [pendingAdvance, setPendingAdvance] =
    useState<PendingAdvanceState | null>(null);
  const [turnHistory, setTurnHistory] = useState<QuestionTurnReview[]>([]);
  const [showModelAnswer, setShowModelAnswer] = useState<boolean>(false);

  // Completed Stage Summary state
  const [completedSummary, setCompletedSummary] =
    useState<NormalizedStageResult | null>(null);
  const [expandedReviewIdx, setExpandedReviewIdx] = useState<number | null>(0);

  // Native Browser Web API states (TTS, SpeechRecognition, Webcam Mirror)
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [isListening, setIsListening] = useState<boolean>(false);
  const [micSupported, setMicSupported] = useState<boolean>(true);
  const [micNotice, setMicNotice] = useState<string>("");
  const [cameraEnabled, setCameraEnabled] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>("");

  const recognitionRef = useRef<BrowserSpeechRecognitionInstance | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const speakTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Determine active persona track
  const effectiveTrack: "student_passout" | "working_professional" = useMemo(() => {
    const raw = (profile.candidate_track || apiTrack || "").toLowerCase();
    if (raw === "working_professional") return "working_professional";
    if (raw === "student_passout") return "student_passout";
    if (
      profile.years_of_experience ||
      (profile.experience_level &&
        /\d+\+?\s*(yr|year)|senior|lead|architect/i.test(profile.experience_level))
    ) {
      return "working_professional";
    }
    return "student_passout";
  }, [profile.candidate_track, profile.years_of_experience, profile.experience_level, apiTrack]);

  // Derived Role & Job selector options (strictly <= 75 chars per option!)
  const targetOptions = useMemo(() => {
    const opts: Array<{
      value: string;
      label: string;
      jobId?: number;
      role: string;
      company: string;
    }> = [];

    const primaryProfileRole =
      profile.target_roles?.[0] ||
      profile.current_designation ||
      profile.headline?.split("|")[0]?.trim() ||
      "Software Engineer";

    opts.push({
      value: "auto",
      label: clampOptionLabel(`Auto-Tailored: ${primaryProfileRole} (Resume + LinkedIn)`),
      role: primaryProfileRole,
      company: "",
    });

    (profile.target_roles || []).slice(0, 5).forEach((role, idx) => {
      if (!role || role.trim() === primaryProfileRole.trim()) return;
      opts.push({
        value: `role:${idx}`,
        label: clampOptionLabel(`Target Role: ${role.trim()}`),
        role: role.trim(),
        company: "",
      });
    });

    (jobs || []).slice(0, 35).forEach((job) => {
      const rawLabel = `${job.title} — ${job.company}${
        job.location ? ` (${job.location})` : ""
      }`;
      opts.push({
        value: `job:${job.id}`,
        label: clampOptionLabel(rawLabel, 72),
        jobId: job.id,
        role: job.title,
        company: job.company,
      });
    });

    return opts;
  }, [profile.target_roles, profile.current_designation, profile.headline, jobs]);

  // Detect browser SpeechRecognition availability on mount
  useEffect(() => {
    setMicSupported(Boolean(getSpeechRecognitionCtor()));
  }, []);

  /* ------------------------------------------------------------------------ */
  /* Native Browser TTS Helper (`window.speechSynthesis`)                     */
  /* ------------------------------------------------------------------------ */
  const stopSpeaking = useCallback(() => {
    if (speakTimerRef.current) {
      clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser synthesis cancel quirks
      }
    }
    setIsSpeaking(false);
  }, []);

  const speakText = useCallback(
    (text: string, force = false) => {
      if (!text?.trim()) return;
      if (!voiceEnabled && !force) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

      try {
        stopSpeaking();
        const cleaned = text
          .replace(/[🏆⚡🎙️🔊✓🔒🔓🎉🚀]/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (!cleaned) return;

        const utterance = new SpeechSynthesisUtterance(cleaned);
        utterance.rate = 1.02;
        utterance.pitch = 1.0;
        utterance.lang = "en-US";

        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) =>
            /Google US English|Microsoft Aria|Microsoft Guy|Samantha|Daniel/i.test(
              v.name
            )
          ) ||
          voices.find((v) => /^en[-_](US|IN|GB)/i.test(v.lang)) ||
          voices[0];
        if (preferred) {
          utterance.voice = preferred;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => {
          setIsSpeaking(false);
          if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
        };
        utterance.onerror = () => {
          setIsSpeaking(false);
          if (speakTimerRef.current) clearTimeout(speakTimerRef.current);
        };

        setIsSpeaking(true);
        window.speechSynthesis.speak(utterance);

        // Safety fallback timeout in case headless browser doesn't fire onend
        const approxMs = Math.min(24000, Math.max(3000, cleaned.length * 68));
        speakTimerRef.current = setTimeout(() => {
          setIsSpeaking(false);
        }, approxMs);
      } catch {
        setIsSpeaking(false);
      }
    },
    [voiceEnabled, stopSpeaking]
  );

  /* ------------------------------------------------------------------------ */
  /* Native Browser Microphone Helper (`SpeechRecognition`)                   */
  /* ------------------------------------------------------------------------ */
  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimSpeech("");
  }, []);

  const toggleLiveMicrophone = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setMicSupported(false);
      setMicNotice(
        "Live browser SpeechRecognition isn't enabled in this browser. You can type or edit your answer directly below — scoring works identically!"
      );
      return;
    }

    // Stop AI TTS while user speaks so mic doesn't transcribe interviewer audio
    stopSpeaking();
    setMicNotice("");

    try {
      const rec = new SpeechCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "en-US";

      rec.onresult = (event: BrowserSpeechRecognitionEvent) => {
        let finalChunk = "";
        let interimChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const text = res?.[0]?.transcript || "";
          if (res.isFinal) {
            finalChunk += `${text} `;
          } else {
            interimChunk += text;
          }
        }
        if (finalChunk.trim()) {
          setUsedVoiceInTurn(true);
          setAnswerText((prev) => {
            const trimmedPrev = prev.trimEnd();
            return trimmedPrev
              ? `${trimmedPrev} ${finalChunk.trim()}`
              : finalChunk.trim();
          });
        }
        setInterimSpeech(interimChunk.trim());
      };

      rec.onerror = (ev: BrowserSpeechRecognitionErrorEvent) => {
        if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
          setMicNotice(
            "Microphone permission was blocked by the browser. Allow mic access in the URL bar or type your hybrid answer below."
          );
        } else if (ev.error === "no-speech") {
          setMicNotice(
            "No speech detected. Check your microphone, click the mic button to try again, or type your answer below."
          );
        } else if (ev.error !== "aborted") {
          setMicNotice(
            `Live mic paused (${ev.error}). You can resume speaking or edit directly in the composer.`
          );
        }
        setIsListening(false);
        setInterimSpeech("");
      };

      rec.onend = () => {
        setIsListening(false);
        setInterimSpeech("");
        recognitionRef.current = null;
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
      setUsedVoiceInTurn(true);
    } catch {
      setMicNotice(
        "Could not initialize live microphone in this environment. Hybrid text input is active and ready."
      );
      setIsListening(false);
    }
  }, [isListening, stopListening, stopSpeaking]);

  /* ------------------------------------------------------------------------ */
  /* Optional Local Self-View Webcam Mirror (`getUserMedia`)                  */
  /* ------------------------------------------------------------------------ */
  const stopCameraStream = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraEnabled(false);
  }, []);

  const toggleCameraMirror = useCallback(async () => {
    if (cameraEnabled) {
      stopCameraStream();
      setCameraError("");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraError(
        "Local camera preview requires HTTPS/localhost with WebRTC mediaDevices support."
      );
      return;
    }

    try {
      setCameraError("");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 320 }, facingMode: "user" },
        audio: false,
      });
      mediaStreamRef.current = stream;
      setCameraEnabled(true);
    } catch {
      setCameraError(
        "No webcam detected or camera permission declined. Audio & text interview continues normally."
      );
      setCameraEnabled(false);
    }
  }, [cameraEnabled, stopCameraStream]);

  // Attach MediaStream once <video> mounts
  useEffect(() => {
    if (cameraEnabled && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [cameraEnabled, viewMode]);

  // Cleanup TTS, Mic, and Webcam on unmount
  useEffect(() => {
    return () => {
      stopSpeaking();
      stopListening();
      stopCameraStream();
    };
  }, [stopSpeaking, stopListening, stopCameraStream]);

  /* ------------------------------------------------------------------------ */
  /* Load Roadmap & Progress (`GET /api/student/live-interview`)              */
  /* ------------------------------------------------------------------------ */
  const fetchRoadmap = useCallback(async (silent = false) => {
    if (!silent) setLoadingRoadmap(true);
    try {
      const res = await fetch("/api/student/live-interview", {
        method: "GET",
        cache: "no-store",
      });
      if (!res.ok) {
        const errData = asRecord(await res.json().catch(() => ({})));
        setErrorBanner(
          String(
            errData.error ??
              `Could not load live interview roadmap (HTTP ${res.status}).`
          )
        );
        if (!silent) setLoadingRoadmap(false);
        return;
      }
      const data = asRecord(await res.json().catch(() => ({})));
      if (typeof data.candidateTrack === "string" && data.candidateTrack) {
        setApiTrack(data.candidateTrack);
      }

      const normStages = normalizeStages(data.stages);
      setStages(normStages);

      const rawStats = asRecord(data.stats);
      const maxUnlocked = normStages.reduce(
        (max, s) => (s.unlocked && s.level > max ? s.level : max),
        1
      );
      const clearedCount = normStages.filter((s) => s.completed).length;
      const scoredStages = normStages.filter((s) => s.bestScore > 0);
      const computedAvg =
        scoredStages.length > 0
          ? Math.round(
              scoredStages.reduce((sum, s) => sum + s.bestScore, 0) /
                scoredStages.length
            )
          : 0;

      setStats({
        highestUnlockedLevel: Math.max(
          1,
          Number(rawStats.highestUnlockedLevel ?? maxUnlocked)
        ),
        levelsCompleted: Number(rawStats.levelsCompleted ?? clearedCount),
        averageScore: Math.round(Number(rawStats.averageScore ?? computedAvg)),
        proCertified: Boolean(
          rawStats.proCertified ?? normStages.find((s) => s.level === 6)?.completed
        ),
      });

      // Parse recent sessions
      const rawRecent = Array.isArray(data.recentSessions) ? data.recentSessions : [];
      setRecentSessions(
        rawRecent.slice(0, 8).map((item, i) => {
          const r = asRecord(item);
          const lvl = Math.max(1, Math.min(6, Number(r.level ?? 1)));
          return {
            id: Number(r.id ?? r.sessionId ?? 0) || -(i + 1),
            level: lvl,
            stageTitle: String(
              r.stageTitle ??
                r.stage_title ??
                DEFAULT_STAGE_CATALOG[lvl - 1]?.shortTitle ??
                `Stage ${lvl}`
            ),
            targetRole: String(r.targetRole ?? r.target_role ?? "Software Engineer"),
            targetCompany: String(r.targetCompany ?? r.target_company ?? ""),
            status: String(r.status ?? "completed"),
            overallScore: Math.round(Number(r.overallScore ?? r.overall_score ?? 0)),
            passed: Boolean(r.passed),
            startedAt: String(r.startedAt ?? r.started_at ?? ""),
            completedAt: String(r.completedAt ?? r.completed_at ?? ""),
          };
        })
      );

      // Check if an active in-progress session exists
      if (data.activeSession && typeof data.activeSession === "object") {
        const sObj = asRecord(data.activeSession);
        const sId = Number(sObj.id ?? sObj.sessionId ?? 0);
        const lvl = Math.max(1, Math.min(6, Number(sObj.level ?? 1)));
        const stageDef =
          normStages.find((st) => st.level === lvl) || DEFAULT_STAGE_CATALOG[lvl - 1];
        const rawCurQ = sObj.currentQuestion ?? data.currentQuestion;
        if (sId > 0 && rawCurQ) {
          const qIdx = Number(
            sObj.currentQuestionIdx ?? sObj.current_question_idx ?? 0
          );
          const rawAnswers = Array.isArray(sObj.answers) ? sObj.answers : [];
          const restoredTurns: QuestionTurnReview[] = rawAnswers.map((item, idx) => {
            const aObj = asRecord(item);
            return {
              questionNumber: Number(aObj.questionNumber ?? idx + 1),
              prompt: String(aObj.prompt ?? `Question ${idx + 1}`),
              category: String(aObj.category ?? "Interview Turn"),
              isFollowUp: Boolean(aObj.isFollowUp ?? false),
              answerText: String(aObj.answerText ?? ""),
              evaluation: normalizeEvaluation(aObj.evaluation ?? aObj),
            };
          });
          setResumableSession({
            session: {
              sessionId: sId,
              sessionToken: String(sObj.sessionToken ?? data.sessionToken ?? ""),
              level: lvl,
              stageTitle: String(
                sObj.stageTitle ?? sObj.stage_title ?? stageDef.title
              ),
              targetRole: String(
                sObj.targetRole ?? sObj.target_role ?? "Software Engineer"
              ),
              targetCompany: String(sObj.targetCompany ?? sObj.target_company ?? ""),
              totalQuestions: Number(
                sObj.totalQuestions ?? sObj.total_questions ?? stageDef.questionCount
              ),
              passThreshold: stageDef.passThreshold,
              timerSec: stageDef.timerSec,
              interviewerGreeting: "",
            },
            question: normalizeQuestion(rawCurQ, qIdx + 1, stageDef.timerSec),
            turns: restoredTurns,
          });
        } else {
          setResumableSession(null);
        }
      } else {
        setResumableSession(null);
      }
    } catch (err: any) {
      if (!silent) {
        setErrorBanner(
          err?.message || "Could not load live interview roadmap. Please try refreshing."
        );
      }
    } finally {
      if (!silent) setLoadingRoadmap(false);
    }
  }, []);

  useEffect(() => {
    void fetchRoadmap();
  }, [fetchRoadmap]);

  /* ------------------------------------------------------------------------ */
  /* Question Countdown Timer                                                 */
  /* ------------------------------------------------------------------------ */
  useEffect(() => {
    if (
      viewMode !== "room" ||
      !currentQuestion ||
      Boolean(pendingAdvance) ||
      submittingAnswer
    ) {
      return;
    }

    const timer = setInterval(() => {
      setTimeRemainingSec((prev) => (prev > 0 ? prev - 1 : 0));
      setQuestionElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [viewMode, currentQuestion, pendingAdvance, submittingAnswer]);

  /* ------------------------------------------------------------------------ */
  /* Start Stage (`POST /api/student/live-interview` -> `start_stage`)        */
  /* ------------------------------------------------------------------------ */
  const handleStartStage = useCallback(
    async (level: number) => {
      setErrorBanner("");
      setStartingLevel(level);
      stopSpeaking();
      stopListening();

      try {
        const chosenOpt =
          targetOptions.find((o) => o.value === selectedTargetValue) ||
          targetOptions[0];

        const payload: {
          action: "start_stage";
          level: number;
          jobId?: number;
          customRole?: string;
          customCompany?: string;
        } = {
          action: "start_stage",
          level,
        };

        if (chosenOpt?.jobId) {
          payload.jobId = chosenOpt.jobId;
        }
        const effectiveRole = customRole.trim() || chosenOpt?.role || "";
        const effectiveComp = customCompany.trim() || chosenOpt?.company || "";
        if (effectiveRole) payload.customRole = effectiveRole;
        if (effectiveComp) payload.customCompany = effectiveComp;

        const res = await fetch("/api/student/live-interview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        const data = asRecord(await res.json().catch(() => ({})));
        if (!res.ok || data.ok === false) {
          setErrorBanner(
            String(
              data.error ??
                data.message ??
                `Could not start Level ${level}. Make sure Level ${level - 1} is cleared first.`
            )
          );
          return;
        }

        const stageDef =
          stages.find((s) => s.level === level) || DEFAULT_STAGE_CATALOG[level - 1];
        const rawSession = asRecord(data.session);
        const sessionId = Number(
          rawSession.id ?? rawSession.sessionId ?? data.sessionId ?? Date.now()
        );

        const sessionInfo: ActiveSessionState = {
          sessionId,
          sessionToken: String(data.sessionToken ?? rawSession.sessionToken ?? ""),
          level,
          stageTitle: String(
            rawSession.stageTitle ?? rawSession.stage_title ?? stageDef.title
          ),
          targetRole: String(
            rawSession.targetRole ??
              rawSession.target_role ??
              (effectiveRole || "Software Engineer")
          ),
          targetCompany: String(
            rawSession.targetCompany ?? rawSession.target_company ?? effectiveComp
          ),
          totalQuestions: Math.max(
            1,
            Number(
              rawSession.totalQuestions ??
                rawSession.total_questions ??
                stageDef.questionCount
            )
          ),
          passThreshold: Number(
            rawSession.passThreshold ?? stageDef.passThreshold
          ),
          timerSec: stageDef.timerSec,
          interviewerGreeting: String(data.interviewerGreeting ?? ""),
        };

        const firstQ = normalizeQuestion(
          data.currentQuestion ??
            (Array.isArray(rawSession.questions) ? rawSession.questions[0] : null),
          1,
          stageDef.timerSec
        );

        setActiveSession(sessionInfo);
        setCurrentQuestion(firstQ);
        setAnswerText("");
        setInterimSpeech("");
        setUsedVoiceInTurn(false);
        setLatestEvaluation(null);
        setPendingAdvance(null);
        setTurnHistory([]);
        setShowModelAnswer(false);
        setTimeRemainingSec(firstQ.timerSec);
        setQuestionElapsedSec(0);
        setCompletedSummary(null);
        setViewMode("room");

        const spokenIntro = sessionInfo.interviewerGreeting
          ? `${sessionInfo.interviewerGreeting} Question 1: ${firstQ.prompt}`
          : `Welcome to Level ${level}. Question 1: ${firstQ.prompt}`;
        speakText(spokenIntro);
      } catch {
        setErrorBanner(
          "Network error starting live interview session. Please try again."
        );
      } finally {
        setStartingLevel(null);
      }
    },
    [
      targetOptions,
      selectedTargetValue,
      customRole,
      customCompany,
      stages,
      stopSpeaking,
      stopListening,
      speakText,
    ]
  );

  const handleResumeActiveSession = useCallback(() => {
    if (!resumableSession) return;
    stopSpeaking();
    stopListening();
    setActiveSession(resumableSession.session);
    setCurrentQuestion(resumableSession.question);
    setAnswerText("");
    setInterimSpeech("");
    setUsedVoiceInTurn(false);
    setLatestEvaluation(null);
    setCompletedSummary(null);
    setPendingAdvance(null);
    setTurnHistory(resumableSession.turns || []);
    setShowModelAnswer(false);
    setTimeRemainingSec(resumableSession.question.timerSec);
    setQuestionElapsedSec(0);
    setResumableSession(null);
    setViewMode("room");
    speakText(resumableSession.question.prompt);
  }, [resumableSession, stopSpeaking, stopListening, speakText]);

  /* ------------------------------------------------------------------------ */
  /* Submit Answer (`POST /api/student/live-interview` -> `submit_answer`)    */
  /* ------------------------------------------------------------------------ */
  const handleSubmitAnswer = useCallback(async () => {
    if (!activeSession || !currentQuestion || submittingAnswer) return;
    const trimmed = answerText.trim();
    if (!trimmed) {
      setErrorBanner(
        "Please speak or type your answer (or click 'Insert Structured Starter Outline') before submitting."
      );
      return;
    }

    setErrorBanner("");
    stopListening();
    stopSpeaking();
    setSubmittingAnswer(true);

    try {
      const res = await fetch("/api/student/live-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_answer",
          sessionId: activeSession.sessionId,
          sessionToken: activeSession.sessionToken || undefined,
          answerText: trimmed,
          durationSec: Math.max(5, questionElapsedSec),
          usedVoice: usedVoiceInTurn,
        }),
      });

      const data = asRecord(await res.json().catch(() => ({})));
      if (!res.ok || data.ok === false) {
        setErrorBanner(
          String(data.error ?? data.message ?? "Could not evaluate answer. Please retry.")
        );
        return;
      }

      const returnedSession = asRecord(data.session);
      const refreshedToken = String(
        data.sessionToken ?? returnedSession.sessionToken ?? activeSession.sessionToken ?? ""
      );
      const refreshedSessionId = Number(
        returnedSession.id ?? returnedSession.sessionId ?? activeSession.sessionId
      );
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              sessionId: refreshedSessionId || prev.sessionId,
              sessionToken: refreshedToken || prev.sessionToken,
            }
          : prev
      );

      const evalNorm = normalizeEvaluation(data.evaluation);
      setLatestEvaluation(evalNorm);
      setShowModelAnswer(false);

      const newTurn: QuestionTurnReview = {
        questionNumber: currentQuestion.questionNumber,
        prompt: currentQuestion.prompt,
        category: currentQuestion.category,
        isFollowUp: currentQuestion.isFollowUp,
        answerText: trimmed,
        evaluation: evalNorm,
      };
      const updatedTurns = [...turnHistory, newTurn];
      setTurnHistory(updatedTurns);

      if (Array.isArray(data.stages)) {
        setStages(normalizeStages(data.stages));
      }

      const isCompleted = Boolean(data.sessionCompleted || !data.nextQuestion);
      const followUpTriggered = Boolean(data.followUpTriggered);

      if (isCompleted) {
        const summary = normalizeStageResult(
          data.stageResult,
          activeSession,
          updatedTurns
        );
        setPendingAdvance({
          kind: "complete_stage",
          stageResult: summary,
        });
        void fetchRoadmap(true);
        if (summary.passed) {
          onStageUnlocked?.();
        }
        speakText(
          `${evalNorm.spokenFeedback} Stage complete! Your overall stage score is ${summary.overallScore} percent.`
        );
      } else {
        const nextFallbackNum = followUpTriggered
          ? currentQuestion.questionNumber
          : Math.min(
              activeSession.totalQuestions,
              currentQuestion.questionNumber + 1
            );
        const nextQ = normalizeQuestion(
          data.nextQuestion,
          nextFallbackNum,
          activeSession.timerSec
        );
        if (followUpTriggered) {
          nextQ.isFollowUp = true;
        }
        setPendingAdvance({
          kind: "next_question",
          nextQuestion: nextQ,
          followUpTriggered,
        });
        speakText(evalNorm.spokenFeedback);
      }
    } catch {
      setErrorBanner(
        "Failed to reach interview evaluator. Check connection and submit again."
      );
    } finally {
      setSubmittingAnswer(false);
    }
  }, [
    activeSession,
    currentQuestion,
    submittingAnswer,
    answerText,
    stopListening,
    stopSpeaking,
    questionElapsedSec,
    usedVoiceInTurn,
    turnHistory,
    fetchRoadmap,
    onStageUnlocked,
    speakText,
  ]);

  /* ------------------------------------------------------------------------ */
  /* Advance to Next Question or Final Stage Scorecard                        */
  /* ------------------------------------------------------------------------ */
  const handleContinueAdvance = useCallback(() => {
    if (!pendingAdvance) return;
    stopSpeaking();
    stopListening();

    if (pendingAdvance.kind === "complete_stage") {
      stopCameraStream();
      setCompletedSummary(pendingAdvance.stageResult);
      setExpandedReviewIdx(0);
      setPendingAdvance(null);
      setViewMode("summary");
      return;
    }

    const nextQ = pendingAdvance.nextQuestion;
    setCurrentQuestion(nextQ);
    setAnswerText("");
    setInterimSpeech("");
    setUsedVoiceInTurn(false);
    setPendingAdvance(null);
    setShowModelAnswer(false);
    setTimeRemainingSec(nextQ.timerSec);
    setQuestionElapsedSec(0);

    const prefix = nextQ.isFollowUp
      ? "Follow-up probe: "
      : `Question ${nextQ.questionNumber}: `;
    speakText(`${prefix}${nextQ.prompt}`);
  }, [pendingAdvance, stopSpeaking, stopListening, stopCameraStream, speakText]);

  /* ------------------------------------------------------------------------ */
  /* Skip Question / Exit Stage                                               */
  /* ------------------------------------------------------------------------ */
  const handleSkipQuestion = useCallback(async () => {
    if (!activeSession || !currentQuestion || submittingAnswer || pendingAdvance) return;
    stopListening();
    stopSpeaking();
    setSubmittingAnswer(true);
    setErrorBanner("");

    try {
      const res = await fetch("/api/student/live-interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "skip_question",
          sessionId: activeSession.sessionId,
          sessionToken: activeSession.sessionToken || undefined,
        }),
      });
      const data = asRecord(await res.json().catch(() => ({})));
      if (!res.ok || data.ok === false) {
        setErrorBanner(String(data.error ?? "Unable to skip question."));
        return;
      }

      const returnedSession = asRecord(data.session);
      const refreshedToken = String(
        data.sessionToken ?? returnedSession.sessionToken ?? activeSession.sessionToken ?? ""
      );
      const refreshedSessionId = Number(
        returnedSession.id ?? returnedSession.sessionId ?? activeSession.sessionId
      );
      setActiveSession((prev) =>
        prev
          ? {
              ...prev,
              sessionId: refreshedSessionId || prev.sessionId,
              sessionToken: refreshedToken || prev.sessionToken,
            }
          : prev
      );

      if (data.sessionCompleted || !data.nextQuestion) {
        const skippedTurn: QuestionTurnReview = {
          questionNumber: currentQuestion.questionNumber,
          prompt: currentQuestion.prompt,
          category: currentQuestion.category,
          isFollowUp: currentQuestion.isFollowUp,
          answerText: "[Skipped]",
          evaluation: normalizeEvaluation({
            overallScore: 0,
            depthScore: 0,
            clarityScore: 0,
            relevanceScore: 0,
            spokenFeedback: "Question skipped.",
          }),
        };
        const updatedTurns = [...turnHistory, skippedTurn];
        setTurnHistory(updatedTurns);

        const summary = normalizeStageResult(
          data.stageResult,
          activeSession,
          updatedTurns
        );
        stopCameraStream();
        setCompletedSummary(summary);
        setViewMode("summary");
        void fetchRoadmap(true);
        if (summary.passed) {
          onStageUnlocked?.();
        }
      } else {
        const nextQ = normalizeQuestion(
          data.nextQuestion,
          Math.min(activeSession.totalQuestions, currentQuestion.questionNumber + 1),
          activeSession.timerSec
        );
        setCurrentQuestion(nextQ);
        setAnswerText("");
        setInterimSpeech("");
        setLatestEvaluation(null);
        setTimeRemainingSec(nextQ.timerSec);
        setQuestionElapsedSec(0);
        speakText(`Question ${nextQ.questionNumber}: ${nextQ.prompt}`);
      }
    } catch {
      setErrorBanner("Could not skip question right now.");
    } finally {
      setSubmittingAnswer(false);
    }
  }, [
    activeSession,
    currentQuestion,
    submittingAnswer,
    pendingAdvance,
    stopListening,
    stopSpeaking,
    turnHistory,
    stopCameraStream,
    fetchRoadmap,
    onStageUnlocked,
    speakText,
  ]);

  const handleExitStage = useCallback(async () => {
    stopSpeaking();
    stopListening();
    stopCameraStream();
    if (activeSession?.sessionId) {
      try {
        await fetch("/api/student/live-interview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "abandon_session",
            sessionId: activeSession.sessionId,
            sessionToken: activeSession.sessionToken || undefined,
          }),
        });
      } catch {
        // Ignore network error on exit
      }
    }
    setActiveSession(null);
    setCurrentQuestion(null);
    setPendingAdvance(null);
    setLatestEvaluation(null);
    setViewMode("roadmap");
    void fetchRoadmap(true);
  }, [activeSession, stopSpeaking, stopListening, stopCameraStream, fetchRoadmap]);

  /* ------------------------------------------------------------------------ */
  /* Live Real-Time Coaching Meter & Starter Outline Builder                  */
  /* ------------------------------------------------------------------------ */
  const liveCoaching = useMemo(() => {
    const text = answerText.trim();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;

    const hasSituation =
      /\b(in my|at |during|when |while |project|company|system|application|module|team|scenario|challenge|requirement|context|capstone|internship|production)\b/i.test(
        text
      );
    const hasAction =
      /\b(built|implemented|designed|architected|developed|created|optimized|refactored|configured|debugged|resolved|integrated|deployed|wrote|migrated|tested|queried|automated|engineered|led)\b/i.test(
        text
      );
    const hasResult =
      /(\b\d+(\.\d+)?\s*(%|ms|sec|s|x|k|users|records|requests|hrs|hours|days|rps)\b|\b(reduced|improved|increased|achieved|saved|cut|boosted|zero|eliminated|passed|scaled|delivered|outcome|impact|result)\b)/i.test(
        text
      );

    // Match tech keywords from question hints + candidate's verified skills
    const candidatePool = Array.from(
      new Set([
        ...(currentQuestion?.expectedConcepts || []),
        ...(currentQuestion?.focusHints || []),
        ...(profile.skills || []),
      ])
    )
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const lowerText = text.toLowerCase();
    const matchedKeywords = candidatePool.filter((kw) => {
      const cleanKw = kw.toLowerCase();
      // Match whole token or primary phrase before parentheses
      const baseKw = cleanKw.split("(")[0].trim();
      return (
        (cleanKw.length >= 2 && lowerText.includes(cleanKw)) ||
        (baseKw.length >= 3 && lowerText.includes(baseKw))
      );
    });

    return {
      wordCount,
      hasSituation,
      hasAction,
      hasResult,
      matchedKeywords: matchedKeywords.slice(0, 8),
    };
  }, [answerText, currentQuestion, profile.skills]);

  const handleInsertStarterOutline = useCallback(() => {
    if (!currentQuestion) return;
    if (currentQuestion.starterOutline) {
      setAnswerText(currentQuestion.starterOutline);
      return;
    }

    const topSkills = (profile.skills || []).filter(Boolean).slice(0, 4);
    const skillA = topSkills[0] || "core architecture";
    const skillB = topSkills[1] || "API integration";
    const skillC = topSkills[2] || "automated testing";
    const focusA = currentQuestion.focusHints[0] || skillA;
    const focusB = currentQuestion.focusHints[1] || skillB;

    const contextAnchor =
      effectiveTrack === "working_professional"
        ? `In my production engineering work${
            profile.current_company ? ` at ${profile.current_company}` : ""
          }${
            profile.years_of_experience
              ? ` (${profile.years_of_experience} experience)`
              : ""
          }`
        : `During my ${
            profile.college_branch || "Computer Science"
          } capstone and hands-on development${
            profile.graduation_year ? ` (${profile.graduation_year} batch)` : ""
          }`;

    const template = `${contextAnchor}, we faced a critical requirement around ${focusA} where reliability and response latency directly impacted users.\n\nAction: I designed and implemented a clean modular solution using ${skillA} and ${skillB}, specifically addressing ${focusB}. I enforced strict input validation, bulkified/batched data operations to avoid N+1 bottlenecks, and added ${skillC} coverage for edge cases and failure retries.\n\nResult: This reduced p95 execution latency by 42%, handled 10,000+ records cleanly with zero production errors, and improved overall maintainability across the team.`;

    setAnswerText(template);
  }, [currentQuestion, profile, effectiveTrack]);

  /* ------------------------------------------------------------------------ */
  /* Printable Scorecard / Level 6 PRO Certificate (`window.open`)            */
  /* ------------------------------------------------------------------------ */
  const handlePrintScorecard = useCallback(
    (summary: NormalizedStageResult) => {
      const printWin = window.open("", "_blank", "width=960,height=1100");
      if (!printWin) {
        setErrorBanner(
          "Please allow pop-ups in your browser to print your Interview Readiness Scorecard / PRO Certificate."
        );
        return;
      }

      const isProCert = summary.passed && summary.level === 6;
      const trackLabel =
        effectiveTrack === "working_professional"
          ? "Working Professional Lateral Track"
          : "Graduating / Passout Student Track";
      const dateStr = new Date(summary.completedAt || Date.now()).toLocaleDateString(
        "en-IN",
        { day: "numeric", month: "short", year: "numeric" }
      );

      const turnsHtml = summary.turns
        .map(
          (t) => `
          <div style="border:1px solid #e5e7eb;border-radius:14px;padding:14px 16px;margin-bottom:12px;background:#ffffff;page-break-inside:avoid;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:6px;">
              <strong style="font-size:13px;color:#1d1d1f;">
                ${t.isFollowUp ? "⚡ Follow-Up Probe" : `Question ${t.questionNumber}`} · ${escapeHtml(t.category)}
              </strong>
              <span style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:#eef2ff;color:#4338ca;">
                Score: ${t.evaluation.totalScore}/100
              </span>
            </div>
            <p style="font-size:12.5px;color:#1d1d1f;font-weight:600;margin:0 0 8px;">${escapeHtml(t.prompt)}</p>
            <div style="font-size:11.5px;color:#374151;background:#f5f5f7;border-radius:10px;padding:10px 12px;margin-bottom:8px;white-space:pre-wrap;">${escapeHtml(t.answerText)}</div>
            <div style="font-size:11.5px;color:#047857;"><strong>Interviewer Feedback:</strong> ${escapeHtml(t.evaluation.spokenFeedback)}</div>
          </div>`
        )
        .join("");

      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(profile.full_name || "Candidate")} — Live AI Interview Scorecard</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: #f5f5f7;
      color: #1d1d1f;
      margin: 0;
      padding: 28px;
    }
    .sheet {
      max-width: 860px;
      margin: 0 auto;
      background: #ffffff;
      border: 2px solid ${isProCert ? "#d97706" : "#e5e7eb"};
      border-radius: 24px;
      padding: 32px;
    }
    .grid5 {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
      margin: 20px 0;
    }
    .pillar {
      background: #f5f5f7;
      border-radius: 12px;
      padding: 10px;
      text-align: center;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .sheet { border-width: 2px; box-shadow: none; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="no-print" style="display:flex;justify-content:flex-end;margin-bottom:14px;">
      <button onclick="window.print()" style="background:#1d1d1f;color:#fff;border:none;border-radius:999px;padding:8px 18px;font-weight:700;cursor:pointer;">
        🖨️ Print / Save as PDF
      </button>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:1px solid #e5e7eb;padding-bottom:18px;">
      <div>
        <div style="font-size:11px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;color:${isProCert ? "#b45309" : "#4f46e5"};">
          ${isProCert ? "🏆 OFFICIAL LEVEL 6 PRO BAR-RAISER CERTIFICATION" : "VERIFIED LIVE AI INTERVIEW READINESS SCORECARD"}
        </div>
        <h1 style="font-size:24px;margin:6px 0 4px;">${escapeHtml(profile.full_name || "Candidate")}</h1>
        <div style="font-size:13px;color:#6e6e73;">
          ${escapeHtml(trackLabel)} · Target Role: <strong>${escapeHtml(summary.targetRole)}</strong>${
        summary.targetCompany ? ` at <strong>${escapeHtml(summary.targetCompany)}</strong>` : ""
      }
        </div>
        <div style="font-size:12px;color:#6e6e73;margin-top:4px;">
          Stage: ${escapeHtml(summary.stageTitle)} · Date: ${escapeHtml(dateStr)}
        </div>
      </div>
      <div style="text-align:right;background:${summary.passed ? "#ecfdf5" : "#fffbeb"};border:1px solid ${summary.passed ? "#a7f3d0" : "#fde68a"};padding:12px 18px;border-radius:16px;">
        <div style="font-size:28px;font-weight:800;color:${summary.passed ? "#047857" : "#b45309"};">${summary.overallScore}%</div>
        <div style="font-size:11px;font-weight:700;color:#1d1d1f;">
          ${summary.passed ? `PASSED (Req: ${summary.passThreshold}%)` : `RETRY (Req: ${summary.passThreshold}%)`}
        </div>
      </div>
    </div>

    <div class="grid5">
      <div class="pillar"><div style="font-size:11px;color:#6e6e73;">Technical Depth</div><div style="font-size:16px;font-weight:800;margin-top:4px;">${summary.pillars.technicalDepth}/30</div></div>
      <div class="pillar"><div style="font-size:11px;color:#6e6e73;">STAR Structure</div><div style="font-size:16px;font-weight:800;margin-top:4px;">${summary.pillars.starStructure}/20</div></div>
      <div class="pillar"><div style="font-size:11px;color:#6e6e73;">Resume Grounding</div><div style="font-size:16px;font-weight:800;margin-top:4px;">${summary.pillars.resumeGrounding}/20</div></div>
      <div class="pillar"><div style="font-size:11px;color:#6e6e73;">Clarity &amp; Pace</div><div style="font-size:16px;font-weight:800;margin-top:4px;">${summary.pillars.communicationClarity}/15</div></div>
      <div class="pillar"><div style="font-size:11px;color:#6e6e73;">Edge Cases &amp; Prod</div><div style="font-size:16px;font-weight:800;margin-top:4px;">${summary.pillars.productionReadiness}/15</div></div>
    </div>

    <h3 style="font-size:14px;margin:18px 0 10px;">Turn-by-Turn Question &amp; Rubric Transcript</h3>
    ${turnsHtml}
  </div>
</body>
</html>`;

      printWin.document.open();
      printWin.document.write(html);
      printWin.document.close();
    },
    [effectiveTrack, profile.full_name]
  );

  /* ------------------------------------------------------------------------ */
  /* VIEW 2: LIVE REAL-TIME AI INTERVIEW ROOM                                 */
  /* ------------------------------------------------------------------------ */
  if (viewMode === "room" && activeSession && currentQuestion) {
    const isLowTime = timeRemainingSec <= 20;
    const rubricRows = latestEvaluation
      ? [
          {
            label: "Technical Depth",
            score: latestEvaluation.pillars.technicalDepth,
            max: 30,
            barColor: "bg-indigo-600",
          },
          {
            label: "STAR Structure",
            score: latestEvaluation.pillars.starStructure,
            max: 20,
            barColor: "bg-violet-600",
          },
          {
            label: "Resume Grounding",
            score: latestEvaluation.pillars.resumeGrounding,
            max: 20,
            barColor: "bg-emerald-600",
          },
          {
            label: "Clarity & Pace",
            score: latestEvaluation.pillars.communicationClarity,
            max: 15,
            barColor: "bg-sky-600",
          },
          {
            label: "Edge Cases & Prod",
            score: latestEvaluation.pillars.productionReadiness,
            max: 15,
            barColor: "bg-amber-500",
          },
        ]
      : [];

    return (
      <div className="w-full min-w-0 max-w-full overflow-x-hidden space-y-4">
        {/* Top Live Status Bar */}
        <div className="bento-card rounded-3xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shrink-0 ${
                activeSession.level === 6
                  ? "bg-amber-50 text-amber-900 border border-amber-300"
                  : "bg-indigo-50 text-indigo-700 border border-indigo-200"
              }`}
            >
              {activeSession.level === 6 ? (
                <Trophy className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              )}
              <span>
                Level {activeSession.level} · Question{" "}
                {Math.min(
                  activeSession.totalQuestions,
                  currentQuestion.questionNumber
                )}{" "}
                of {activeSession.totalQuestions}
              </span>
            </span>

            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border shrink-0 ${
                isLowTime && !pendingAdvance
                  ? "bg-rose-50 text-rose-700 border-rose-200 animate-pulse"
                  : "bg-[#f5f5f7] text-[#1d1d1f] border-black/[0.08]"
              }`}
              title="Live Question Countdown Timer"
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                {formatCountdown(timeRemainingSec)}
                {timeRemainingSec === 0 && !pendingAdvance ? " · Time's Up" : ""}
              </span>
            </span>

            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium bg-[#f5f5f7] text-[#6e6e73] border border-black/[0.06] max-w-[240px] truncate">
              <Target className="w-3 h-3 text-indigo-600 shrink-0" />
              <span className="truncate">
                {activeSession.targetRole}
                {activeSession.targetCompany
                  ? ` · ${activeSession.targetCompany}`
                  : ""}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (voiceEnabled) {
                  stopSpeaking();
                  setVoiceEnabled(false);
                } else {
                  setVoiceEnabled(true);
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                voiceEnabled
                  ? "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                  : "bg-[#f5f5f7] text-[#6e6e73] border-black/10 hover:bg-black/[0.05]"
              }`}
            >
              {voiceEnabled ? (
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                🔊 Interviewer Voice {voiceEnabled ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleCameraMirror}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                cameraEnabled
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                  : "bg-[#f5f5f7] text-[#6e6e73] border-black/10 hover:bg-black/[0.05]"
              }`}
            >
              {cameraEnabled ? (
                <Camera className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CameraOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                📷 Camera Preview {cameraEnabled ? "ON" : "OFF"}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExitStage}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
            >
              <X className="w-3.5 h-3.5 shrink-0" />
              <span>Exit Stage</span>
            </button>
          </div>
        </div>

        {errorBanner && (
          <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="break-words">{errorBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorBanner("")}
              className="text-rose-700 font-semibold hover:underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main 2-Column Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start min-w-0">
          {/* Left / Main Column — AI Interviewer & Live Answer Studio */}
          <div className="lg:col-span-7 space-y-4 min-w-0">
            {/* AI Interviewer Card */}
            <div className="pastel-hero rounded-3xl p-5 space-y-3.5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative flex items-center justify-center w-12 h-12 rounded-2xl bg-white border border-indigo-200 shadow-sm shrink-0">
                    {isSpeaking && (
                      <span className="absolute -inset-1 rounded-2xl border-2 border-indigo-500 animate-ping opacity-50 pointer-events-none" />
                    )}
                    <Sparkles
                      className={`w-5 h-5 ${
                        isSpeaking ? "text-indigo-600 animate-pulse" : "text-[#1d1d1f]"
                      }`}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold tracking-tight text-[#1d1d1f]">
                        AI Bar-Raiser Interviewer
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-indigo-700 border border-indigo-200/80">
                        {currentQuestion.category}
                      </span>
                      {isSpeaking && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                          ● Speaking Live
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#6e6e73] truncate mt-0.5">
                      {activeSession.stageTitle} · Pass Mark {activeSession.passThreshold}%
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => speakText(currentQuestion.prompt, true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white text-[#1d1d1f] border border-black/10 hover:border-indigo-300 hover:bg-indigo-50/60 transition shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>🔊 Replay Question</span>
                </button>
              </div>

              {currentQuestion.isFollowUp && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">
                  <Zap className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>⚡ Live Orchestrator Follow-Up Probe (Up to +18 Bonus Pts)</span>
                </div>
              )}

              <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-4 shadow-xs">
                <p className="text-sm sm:text-[15px] font-semibold leading-relaxed text-[#1d1d1f] break-words">
                  {currentQuestion.prompt}
                </p>
              </div>

              {currentQuestion.focusHints.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73] flex items-center gap-1.5">
                    <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Expected Focus Hints & Rubric Signals</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {currentQuestion.focusHints.slice(0, 7).map((hint, idx) => (
                      <span
                        key={`${hint}-${idx}`}
                        className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-medium bg-white/90 text-[#1d1d1f] border border-black/[0.08]"
                      >
                        {hint}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Candidate Live Answer Composer */}
            <div className="bento-card rounded-3xl p-5 space-y-3.5 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#1d1d1f]">
                    Your Live Answer Studio (Speak, Type, or Hybrid Edit)
                  </h3>
                  <p className="text-[11px] text-[#6e6e73]">
                    Ground your response in concrete projects, STAR actions, and measurable outcomes.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={Boolean(pendingAdvance) || submittingAnswer}
                    onClick={toggleLiveMicrophone}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                      isListening
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm animate-pulse"
                        : "bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100"
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 shrink-0" />
                        <span>⏹ Stop Mic (Listening Live…)</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5 shrink-0" />
                        <span>🎙️ Speak Answer (Live Mic)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(pendingAdvance) || submittingAnswer}
                    onClick={handleInsertStarterOutline}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#1d1d1f] border border-black/10 hover:border-indigo-300 hover:bg-indigo-50/40 transition cursor-pointer disabled:opacity-50"
                  >
                    <span>💡 Insert Structured Starter Outline</span>
                  </button>
                </div>
              </div>

              {(!micSupported || micNotice) && (
                <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-3.5 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>
                    {micNotice ||
                      "Browser SpeechRecognition is unavailable in this browser; type or edit your hybrid response directly below."}
                  </span>
                </div>
              )}

              {timeRemainingSec === 0 && !pendingAdvance && (
                <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-900">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                    <span className="font-semibold">
                      Time&apos;s up for this question! You can still finish typing and submit your answer, or skip to the next question.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {answerText.trim() ? (
                      <button
                        type="button"
                        disabled={submittingAnswer}
                        onClick={handleSubmitAnswer}
                        className="px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Submit Now
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submittingAnswer}
                        onClick={handleSkipQuestion}
                        className="px-3 py-1 rounded-full bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Skip Question
                      </button>
                    )}
                  </div>
                </div>
              )}

              {interimSpeech && (
                <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 px-3.5 py-2 text-xs text-indigo-900 italic">
                  🎙️ Hearing: &ldquo;{interimSpeech}…&rdquo;
                </div>
              )}

              <textarea
                rows={7}
                value={answerText}
                disabled={Boolean(pendingAdvance) || submittingAnswer}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Speak using Live Mic or type your structured technical + STAR response here..."
                className="editorial-input rounded-2xl p-4 text-sm leading-relaxed w-full min-w-0 resize-y disabled:opacity-65"
              />

              {/* Live Real-Time Coaching Meter */}
              <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.07] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                    Live Real-Time Coaching Meter
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                      liveCoaching.wordCount >= 45
                        ? "bg-emerald-100 text-emerald-800"
                        : liveCoaching.wordCount >= 20
                        ? "bg-amber-100 text-amber-800"
                        : "bg-white text-[#6e6e73] border border-black/10"
                    }`}
                  >
                    {liveCoaching.wordCount} Words{" "}
                    {liveCoaching.wordCount >= 45
                      ? "· Ideal Depth ✓"
                      : "· Aim for 45–150+ words"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      liveCoaching.hasSituation
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-white text-[#6e6e73] border-black/[0.08]"
                    }`}
                  >
                    Situation {liveCoaching.hasSituation ? "✓" : "○"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      liveCoaching.hasAction
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-white text-[#6e6e73] border-black/[0.08]"
                    }`}
                  >
                    Action {liveCoaching.hasAction ? "✓" : "○"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      liveCoaching.hasResult
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-white text-[#6e6e73] border-black/[0.08]"
                    }`}
                  >
                    Result/Metric {liveCoaching.hasResult ? "✓" : "○"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      liveCoaching.matchedKeywords.length > 0
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-white text-[#6e6e73] border-black/[0.08]"
                    }`}
                  >
                    Tech Keywords: {liveCoaching.matchedKeywords.length}
                    {liveCoaching.matchedKeywords.length > 0
                      ? ` (${liveCoaching.matchedKeywords.slice(0, 3).join(", ")})`
                      : ""}
                  </span>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                {!pendingAdvance ? (
                  <>
                    <button
                      type="button"
                      disabled={submittingAnswer}
                      onClick={handleSkipQuestion}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#6e6e73] border border-black/10 hover:text-[#1d1d1f] hover:bg-black/[0.06] transition cursor-pointer disabled:opacity-50"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      <span>Skip Question</span>
                    </button>

                    <button
                      type="button"
                      disabled={submittingAnswer || !answerText.trim()}
                      onClick={handleSubmitAnswer}
                      className="btn-indigo inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      <span>
                        {submittingAnswer
                          ? "Evaluating 5-Pillar Rubric…"
                          : "Submit Answer to Interviewer →"}
                      </span>
                    </button>
                  </>
                ) : (
                  <div className="w-full flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-emerald-50/90 border border-emerald-200 px-4 py-2.5">
                    <span className="text-xs font-semibold text-emerald-900">
                      ✓ Answer evaluated ({latestEvaluation?.totalScore ?? 0}/100)! Review your 5-pillar coaching on the right.
                    </span>
                    <button
                      type="button"
                      onClick={handleContinueAdvance}
                      className="btn-editorial inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer"
                    >
                      <span>
                        {pendingAdvance.kind === "complete_stage"
                          ? "View Stage Scorecard & Unlock Summary →"
                          : pendingAdvance.followUpTriggered
                          ? "⚡ Answer Follow-Up Probe →"
                          : "Continue to Next Question →"}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column — Optional Local Camera Mirror + Turn-by-Turn 5-Pillar Rubric Feedback */}
          <div className="lg:col-span-5 space-y-4 min-w-0">
            {/* Optional Local Camera Mirror */}
            {(cameraEnabled || cameraError) && (
              <div className="bento-card rounded-3xl p-4 space-y-2.5 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-bold text-[#1d1d1f]">
                      Local Self-View Camera Mirror (100% On-Device)
                    </span>
                  </div>
                  {cameraEnabled && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      ● Private Local Stream
                    </span>
                  )}
                </div>

                {cameraError ? (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                    {cameraError}
                  </div>
                ) : (
                  <div className="rounded-2xl overflow-hidden bg-[#f5f5f7] border border-black/[0.08] aspect-video flex items-center justify-center">
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover scale-x-[-1]"
                    />
                  </div>
                )}
              </div>
            )}

            {/* Turn-by-Turn 5-Pillar Rubric Feedback Card */}
            <div className="bento-card rounded-3xl p-5 space-y-4 min-w-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#1d1d1f]">
                    5-Pillar Deterministic Rubric Feedback
                  </h3>
                  <p className="text-[11px] text-[#6e6e73]">
                    Instant zero-API scoring across technical depth, STAR structure & production rigor.
                  </p>
                </div>
                {latestEvaluation && (
                  <MatchRing score={latestEvaluation.totalScore} size={52} />
                )}
              </div>

              {!latestEvaluation ? (
                <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] p-4 space-y-3">
                  <p className="text-xs text-[#6e6e73] leading-relaxed">
                    Submit your answer to unlock instant turn-by-turn evaluation across all 5 hiring bar-raiser pillars:
                  </p>
                  <div className="space-y-2 text-xs">
                    {[
                      ["Technical Depth", "/30"],
                      ["STAR Structure", "/20"],
                      ["Resume Grounding", "/20"],
                      ["Clarity & Pace", "/15"],
                      ["Edge Cases & Prod", "/15"],
                    ].map(([name, cap]) => (
                      <div
                        key={name}
                        className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-white border border-black/[0.05]"
                      >
                        <span className="font-semibold text-[#1d1d1f]">{name}</span>
                        <span className="font-bold text-[#6e6e73]">{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* 5 Deterministic Rubric Bars */}
                  <div className="space-y-2.5">
                    {rubricRows.map((row) => {
                      const pct = Math.max(
                        0,
                        Math.min(100, Math.round((row.score / row.max) * 100))
                      );
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#1d1d1f]">
                              {row.label}
                            </span>
                            <span className="font-bold tabular-nums text-[#1d1d1f]">
                              {row.score} / {row.max}
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-[#f5f5f7] overflow-hidden border border-black/[0.05]">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${row.barColor}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Interviewer Spoken Feedback */}
                  <div className="rounded-2xl bg-indigo-50/75 border border-indigo-200/80 p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                        Interviewer Spoken Feedback
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          speakText(latestEvaluation.spokenFeedback, true)
                        }
                        className="text-[11px] font-semibold text-indigo-700 hover:underline cursor-pointer"
                      >
                        🔊 Replay
                      </button>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1d1d1f] break-words">
                      {latestEvaluation.spokenFeedback}
                    </p>
                  </div>

                  {/* Matched Concepts */}
                  {latestEvaluation.matchedConcepts.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        ✓ Matched Concepts & Signals
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {latestEvaluation.matchedConcepts.map((concept, idx) => (
                          <span
                            key={`${concept}-${idx}`}
                            className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                          >
                            ✓ {concept}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Improvement Coaching */}
                  {latestEvaluation.improvementTips.length > 0 && (
                    <div className="rounded-2xl bg-amber-50/75 border border-amber-200/80 p-3.5 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
                        Improvement Coaching
                      </div>
                      <ul className="space-y-1 text-xs text-[#1d1d1f] list-disc pl-4">
                        {latestEvaluation.improvementTips.map((tip, idx) => (
                          <li key={idx} className="leading-relaxed break-words">
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Expandable 10/10 Model Reference Answer */}
                  {latestEvaluation.modelAnswer && (
                    <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.08] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setShowModelAnswer((v) => !v)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#1d1d1f] hover:bg-black/[0.03] transition cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                          <span>10/10 Model Reference Answer</span>
                        </span>
                        {showModelAnswer ? (
                          <ChevronUp className="w-4 h-4 text-[#6e6e73]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#6e6e73]" />
                        )}
                      </button>
                      {showModelAnswer && (
                        <div className="px-3.5 pb-3.5 pt-1 text-xs leading-relaxed text-[#1d1d1f] whitespace-pre-wrap break-words border-t border-black/[0.06] bg-white">
                          {latestEvaluation.modelAnswer}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Continue to Next Question CTA */}
                  {pendingAdvance && (
                    <button
                      type="button"
                      onClick={handleContinueAdvance}
                      className="btn-indigo w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      <span>
                        {pendingAdvance.kind === "complete_stage"
                          ? "Continue to Stage Scorecard & Unlock Summary →"
                          : pendingAdvance.followUpTriggered
                          ? "⚡ Continue to Follow-Up Probe →"
                          : "Continue to Next Question →"}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* VIEW 3: STAGE COMPLETE & LEVEL UNLOCK SUMMARY VIEW                       */
  /* ------------------------------------------------------------------------ */
  if (viewMode === "summary" && completedSummary) {
    const nextLevel =
      completedSummary.passed && completedSummary.level < 6
        ? completedSummary.level + 1
        : null;
    const isProCertifiedWin =
      completedSummary.passed && completedSummary.level === 6;

    const summaryPillars = [
      {
        label: "Technical Depth",
        score: completedSummary.pillars.technicalDepth,
        max: 30,
      },
      {
        label: "STAR Structure",
        score: completedSummary.pillars.starStructure,
        max: 20,
      },
      {
        label: "Resume Grounding",
        score: completedSummary.pillars.resumeGrounding,
        max: 20,
      },
      {
        label: "Clarity & Pace",
        score: completedSummary.pillars.communicationClarity,
        max: 15,
      },
      {
        label: "Edge Cases & Prod",
        score: completedSummary.pillars.productionReadiness,
        max: 15,
      },
    ];

    return (
      <div className="w-full min-w-0 max-w-full overflow-x-hidden space-y-5">
        {/* Celebratory Scorecard Hero */}
        <div
          className={`pastel-hero rounded-3xl p-6 sm:p-7 space-y-5 min-w-0 ${
            isProCertifiedWin ? "ring-2 ring-amber-400/80" : ""
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-extrabold border ${
                    completedSummary.passed
                      ? isProCertifiedWin
                        ? "bg-amber-100 text-amber-900 border-amber-300"
                        : "bg-emerald-100 text-emerald-900 border-emerald-300"
                      : "bg-amber-50 text-amber-900 border-amber-200"
                  }`}
                >
                  {isProCertifiedWin
                    ? "🏆 PASSED — LEVEL 6 PRO CERTIFIED! 🎉"
                    : completedSummary.passed
                    ? `PASSED — Level ${completedSummary.level + 1} Unlocked! 🎉`
                    : `Almost There — Retry Level ${completedSummary.level}`}
                </span>

                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-white/90 text-[#1d1d1f] border border-black/[0.08]">
                  Pass Threshold: {completedSummary.passThreshold}%
                </span>
              </div>

              <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1d1d1f] break-words">
                {completedSummary.stageTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#6e6e73]">
                Tailored for{" "}
                <strong className="text-[#1d1d1f]">
                  {completedSummary.targetRole}
                </strong>
                {completedSummary.targetCompany
                  ? ` at ${completedSummary.targetCompany}`
                  : ""}{" "}
                ·{" "}
                {completedSummary.passed
                  ? isProCertifiedWin
                    ? "You cleared our highest Principal Bar-Raiser Gauntlet!"
                    : `Stage cleared! Level ${completedSummary.level + 1} is now unlocked on your roadmap.`
                  : `Score ${completedSummary.passThreshold}%+ to unlock the next interview stage.`}
              </p>
            </div>

            <div className="flex items-center gap-4 bg-white/95 border border-black/[0.07] rounded-3xl px-5 py-4 shrink-0 self-start md:self-center shadow-xs">
              <MatchRing score={completedSummary.overallScore} size={74} />
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#6e6e73]">
                  Overall Score
                </div>
                <div className="text-2xl font-extrabold text-[#1d1d1f]">
                  {completedSummary.overallScore}%
                </div>
                <div className="text-[11px] font-semibold text-emerald-700">
                  {completedSummary.turns.length} Interview Turn
                  {completedSummary.turns.length === 1 ? "" : "s"} Evaluated
                </div>
              </div>
            </div>
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            {nextLevel ? (
              <button
                type="button"
                onClick={() => handleStartStage(nextLevel)}
                disabled={startingLevel !== null}
                className="btn-indigo inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                <span>
                  {startingLevel === nextLevel
                    ? `Launching Level ${nextLevel}…`
                    : `🚀 Start Level ${nextLevel} Now`}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleStartStage(completedSummary.level)}
                disabled={startingLevel !== null}
                className="btn-indigo inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                <span>
                  {completedSummary.passed
                    ? "🎙️ Replay PRO Gauntlet"
                    : `🔁 Retry Level ${completedSummary.level} Now`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handlePrintScorecard(completedSummary)}
              className="btn-editorial inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>
                🖨️ Print Interview Readiness Scorecard
                {completedSummary.level === 6 && completedSummary.passed
                  ? " / PRO Certificate"
                  : ""}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setViewMode("roadmap");
                void fetchRoadmap(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold bg-white text-[#1d1d1f] border border-black/10 hover:bg-[#f5f5f7] transition cursor-pointer"
            >
              <span>← Back to 6-Stage Roadmap</span>
            </button>
          </div>
        </div>

        {/* Full 5-Pillar Breakdown */}
        <div className="bento-card rounded-3xl p-5 space-y-3.5 min-w-0">
          <h3 className="text-sm font-bold text-[#1d1d1f]">
            Stage 5-Pillar Rubric Breakdown
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {summaryPillars.map((p) => {
              const pct = Math.max(
                0,
                Math.min(100, Math.round((p.score / p.max) * 100))
              );
              return (
                <div
                  key={p.label}
                  className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] p-3.5 space-y-2"
                >
                  <div className="text-xs font-semibold text-[#6e6e73]">
                    {p.label}
                  </div>
                  <div className="text-lg font-extrabold text-[#1d1d1f] tabular-nums">
                    {p.score} <span className="text-xs text-[#6e6e73]">/ {p.max}</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white overflow-hidden">
                    <div
                      className="h-full rounded-full bg-indigo-600"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Per-Question Review */}
        {completedSummary.turns.length > 0 && (
          <div className="bento-card rounded-3xl p-5 space-y-3 min-w-0">
            <h3 className="text-sm font-bold text-[#1d1d1f]">
              Turn-by-Turn Question & Answer Review ({completedSummary.turns.length})
            </h3>
            <div className="space-y-2.5">
              {completedSummary.turns.map((turn, idx) => {
                const isOpen = expandedReviewIdx === idx;
                return (
                  <div
                    key={`${turn.questionNumber}-${idx}`}
                    className="rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/60 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedReviewIdx(isOpen ? null : idx)
                      }
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-black/[0.02] transition cursor-pointer"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-indigo-700">
                            {turn.isFollowUp
                              ? "⚡ Follow-Up Probe"
                              : `Q${turn.questionNumber}`}{" "}
                            · {turn.category}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-[#1d1d1f] truncate">
                          {turn.prompt}
                        </p>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-white text-[#1d1d1f] border border-black/10">
                          {turn.evaluation.totalScore}/100
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-[#6e6e73]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#6e6e73]" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 bg-white border-t border-black/[0.06] space-y-3 text-xs">
                        <div>
                          <div className="font-bold text-[#6e6e73] mb-1">
                            Prompt:
                          </div>
                          <p className="text-[#1d1d1f] font-medium leading-relaxed">
                            {turn.prompt}
                          </p>
                        </div>
                        <div>
                          <div className="font-bold text-[#6e6e73] mb-1">
                            Your Submitted Answer:
                          </div>
                          <div className="rounded-xl bg-[#f5f5f7] p-3 whitespace-pre-wrap break-words text-[#1d1d1f] leading-relaxed">
                            {turn.answerText}
                          </div>
                        </div>
                        <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/70 p-3">
                          <span className="font-bold text-indigo-900">
                            Interviewer Feedback:{" "}
                          </span>
                          <span className="text-[#1d1d1f]">
                            {turn.evaluation.spokenFeedback}
                          </span>
                        </div>
                        {turn.evaluation.modelAnswer && (
                          <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/80 p-3 space-y-1">
                            <div className="font-bold text-emerald-900">
                              10/10 Reference Model Answer:
                            </div>
                            <p className="whitespace-pre-wrap break-words text-[#1d1d1f] leading-relaxed">
                              {turn.evaluation.modelAnswer}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* VIEW 1 (DEFAULT): STAGE ROADMAP DASHBOARD (LEVELS 1 → 5 + 🏆 LEVEL 6 PRO)*/
  /* ------------------------------------------------------------------------ */
  return (
    <div className="w-full min-w-0 max-w-full overflow-x-hidden space-y-5">
      {/* .pastel-hero Header */}
      <div className="pastel-hero rounded-3xl p-5 sm:p-6 space-y-4 min-w-0">
        {/* Top Badges Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                effectiveTrack === "working_professional"
                  ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
              }`}
            >
              {effectiveTrack === "working_professional" ? (
                <>
                  <Briefcase className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                  <span>💼 Working Professional Lateral Track</span>
                </>
              ) : (
                <>
                  <GraduationCap className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>🎓 Passout Student Interview Track</span>
                </>
              )}
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/90 text-[#1d1d1f] border border-black/[0.08]">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span>100% Self-Contained AI Interviewer · Zero API Keys Needed</span>
            </span>
          </div>

          <button
            type="button"
            disabled={loadingRoadmap}
            onClick={() => void fetchRoadmap()}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/90 text-[#1d1d1f] border border-black/10 hover:bg-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <RotateCcw className={`w-3 h-3 ${loadingRoadmap ? "animate-spin" : ""}`} />
            <span>{loadingRoadmap ? "Refreshing..." : "Refresh Progress"}</span>
          </button>
        </div>

        {/* Title & Subtitle */}
        <div className="space-y-1 min-w-0">
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#1d1d1f]">
            6-Stage Live AI Interview Simulator &amp; Bar-Raiser Arena
          </h2>
          <p className="text-xs sm:text-sm text-[#6e6e73] max-w-3xl leading-relaxed">
            Practice real-time voice &amp; hybrid interviews grounded in{" "}
            <strong className="text-[#1d1d1f]">
              {profile.full_name || "your"}
            </strong>
            &apos;s verified skills (
            {(profile.skills || []).slice(0, 4).join(", ") || "Full-Stack & Cloud"}
            ). Clear each stage to unlock the next — culminating in{" "}
            <strong className="text-[#1d1d1f]">🏆 Level 6 PRO Certification</strong>.
          </p>
        </div>

        {/* Readiness KPI Pills */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 min-w-0">
          <div className="rounded-2xl bg-white/90 border border-black/[0.07] px-3.5 py-2.5 min-w-0">
            <div className="text-[11px] font-semibold text-[#6e6e73] truncate">
              Highest Level Unlocked
            </div>
            <div className="text-base font-extrabold text-[#1d1d1f] mt-0.5">
              Lv.{stats.highestUnlockedLevel}/6
            </div>
          </div>

          <div className="rounded-2xl bg-white/90 border border-black/[0.07] px-3.5 py-2.5 min-w-0">
            <div className="text-[11px] font-semibold text-[#6e6e73] truncate">
              Stages Cleared
            </div>
            <div className="text-base font-extrabold text-[#1d1d1f] mt-0.5">
              {stats.levelsCompleted} / 6 Stages
            </div>
          </div>

          <div className="rounded-2xl bg-white/90 border border-black/[0.07] px-3.5 py-2.5 min-w-0">
            <div className="text-[11px] font-semibold text-[#6e6e73] truncate">
              Avg Rubric Score
            </div>
            <div className="text-base font-extrabold text-indigo-700 mt-0.5">
              {stats.averageScore > 0 ? `${stats.averageScore}%` : "Ready"}
            </div>
          </div>

          <div className="rounded-2xl bg-white/90 border border-amber-200/90 px-3.5 py-2.5 min-w-0">
            <div className="text-[11px] font-semibold text-[#6e6e73] truncate">
              🏆 PRO Status
            </div>
            <div className="text-sm font-extrabold text-amber-800 mt-0.5 truncate">
              {stats.proCertified
                ? "🏆 PRO Certified"
                : stats.highestUnlockedLevel >= 6
                ? "🔓 Gauntlet Ready"
                : `Unlock via Lv.1–5`}
            </div>
          </div>
        </div>

        {/* Clamped Target Job / Role Selector + Custom Role Inputs */}
        <div className="rounded-2xl bg-white/95 border border-black/[0.07] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end min-w-0">
          <div className="md:col-span-6 min-w-0 space-y-1">
            <label className="block text-[11px] font-bold text-[#1d1d1f] truncate">
              Target Job / Role Context (Tailors Questions to Resume + JD)
            </label>
            <select
              value={selectedTargetValue}
              onChange={(e) => setSelectedTargetValue(e.target.value)}
              className="editorial-input w-full max-w-full min-w-0 truncate rounded-xl px-3 py-2 text-xs font-semibold"
            >
              {targetOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 min-w-0 space-y-1">
            <label className="block text-[11px] font-bold text-[#6e6e73] truncate">
              Custom Target Role (Optional)
            </label>
            <input
              type="text"
              value={customRole}
              onChange={(e) => setCustomRole(e.target.value)}
              placeholder="e.g. Senior Salesforce Dev"
              className="editorial-input w-full max-w-full min-w-0 rounded-xl px-3 py-2 text-xs"
            />
          </div>

          <div className="md:col-span-3 min-w-0 space-y-1">
            <label className="block text-[11px] font-bold text-[#6e6e73] truncate">
              Target Company (Optional)
            </label>
            <input
              type="text"
              value={customCompany}
              onChange={(e) => setCustomCompany(e.target.value)}
              placeholder="e.g. Stripe / Salesforce"
              className="editorial-input w-full max-w-full min-w-0 rounded-xl px-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {errorBanner && (
        <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-800">
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="break-words">{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner("")}
            className="font-semibold text-rose-700 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Active Resumable Session Strip */}
      {resumableSession && (
        <div className="bento-card rounded-2xl p-4 border-indigo-200 bg-indigo-50/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-600 text-white shrink-0">
              <Play className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#1d1d1f] truncate">
                Active Session In Progress: {resumableSession.session.stageTitle}
              </div>
              <div className="text-[11px] text-[#6e6e73] truncate">
                Currently on Question {resumableSession.question.questionNumber} of{" "}
                {resumableSession.session.totalQuestions} ·{" "}
                {resumableSession.session.targetRole}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResumeActiveSession}
            className="btn-indigo inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer shrink-0"
          >
            <span>Resume Live Session →</span>
          </button>
        </div>
      )}

      {/* 6-Stage Progressive Bento Grid */}
      {loadingRoadmap && recentSessions.length === 0 && stages.every((s) => !s.completed && s.bestScore === 0) ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={`stage-skeleton-${idx}`}
              className="bento-card rounded-3xl p-5 space-y-4 animate-pulse"
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="space-y-2 flex-1">
                  <div className="h-5 w-24 bg-black/[0.06] rounded-full" />
                  <div className="h-4 w-3/4 bg-black/[0.08] rounded-md" />
                </div>
                <div className="w-11 h-11 rounded-2xl bg-black/[0.06]" />
              </div>
              <div className="h-12 w-full bg-black/[0.05] rounded-xl" />
              <div className="h-9 w-full bg-black/[0.08] rounded-full" />
            </div>
          ))}
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 min-w-0">
        {stages.map((stage) => {
          const isPro = stage.isProLevel || stage.level === 6;
          const isLaunching = startingLevel === stage.level;

          return (
            <div
              key={stage.level}
              className={`bento-card rounded-3xl p-5 flex flex-col justify-between gap-4 min-w-0 ${
                stage.unlocked ? "bento-card-hover" : "opacity-85"
              } ${
                isPro
                  ? "border-2 border-amber-300/90 bg-gradient-to-br from-amber-50/55 via-white to-indigo-50/55 ring-1 ring-indigo-500/10"
                  : ""
              }`}
            >
              <div className="space-y-3 min-w-0">
                {/* Card Header: Stage Pill + Best Score Ring */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                          isPro
                            ? "bg-amber-100 text-amber-900 border border-amber-300"
                            : stage.completed
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : stage.unlocked
                            ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            : "bg-[#f5f5f7] text-[#6e6e73] border border-black/10"
                        }`}
                      >
                        {isPro ? "🏆 PRO BAR-RAISER" : `STAGE ${stage.level}`}
                      </span>

                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#f5f5f7] text-[#6e6e73] border border-black/[0.06]">
                        Pass {stage.passThreshold}%
                      </span>
                    </div>

                    <h3 className="text-sm sm:text-[15px] font-extrabold text-[#1d1d1f] leading-snug break-words">
                      {stage.title}
                    </h3>
                  </div>

                  {stage.bestScore > 0 ? (
                    <MatchRing score={stage.bestScore} size={46} />
                  ) : (
                    <div className="w-11 h-11 rounded-2xl bg-[#f5f5f7] border border-black/[0.07] flex items-center justify-center shrink-0">
                      {stage.unlocked ? (
                        isPro ? (
                          <Trophy className="w-4 h-4 text-amber-600" />
                        ) : (
                          <Mic className="w-4 h-4 text-indigo-600" />
                        )
                      ) : (
                        <Lock className="w-4 h-4 text-[#6e6e73]" />
                      )}
                    </div>
                  )}
                </div>

                <p className="text-xs text-[#6e6e73] leading-relaxed break-words">
                  {stage.description}
                </p>

                {/* Stage Meta Chips */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] font-semibold border border-black/[0.06]">
                    {stage.questionCount} Questions
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#1d1d1f] font-semibold border border-black/[0.06]">
                    {stage.timerSec}s / Q
                  </span>
                  <span className="px-2.5 py-1 rounded-full bg-[#f5f5f7] text-[#6e6e73] font-medium border border-black/[0.06]">
                    {stage.attempts} Attempt{stage.attempts === 1 ? "" : "s"}
                  </span>
                </div>
              </div>

              {/* Lock/Unlock State + CTA */}
              <div className="space-y-2.5 pt-2 border-t border-black/[0.06]">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  {stage.completed ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {isPro
                          ? "🏆 Cleared · PRO Certified"
                          : "✓ Cleared · Next Stage Unlocked"}
                      </span>
                    </span>
                  ) : stage.unlocked ? (
                    <span className="inline-flex items-center gap-1 font-bold text-indigo-700">
                      <Unlock className="w-3.5 h-3.5 shrink-0" />
                      <span>🔓 Ready to Start</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#6e6e73]">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>🔒 Clear Level {stage.level - 1} to Unlock</span>
                    </span>
                  )}

                  {stage.bestScore > 0 && (
                    <span className="font-bold text-[#1d1d1f]">
                      Best: {stage.bestScore}%
                    </span>
                  )}
                </div>

                {stage.unlocked ? (
                  <button
                    type="button"
                    disabled={startingLevel !== null || loadingRoadmap}
                    onClick={() => handleStartStage(stage.level)}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition cursor-pointer disabled:opacity-55 ${
                      isPro
                        ? "btn-editorial"
                        : stage.completed
                        ? "bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                        : "btn-indigo"
                    }`}
                  >
                    <span>
                      {isLaunching
                        ? `Starting Stage ${stage.level}…`
                        : "🎙️ Start Live Interview"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full text-xs font-semibold bg-[#f5f5f7] text-[#6e6e73] border border-black/[0.08] cursor-not-allowed"
                  >
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Pass Level {stage.level - 1} to Unlock</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Recent Interview Sessions History Strip */}
      <div className="bento-card rounded-3xl p-5 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-indigo-600" />
            <h3 className="text-sm font-bold text-[#1d1d1f]">
              Recent Live Interview Sessions
            </h3>
          </div>
          <span className="text-[11px] text-[#6e6e73]">
            {recentSessions.length === 0
              ? "Start Level 1 above to record your first rubric scorecard"
              : `Showing ${recentSessions.length} recent session${
                  recentSessions.length === 1 ? "" : "s"
                }`}
          </span>
        </div>

        {recentSessions.length === 0 ? (
          <div className="rounded-2xl bg-[#f5f5f7] border border-black/[0.06] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6e6e73]">
            <span>
              No completed live sessions yet. Launch{" "}
              <strong className="text-[#1d1d1f]">
                Stage 1: Elevator Pitch, Resume &amp; Core Foundations
              </strong>{" "}
              to benchmark your speaking &amp; technical depth!
            </span>
            <button
              type="button"
              onClick={() => handleStartStage(1)}
              disabled={startingLevel !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-white text-indigo-700 border border-indigo-200 hover:bg-indigo-50 transition cursor-pointer disabled:opacity-60"
            >
              <span>{startingLevel === 1 ? "Launching Level 1..." : "🎙️ Launch Level 1"}</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
            {recentSessions.map((sess, idx) => (
              <div
                key={`${sess.id}-${sess.level}-${idx}`}
                className="rounded-2xl bg-[#f5f5f7]/80 border border-black/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3 min-w-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-white text-[#1d1d1f] border border-black/10 shrink-0">
                      Lv.{sess.level}
                    </span>
                    <span className="text-xs font-bold text-[#1d1d1f] truncate">
                      {sess.stageTitle}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#6e6e73] truncate">
                    {sess.targetRole}
                    {sess.targetCompany ? ` · ${sess.targetCompany}` : ""}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      sess.passed
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : sess.status === "in_progress"
                        ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                        : "bg-amber-50 text-amber-800 border-amber-200"
                    }`}
                  >
                    {sess.status === "in_progress"
                      ? "In Progress"
                      : `${sess.overallScore}% · ${sess.passed ? "Passed" : "Retry"}`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
