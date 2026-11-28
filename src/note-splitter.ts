/**
 * Stage 3 Explicit-Subject Text Note Splitter (After-School & Tutoring).
 *
 * Safety invariants:
 * - Splits ONLY on explicit subject words (语文/数学/英语; plus 物理/化学/科学 in tutoring).
 * - Clauses without an explicit subject word, or clauses mixing multiple subjects
 *   in one indivisible phrase, stay untouched in `ambiguousClauses` for teacher review.
 * - Never guesses "已完成" when no explicit status wording is present.
 * - Produces previewable candidates (`subject + rawClause + candidateFields`) that are
 *   only written after explicit teacher confirmation.
 */

import type { Observation } from "./domain";
import type { HomeworkStatus } from "./subject-record";
import type {
  MasteryLevel,
  TutoringLesson,
  TutoringSubjectEntry,
} from "./tutoring/domain";
import { blankSubjectEntry, TUTORING_SUBJECTS } from "./tutoring/domain";
import { appendVoiceTranscript } from "./voice-input";

export type AfterSchoolSubjectId = "chinese" | "math" | "english";

export interface AfterSchoolSplitCandidate {
  id: string;
  subjectId: AfterSchoolSubjectId;
  subjectName: "语文" | "数学" | "英语";
  rawClause: string;
  candidateStatus?: HomeworkStatus;
  candidateNote: string;
}

export interface AfterSchoolSplitResult {
  candidates: AfterSchoolSplitCandidate[];
  ambiguousClauses: string[];
}

export interface TutoringSplitCandidate {
  id: string;
  subject: string;
  rawClause: string;
  candidateTopic?: string;
  candidateMastery?: MasteryLevel;
  candidateDetail: string;
}

export interface TutoringSplitResult {
  candidates: TutoringSplitCandidate[];
  ambiguousClauses: string[];
}

const AFTER_SCHOOL_SUBJECTS: readonly {
  id: AfterSchoolSubjectId;
  name: "语文" | "数学" | "英语";
}[] = [
  { id: "chinese", name: "语文" },
  { id: "math", name: "数学" },
  { id: "english", name: "英语" },
];

/**
 * Splits a free-text note into clauses by sentence punctuation and by explicit
 * subject boundaries after commas (e.g. "语文写完了，数学第3题订正了").
 */
