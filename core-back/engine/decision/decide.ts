import { Action, EngineResult } from '../../../shared/types';
import { JourneyState } from '../state/journey-state';
import { cannotBeMitigated, IDENTITY_ACHIEVED, noProfilesDefined } from './messages';
import { buildQuestionBatch } from './question-batch';

// What next?
export const decide = (state: JourneyState): EngineResult => {
  const { identity } = state;

  if (Object.keys(identity.targetProfiles).length === 0) {
    return stop(noProfilesDefined(identity.levelOfConfidence));
  }

  // A contra-indicator nothing can mitigate ends the journey there and then. One that can
  // be mitigated is left to the routes, which all have to mitigate it.
  const unmitigatable = identity.outstandingContraIndicators.filter(
    ({ mitigations }) => mitigations.length === 0
  );
  if (unmitigatable.length > 0) {
    return stop(cannotBeMitigated(unmitigatable.map(({ code }) => code)));
  }

  return identity.achievedProfile !== undefined ? complete() : askRedirectOrStop(state);
};

// The user is not there yet: ask what we need to know, send them to the next CRI, or tell
// them there is no way left to get there.
const askRedirectOrStop = (state: JourneyState): EngineResult => {
  const { questions, otherwise } = buildQuestionBatch(state);

  if (questions.length > 0) return { action: Action.ASK, questions, otherwise };
  if ('option' in otherwise) return { action: Action.REDIRECT, option: otherwise.option };
  return stop(otherwise.message);
};

// Only that the identity has been reached. What it is made of stays with the engine.
const complete = (): EngineResult => ({ action: Action.COMPLETE, message: IDENTITY_ACHIEVED });

const stop = (message: string): EngineResult => ({ action: Action.STOP, message });
