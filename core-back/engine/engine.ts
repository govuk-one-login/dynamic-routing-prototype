import { CredentialStore, EngineRequest, EngineResult } from '../../shared/types';
import { decide } from './decision/decide';
import { buildJourneyState, JourneyState } from './state/journey-state';

// What the engine knew when it answered, and the answer.
export interface Decision {
  state: JourneyState;
  result: EngineResult;
}

// The whole engine. It answers one question — "what next?" — and keeps nothing between
// calls: it gathers everything it knows into a journey state, then decides from that state
// alone. The state comes back with the answer so whoever runs the engine can show why.
export const decideNextStep = (evcs: CredentialStore, request: EngineRequest): Decision => {
  const state = buildJourneyState(request, evcs.fetch(request.userId));

  return { state, result: decide(state) };
};