function segmentExplicitClauses(
  rawText: string,
  subjectNames: readonly string[],
): string[] {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const subjPattern = subjectNames.join("|");
  // Break at sentence boundaries first
  const rough = normalized
    .split(/[。！？!?;；\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const clauses: string[] = [];
  const commaSubjectBreak = new RegExp(`[，,]\\s*(?=(?:${subjPattern}))`, "g");
  for (const part of rough) {
    const subParts = part
      .split(commaSubjectBreak)
      .map((s) => s.trim())
      .filter(Boolean);
    clauses.push(...subParts);
  }
  return clauses;
}

function detectExplicitHomeworkStatus(clause: string): HomeworkStatus | undefined {
  if (/没有布置|没布置|无(?:该科|本学科)?作业|没留作业/.test(clause)) {
    return "没有布置该学科作业";
  }
  if (/留在学校|放(?:在)?学校|落(?:在)?学校/.test(clause)) {
    return "作业留在学校";
  }
  if (/学校已上交|校内已交|在学校交了|已在学校交|已经交给老师/.test(clause)) {
    return "作业在学校已上交";
  }
  if (/未完成|没(?:有)?写完|还没(?:有)?(?:完成|写完)|尚未完成/.test(clause)) {
    return "未完成";
  }
  if (/基本完成|大部分(?:已完成|写完|做完|完成)/.test(clause)) {
    return "基本完成";
  }
  if (/已完成|全部完成|都(?:写完|做完|完成)了|作业(?:写完|做完)了/.test(clause)) {
    return "已完成";
  }
  return undefined;
}

function stripPureStatusPhrase(
  clause: string,
  subjectName: string,
  detectedStatus?: HomeworkStatus,
): string {
  let cleaned = clause
    .replace(new RegExp(`^${subjectName}[方面：:，,\\s]*`), "")
    .trim();
  if (!detectedStatus) return cleaned || clause;

  // If the clause only states the homework status without extra specifics, keep note empty
  // so we don't duplicate "作业已完成" into learningNote.
  const withoutStatus = cleaned
    .replace(
      /(?:今天|今日)?(?:的)?(?:作业)?(?:没有布置该学科作业|没有布置|没布置|无作业|作业留在学校|留在学校|作业在学校已上交|在学校已上交|校内已交|未完成|没写完|还没写完|还没完成|基本完成|大部分完成|大部分写完|已完成|全部完成|都写完了|都做完了|都完成了|写完了|做完了)[，,。！？!\s]*/g,
      "",
    )
    .trim();
  if (!withoutStatus) return "";
  return cleaned;
}

/**
 * Splits an after-school quick note strictly by explicit subject words (语文/数学/英语).
 * Ambiguous clauses stay untouched in `ambiguousClauses`.
 */
export function splitAfterSchoolNote(rawText: string): AfterSchoolSplitResult {
  const names = AFTER_SCHOOL_SUBJECTS.map((s) => s.name);
  const clauses = segmentExplicitClauses(rawText, names);
  const candidates: AfterSchoolSplitCandidate[] = [];
  const ambiguousClauses: string[] = [];

  clauses.forEach((clause, idx) => {
    const matched = AFTER_SCHOOL_SUBJECTS.filter((s) => clause.includes(s.name));
    if (matched.length !== 1) {
      ambiguousClauses.push(clause);
      return;
    }
    const target = matched[0];
    const candidateStatus = detectExplicitHomeworkStatus(clause);
    const candidateNote = stripPureStatusPhrase(
      clause,
      target.name,
      candidateStatus,
    );
    candidates.push({
      id: `as-split-${idx}-${target.id}`,
      subjectId: target.id,
      subjectName: target.name,
      rawClause: clause,
      ...(candidateStatus ? { candidateStatus } : {}),
      candidateNote,
    });
  });

  return { candidates, ambiguousClauses };
}

/**
 * Applies teacher-confirmed split candidates into an after-school Observation.
 * Preserves existing manual subject notes (appending instead of overwriting) and
 * keeps ambiguous/unselected clauses in `record.event`.
 */
export function applyAfterSchoolSplit(
  record: Observation,
  accepted: AfterSchoolSplitCandidate[],
  remainingClauses: string[],
): Observation {
  const nextChecks: NonNullable<Observation["subjectChecks"]> = {
    ...(record.subjectChecks || {}),
  };

  for (const item of accepted) {
    const prev = nextChecks[item.subjectId] || {};
    const nextNote = item.candidateNote
      ? prev.learningNote && prev.learningNote.includes(item.candidateNote)
        ? prev.learningNote
        : appendVoiceTranscript(prev.learningNote || "", item.candidateNote)
      : prev.learningNote || "";
    nextChecks[item.subjectId] = {
      ...prev,
      ...(item.candidateStatus ? { homeworkStatus: item.candidateStatus } : {}),
      learningNote: nextNote,
    };
  }

  return {
    ...record,
    subjectChecks: nextChecks,
    event: remainingClauses.length
      ? remainingClauses
          .map((c) => (/[。！？!?]$/.test(c) ? c : `${c}。`))
          .join("")
      : "",
  };
}

function detectExplicitTutoringMastery(clause: string): MasteryLevel | undefined {
  if (/已掌握|掌握(?:情况)?(?:不错|较好|很稳|挺稳)/.test(clause)) {
    return "表现不错，已掌握";
  }
  if (/基本掌握|需要巩固|需巩固|还需巩固/.test(clause)) {
    return "基本掌握，需巩固";
  }
  if (/重点突破|仍需突破|还不太会|掌握较弱/.test(clause)) {
    return "仍需重点突破";
  }
  return undefined;
}

/**
 * Splits a tutoring quick note strictly by explicit subject words.
 * Ambiguous clauses stay untouched in `ambiguousClauses`.
 */
export function splitTutoringNote(rawText: string): TutoringSplitResult {
  const clauses = segmentExplicitClauses(rawText, TUTORING_SUBJECTS);
  const candidates: TutoringSplitCandidate[] = [];
  const ambiguousClauses: string[] = [];

  clauses.forEach((clause, idx) => {
    const matched = TUTORING_SUBJECTS.filter((s) => clause.includes(s));
    if (matched.length !== 1) {
      ambiguousClauses.push(clause);
      return;
    }
    const subject = matched[0];
    const candidateMastery = detectExplicitTutoringMastery(clause);
    const cleaned = clause
      .replace(new RegExp(`^${subject}[方面：:，,\\s]*`), "")
      .trim();
    candidates.push({
      id: `tut-split-${idx}-${subject}`,
      subject,
      rawClause: clause,
      ...(candidateMastery ? { candidateMastery } : {}),
      candidateDetail: cleaned || clause,
    });
  });

  return { candidates, ambiguousClauses };
}

export function applyTutoringSplit(
  lesson: TutoringLesson,
  accepted: TutoringSplitCandidate[],
  remainingClauses: string[],
): Partial<TutoringLesson> {
  const entries: TutoringSubjectEntry[] = lesson.subjectEntries.map((e) => ({
    ...e,
  }));

  for (const item of accepted) {
    let target = entries.find((e) => e.subject === item.subject);
    if (!target) {
      target = blankSubjectEntry(item.subject);
      entries.push(target);
    }
    if (item.candidateMastery && !target.mastery) {
      target.mastery = item.candidateMastery;
    }
    if (item.candidateDetail) {
      target.detail =
        target.detail && target.detail.includes(item.candidateDetail)
          ? target.detail
          : appendVoiceTranscript(target.detail, item.candidateDetail);
    }
  }

  return {
    subjectEntries: entries,
    quickNote: remainingClauses.length
      ? remainingClauses
          .map((c) => (/[。！？!?]$/.test(c) ? c : `${c}。`))
          .join("")
      : "",
  };
}
