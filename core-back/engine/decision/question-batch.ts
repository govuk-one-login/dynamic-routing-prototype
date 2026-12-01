import { answerNo, answerYes, markFinalAnswer } from '../../../shared/capabilities';
import {
  AskOutcome,
  CapabilityQuestion,
  CapabilityQuestionKind,
  CriId,
  CriOption,
  RouteNeed,
  RouteQuestion
} from '../../../shared/types';
import { planRoutes } from '../planning/plan-routes';
import { firstCriNeedingAnswers, needsNoAnswers, Route, RoutePlan } from '../planning/route';
import { Shortfall } from '../planning/shortfall';
import { awardsEvidence, CriAvailability, CriState, isUsableNow } from '../state/cri-state';
import { JourneyState, withCapabilities } from '../state/journey-state';
import { noMitigationLeft, unachievable } from './messages';

// The questions to put to the user in one go, and what to do if every answer is "no".
// An empty list of questions means there is nothing to ask and `otherwise` is the answer.
export interface QuestionBatch {
  questions: RouteQuestion[];
  otherwise: AskOutcome;
}

// Builds the batch by playing out the "no" answers. Each time round: plan the routes; if
// the best one needs something from the user, ask about it; then assume they say no and
// plan again. So a question is only included if it can still lead to an identity after
// "no" to all the ones before it, and the batch ends at whatever is left when there is
// nothing more to ask: a CRI to go to, or no route at all.
export const buildQuestionBatch = (state: JourneyState): QuestionBatch => {
  const questions: RouteQuestion[] = [];
  let journey = state;

  for (;;) {
    const plan = planRoutes(journey);
    const next = nextToAsk(plan);

    if (!next) {
      return { questions, otherwise: whereTheBatchEnds(state, plan) };
    }

    const alreadyAsked = questions.some(asked => isSameQuestion(asked.question, next.question));

    if (!alreadyAsked) {
      questions.push(toRouteQuestion(journey, next.route, next.cri));
    }

    journey = journeyIfUserSaysNo(journey, next.cri, next.question);
  }
};

// The first thing the best route needs from the user, and the CRI that needs it.
interface NextToAsk {
  route: Route;
  cri: CriState;
  question: CapabilityQuestion;
}

// Undefined when there is no route, or the best one needs nothing more from the user.
const nextToAsk = ({ routes }: RoutePlan): NextToAsk | undefined => {
  const [route] = routes;
  const cri = route && firstCriNeedingAnswers(route);

  return cri && { route, cri, question: cri.questions[0] };
};

const isSameQuestion = (one: CapabilityQuestion, other: CapabilityQuestion): boolean =>
  JSON.stringify(one) === JSON.stringify(other);

// ---- One question in the batch ----

// The route as a question to the user: the first thing it needs from them, everything else
// it needs, and where "yes" to all of it leads.
const toRouteQuestion = (state: JourneyState, route: Route, step: CriState): RouteQuestion => {
  const [first, ...alsoNeeds] = unansweredNeeds(route);
  const onYes = redirectIfUserSaysYes(state, [first, ...alsoNeeds]);
  const usableDocumentCris = usableDocumentCrisOn(route);

  return {
    question: first.question,
    criId: first.criId,
    document: step.bestCaseCredential.document,
    achieves: route.profile,
    scores: step.bestCaseCredential.scores,
    ...(first.retry ? { retry: true } : {}),
    ...(alsoNeeds.length > 0 ? { alsoNeeds } : {}),
    ...(usableDocumentCris.length > 0 ? { usableDocumentCris } : {}),
    ...(step.mitigates.length > 0 ? { mitigates: step.mitigates } : {}),
    ...(onYes ? { onYes } : {})
  };
};

// Everything the route needs from the user that they have yet to tell us, in the order
// the route runs. A CRI can need more than one thing: the app needs a document and a phone.
const unansweredNeeds = (route: Route): RouteNeed[] =>
  route.steps
    .filter(step => !isUsableNow(step))
    .flatMap(step =>
      step.questions.map(question => ({
        question,
        criId: step.cri.id,
        ...(isSecondChance(step) ? { retry: true } : {})
      }))
    );

// Where the user goes if they have everything the route needs — known only when "yes" to
// all of it leaves a route with nothing more to ask. Otherwise the front end comes back to
// the engine once it has the answers.
const redirectIfUserSaysYes = (state: JourneyState, needs: RouteNeed[]): CriOption | undefined => {
  if (!needs.every(need => yesMeansOneThing(need.question))) return undefined;

  const answeredYes = needs.reduce(
    (capabilities, need) => answerYes(capabilities, need.question),
    state.capabilities
  );
  const { routes } = planRoutes(withCapabilities(state, answeredYes));
  const [best] = routes;
  const nothingMoreToAsk = best !== undefined && best.steps.length > 0 && needsNoAnswers(best);

  return nothingMoreToAsk ? redirectOption(routes) : undefined;
};

// With several documents to choose from, what comes next depends on which ones the user
// picks — a driving licence scores less than a passport — so "yes" is not one answer.
const yesMeansOneThing = (question: CapabilityQuestion): boolean =>
  question.kind !== CapabilityQuestionKind.DOCUMENTS || question.documents.length === 1;

// The document checks on the route the user can already use. A route that has one is
// already a way to prove their identity; what it still asks is only how to finish it.
const usableDocumentCrisOn = (route: Route): CriId[] =>
  route.steps.filter(step => isUsableNow(step) && awardsEvidence(step)).map(step => step.cri.id);

// ---- Playing out "no" ----

// The journey as it stands once the user has said "no". A second "no" to a second chance
// is final, so that CRI is not offered again.
const journeyIfUserSaysNo = (
  state: JourneyState,
  step: CriState,
  question: CapabilityQuestion
): JourneyState =>
  withCapabilities(
    state,
    isSecondChance(step)
      ? markFinalAnswer(state.capabilities, question)
      : answerNo(state.capabilities, question)
  );

const isSecondChance = (step: CriState): boolean =>
  step.availability === CriAvailability.SECOND_CHANCE;

// ---- Where the batch ends ----

// What is left once there is nothing more to ask: a CRI to go to, or why there is no way on.
const whereTheBatchEnds = (state: JourneyState, { routes, shortfall }: RoutePlan): AskOutcome => {
  const option = redirectOption(routes);

  return option ? { option } : { message: whyUnachievable(state, shortfall) };
};

// The CRI to send the user to: the first step of the best route that depends on nothing
// the user has yet to answer. Undefined when there is no such route.
const redirectOption = (routes: Route[]): CriOption | undefined => {
  const route = routes.find(candidate => candidate.steps.length > 0 && needsNoAnswers(candidate));
  const [step] = route?.steps ?? [];

  return (
    step && {
      criId: step.cri.id,
      document: step.bestCaseCredential.document,
      ...(step.mitigates.length > 0 ? { mitigates: step.mitigates } : {})
    }
  );
};

const whyUnachievable = ({ identity, attempted }: JourneyState, shortfall?: Shortfall): string => {
  const exhaustedMandatoryCris = identity.outstandingMandatoryCris.filter(criId =>
    attempted.includes(criId)
  );

  // With a contra-indicator outstanding, that is what stands in the way: the scores alone
  // might well reach a profile.
  return exhaustedMandatoryCris.length === 0 && identity.outstandingContraIndicators.length > 0
    ? noMitigationLeft(identity.levelOfConfidence, identity.outstandingContraIndicators)
    : unachievable(identity.levelOfConfidence, exhaustedMandatoryCris, shortfall);
};
