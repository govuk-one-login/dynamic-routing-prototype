import { holdsDocument } from '../../../shared/capabilities';
import {
  CapabilityQuestion,
  CapabilityQuestionKind,
  DocumentType,
  UserCapabilities
} from '../../../shared/types';
import { UserConditions } from '../../config/cri-config';

export enum Verdict {
  MET = 'MET',
  UNKNOWN = 'UNKNOWN',
  NOT_MET = 'NOT_MET'
}

// How a CRI's conditions compare with what the user has told us.
export interface EligibilityAssessment {
  verdict: Verdict;
  // Questions the user has not been asked yet, whose answers would settle the verdict.
  unanswered: CapabilityQuestion[];
  // Questions the user answered in a way that rules the CRI out.
  answeredNo: CapabilityQuestion[];
}

export const assessEligibility = (
  conditions: UserConditions | undefined,
  capabilities: UserCapabilities
): EligibilityAssessment => {
  if (!conditions) return NOTHING_REQUIRED;

  return {
    verdict: worstOf(RULES.map(rule => rule.verdict(conditions, capabilities))),
    unanswered: RULES.flatMap(rule => rule.unanswered(conditions, capabilities)),
    answeredNo: RULES.flatMap(rule => rule.answeredNo(conditions, capabilities))
  };
};

export const describeEligibility = (conditions?: UserConditions): string =>
  conditions
    ? RULES.flatMap(rule => rule.describe(conditions)).join(' + ')
    : 'no conditions';

// One kind of requirement a CRI can place on a user. Everything the engine knows about a
// kind lives in its rule, so supporting a new kind means adding one rule to RULES.
interface RequirementRule {
  verdict: (conditions: UserConditions, capabilities: UserCapabilities) => Verdict;
  unanswered: (conditions: UserConditions, capabilities: UserCapabilities) => CapabilityQuestion[];
  answeredNo: (conditions: UserConditions, capabilities: UserCapabilities) => CapabilityQuestion[];
  describe: (conditions: UserConditions) => string[];
}

const aboutDocuments = (documents: DocumentType[]): CapabilityQuestion => ({
  kind: CapabilityQuestionKind.DOCUMENTS,
  documents
});

const ABOUT_DEVICE: CapabilityQuestion = { kind: CapabilityQuestionKind.DEVICE };

// The user must have at least one of these documents. While that is undecided, the one
// question to ask is which of the documents not yet asked about they have.
const documents: RequirementRule = {
  verdict: ({ documents: accepted = [] }, capabilities) => {
    if (accepted.length === 0) return Verdict.MET;
    if (accepted.some(document => holdsDocument(capabilities, document) === true)) {
      return Verdict.MET;
    }
    if (accepted.every(document => holdsDocument(capabilities, document) === false)) {
      return Verdict.NOT_MET;
    }
    return Verdict.UNKNOWN;
  },
  unanswered: (conditions, capabilities) => {
    if (documents.verdict(conditions, capabilities) !== Verdict.UNKNOWN) return [];

    const notAsked = (conditions.documents ?? []).filter(
      document => holdsDocument(capabilities, document) === undefined
    );
    return [aboutDocuments(notAsked)];
  },
  answeredNo: (conditions, capabilities) =>
    documents.verdict(conditions, capabilities) === Verdict.NOT_MET
      ? [aboutDocuments(conditions.documents ?? [])]
      : [],
  describe: ({ documents: accepted = [] }) => (accepted.length > 0 ? [accepted.join(' or ')] : [])
};

// The user must live in one of these places. A front end establishes that before anything
// else, so there is no question the engine can ask about it.
const residency: RequirementRule = {
  verdict: ({ residency: accepted }, { residency: actual }) => {
    if (!accepted) return Verdict.MET;
    if (actual === undefined) return Verdict.UNKNOWN;
    return accepted.includes(actual) ? Verdict.MET : Verdict.NOT_MET;
  },
  unanswered: () => [],
  answeredNo: () => [],
  describe: ({ residency: accepted = [] }) => accepted
};

// The user must have one of these devices.
const device: RequirementRule = {
  verdict: ({ device: accepted }, { device: actual }) => {
    if (!accepted) return Verdict.MET;
    if (actual === undefined) return Verdict.UNKNOWN;
    return accepted.includes(actual) ? Verdict.MET : Verdict.NOT_MET;
  },
  unanswered: (conditions, capabilities) =>
    device.verdict(conditions, capabilities) === Verdict.UNKNOWN ? [ABOUT_DEVICE] : [],
  answeredNo: (conditions, capabilities) =>
    device.verdict(conditions, capabilities) === Verdict.NOT_MET ? [ABOUT_DEVICE] : [],
  describe: ({ device: accepted = [] }) => accepted
};

// The order here is the order questions are asked in and conditions are described in.
const RULES: RequirementRule[] = [documents, residency, device];

const NOTHING_REQUIRED: EligibilityAssessment = {
  verdict: Verdict.MET,
  unanswered: [],
  answeredNo: []
};

const worstOf = (verdicts: Verdict[]): Verdict => {
  if (verdicts.includes(Verdict.NOT_MET)) return Verdict.NOT_MET;
  if (verdicts.includes(Verdict.UNKNOWN)) return Verdict.UNKNOWN;
  return Verdict.MET;
};
