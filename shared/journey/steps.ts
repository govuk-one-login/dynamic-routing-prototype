// The journey as steps: which page the user is on, and what each answer changes outside a
// batch of questions (see batch.ts for those). Nothing here waits for input, so the same
// steps drive the terminal and a web server.
import { Action, CheckOutcome, CriId, CriOption, DocumentType, EngineResult } from '../types';
import { BatchPage, batchPage, BatchStep, startBatch } from './batch';
import { FailedCheck, recordAttempt, Session } from './session';
import { applyAnswer, applyDocuments, nextTriageStep, toCapabilities, TriageStep } from './triage';

export type Page =
  | { kind: 'triage'; step: TriageStep }
  // A batch of the engine's questions: choosing a way, or answering what it needs.
  | BatchPage
  // A CRI, with the contra-indicators the user is there to clear and the document to use.
  | { kind: 'cri'; criId: CriId; mitigates?: string[]; document?: DocumentType }
  // The last check failed and the engine has worked out where to send the user instead.
  // They are told before they go.
  | { kind: 'failed'; failed: FailedCheck; next: CriId }
  // The engine says the identity has been reached. It does not say what it is made of.
  | { kind: 'complete' }
  // What the identity is made of, which has to be fetched from the identity stub.
  | { kind: 'result' }
  | { kind: 'stop'; message: string }
  // Nothing is pending, so the engine has to be asked what comes next.
  | { kind: 'ask-engine' };

// ---- Triage ----

export const answerTriage = (session: Session, step: TriageStep, answer: number | DocumentType[]) => {
  const answers =
    step.kind === 'documents'
      ? applyDocuments(session.answers, step, answer as DocumentType[])
      : applyAnswer(session.answers, step, answer as number);

  return { ...session, answers, capabilities: toCapabilities(answers) };
};

// ---- The CRI the engine sends the user to ----

// With no CRI to go to, the engine has to be asked what comes next.
export const offer = (session: Session, option?: CriOption): Session => ({
  ...session,
  pending: option
    ? {
        criId: option.criId,
        // The document only matters to the user when they are there to clear something.
        ...(option.mitigates ? { mitigates: option.mitigates, document: option.document } : {})
      }
    : {}
});

// The user has been to the CRI and come back. A failed check, and any contra-indicators the
// check raised, are kept on the session until they have been told about them.
export const completeCri = (
  session: Session,
  criId: CriId,
  check: string,
  outcome: CheckOutcome,
  contraIndicators: string[] = []
): Session => {
  const { failed, raised, ...attempted } = recordAttempt(session, criId);

  return {
    ...attempted,
    pending: {},
    ...(outcome === CheckOutcome.PASSED
      ? {}
      : { failed: { criId, check, tolerated: outcome === CheckOutcome.TOLERATED } }),
    ...(contraIndicators.length > 0 ? { raised: { criId, contraIndicators } } : {})
  };
};

// The user has been told they have an identity, and goes on to see what it is made of.
export const showResult = (session: Session): Session => ({ ...session, pending: { result: true } });

// The user has been told about the failed check, and anything it raised, and has moved on.
export const clearFailure = ({ failed, raised, ...session }: Session): Session => session;

// ---- Putting it together ----

// Where a finished batch leaves the user.
export const afterBatch = ({ session, result }: BatchStep): Session => {
  if (!result) return session;
  if (result.message !== undefined) return { ...session, pending: { stop: result.message } };

  return offer(session, result.option);
};

// Takes the engine's answer on board as what the user has to do next.
export const takeEngineResult = (session: Session, result: EngineResult): Session => {
  switch (result.action) {
    case Action.COMPLETE:
      return { ...session, pending: { complete: true } };
    case Action.STOP:
      return { ...session, pending: { stop: result.message } };
    case Action.ASK:
      return startBatch(session, result.questions, result.otherwise);
    case Action.REDIRECT:
      return offer(session, result.option);
  }
};

export const currentPage = (session: Session): Page => {
  const { pending = {} } = session;

  if (pending.result) return { kind: 'result' };
  if (pending.complete) return { kind: 'complete' };
  if (pending.stop !== undefined) return { kind: 'stop', message: pending.stop };

  const step = nextTriageStep(session.answers);
  if (step) return { kind: 'triage', step };

  if (pending.criId) {
    // A check that could not be completed is nothing against the user, so there is no
    // page about it: they go straight on.
    return session.failed && !session.failed.tolerated
      ? { kind: 'failed', failed: session.failed, next: pending.criId }
      : {
          kind: 'cri',
          criId: pending.criId,
          ...(pending.mitigates ? { mitigates: pending.mitigates, document: pending.document } : {})
        };
  }

  return pending.batch ? batchPage(pending.batch) : { kind: 'ask-engine' };
};
