import { isFinalDocument } from '../../../shared/capabilities';
import {
  CapabilityQuestion,
  CapabilityQuestionKind,
  CriId,
  DocumentType,
  ScoreType,
  UserCapabilities
} from '../../../shared/types';
import { CRI_CONFIG, CriConfig, UserConditions } from '../../config/cri-config';
import { POLICY } from '../../config/policy';
import { BestCaseCredential, bestCaseCredentialFor } from './best-case-credential';
import { assessEligibility, describeEligibility, Verdict } from './eligibility';
import { ContraIndicatorState } from './identity-state';

// Where a CRI stands for this user.
export enum CriAvailability {
  // Everything it needs of the user is answered and met.
  AVAILABLE = 'AVAILABLE',
  // Nothing rules it out, but the user has not been asked everything it needs.
  NOT_ASKED = 'NOT_ASKED',
  // Ruled out by the user's own answer, which they can still be asked to reconsider.
  SECOND_CHANCE = 'SECOND_CHANCE',
  RULED_OUT = 'RULED_OUT'
}

// Everything the engine knows about one CRI for this user on this request.
export interface CriState {
  // The CRI as configured.
  cri: CriConfig;
  // What this user must have to use it now. The config's own conditions, except while it
  // has a contra-indicator to mitigate that takes a particular document: then only that
  // document will do.
  eligibility?: UserConditions;
  availability: CriAvailability;
  // Why it is ruled out, or what it is waiting on.
  reason?: string;
  // What to ask the user to open this CRI up: unasked questions when NOT_ASKED, the
  // answers to revisit when SECOND_CHANCE. Empty otherwise.
  questions: CapabilityQuestion[];
  // The user may not be sent here again.
  closed: boolean;
  mandatory: boolean;
  // The most it could award this user, which is what routes are planned on.
  bestCaseCredential: BestCaseCredential;
  // The outstanding contra-indicators a check here would mitigate.
  mitigates: string[];
}

export const buildCriStates = (
  capabilities: UserCapabilities,
  attempted: CriId[],
  outstanding: ContraIndicatorState[] = []
): CriState[] =>
  CRI_CONFIG.map(cri => {
    const mitigation = mitigationRole(cri, outstanding);
    const eligibility = limitedToDocuments(cri.eligibility, mitigation.documents);

    return {
      cri,
      eligibility,
      ...availabilityOf(cri, eligibility, capabilities),
      closed: isClosed(cri, attempted, mitigation),
      mandatory: POLICY.MANDATORY_CRIS.includes(cri.id),
      bestCaseCredential: bestCaseCredentialFor(
        resultsOn(cri, mitigation.documents),
        capabilities
      ),
      mitigates: mitigation.mitigates
    };
  });

// The user can be sent to this CRI as things stand, with nothing more to ask them.
export const isUsableNow = ({ availability }: CriState): boolean =>
  availability === CriAvailability.AVAILABLE;

export const canBeOnARoute = ({ closed, availability }: CriState): boolean =>
  !closed && availability !== CriAvailability.RULED_OUT;

// The CRI checks a document: what it awards is evidence, with a strength and a validity.
export const awardsEvidence = ({ bestCaseCredential }: CriState): boolean =>
  bestCaseCredential.scores[ScoreType.STRENGTH] !== undefined;

// ---- Availability ----

type Availability = Pick<CriState, 'availability' | 'reason' | 'questions'>;

const availabilityOf = (
  cri: CriConfig,
  eligibility: UserConditions | undefined,
  capabilities: UserCapabilities
): Availability => {
  if (!cri.enabled) return ruledOut('disabled in config');
  if (!allowedByPolicy(cri, capabilities)) return ruledOut('not allowed on this journey');

  const { verdict, unanswered, answeredNo } = assessEligibility(eligibility, capabilities);

  switch (verdict) {
    case Verdict.NOT_MET:
      return ruledOutByAnswers(describeEligibility(eligibility), answeredNo, capabilities);
    case Verdict.UNKNOWN:
      return {
        availability: CriAvailability.NOT_ASKED,
        reason: 'not asked yet',
        questions: unanswered
      };
    case Verdict.MET:
      return { availability: CriAvailability.AVAILABLE, questions: [] };
  }
};

const ruledOut = (reason: string): Availability => ({
  availability: CriAvailability.RULED_OUT,
  reason,
  questions: []
});

// The policy can limit a journey to certain CRIs. A restriction applies once the user is
// known to meet its condition — not before, so nothing is ruled out on a guess — and a CRI
// has to be on the list of every restriction that applies.
const allowedByPolicy = (cri: CriConfig, capabilities: UserCapabilities): boolean =>
  POLICY.RESTRICTIONS.filter(
    ({ when }) => assessEligibility(when, capabilities).verdict === Verdict.MET
  ).every(({ allowedCris }) => allowedCris.includes(cri.id));

// A CRI the user's answers rule out gets a second chance, unless they have confirmed them.
const ruledOutByAnswers = (
  reason: string,
  answeredNo: CapabilityQuestion[],
  capabilities: UserCapabilities
): Availability => {
  if (answeredNo.length === 0) return ruledOut(reason);

  const questions = worthAskingAgain(answeredNo, capabilities);
  if (questions.length === 0) return ruledOut(`${reason} — confirmed no`);

  return { availability: CriAvailability.SECOND_CHANCE, reason, questions };
};

// Which of the answers that ruled a CRI out are worth asking again. None, once any one of
// them is confirmed in full, as the CRI then stays ruled out whatever the others become.
const worthAskingAgain = (
  answeredNo: CapabilityQuestion[],
  capabilities: UserCapabilities
): CapabilityQuestion[] => {
  const again = answeredNo.map(question => askAgain(question, capabilities));

  return again.every(question => question !== undefined) ? again : [];
};

// The part of a "no" answer the user has not yet confirmed, as a question to put to them
// again — or undefined once they have confirmed all of it.
const askAgain = (
  question: CapabilityQuestion,
  capabilities: UserCapabilities
): CapabilityQuestion | undefined => {
  if (question.kind === CapabilityQuestionKind.DEVICE) {
    return capabilities.finalAnswers.device ? undefined : question;
  }

  const unconfirmed = question.documents.filter(
    document => !isFinalDocument(capabilities, document)
  );
  return unconfirmed.length > 0 ? { ...question, documents: unconfirmed } : undefined;
};

// ---- Mitigation ----

// What a CRI could do about the contra-indicators still outstanding.
interface MitigationRole {
  // The ones a check here would mitigate.
  mitigates: string[];
  // Set when mitigating them takes a particular document: the only ones that will do.
  documents?: DocumentType[];
  // The user has had their one go here at mitigating one of them, and it did not.
  alreadyFailed: boolean;
}

const mitigationRole = (cri: CriConfig, outstanding: ContraIndicatorState[]): MitigationRole => {
  const open = outstanding
    .filter(({ failedMitigationAttempts }) => !failedMitigationAttempts.includes(cri.id))
    .flatMap(({ code, mitigations }) =>
      mitigations
        .filter(mitigation => mitigation.cri === cri.id)
        .map(mitigation => ({ code, mitigation }))
    );
  const [first, ...rest] = open.flatMap(({ mitigation }) =>
    mitigation.documents ? [mitigation.documents] : []
  );

  return {
    mitigates: [...new Set(open.map(({ code }) => code))],
    documents: first?.filter(document => rest.every(other => other.includes(document))),
    alreadyFailed: outstanding.some(({ failedMitigationAttempts }) =>
      failedMitigationAttempts.includes(cri.id)
    )
  };
};

const limitedToDocuments = (
  conditions: UserConditions | undefined,
  documents?: DocumentType[]
): UserConditions | undefined =>
  documents === undefined ? conditions : { ...conditions, documents };

// The results the CRI could return on those documents, or all of them when it is not limited.
const resultsOn = (cri: CriConfig, documents?: DocumentType[]) =>
  documents === undefined
    ? cri.successfulResults
    : cri.successfulResults.filter(
        ({ document }) => document !== undefined && documents.includes(document)
      );

// A CRI the user has been to is closed: they are not sent there twice. A contra-indicator
// changes that both ways. A CRI that could mitigate one is opened again, however often it
// was attempted before; and once it has had that go and failed, it is closed for good.
const isClosed = (
  cri: CriConfig,
  attempted: CriId[],
  { mitigates, alreadyFailed }: MitigationRole
): boolean => {
  if (mitigates.length > 0) return false;
  if (alreadyFailed) return true;

  return attempted.includes(cri.id);
};
