import { buildScores, isSatisfiedBy, satisfies } from '../../../shared/gpg45';
import { Gpg45Scores, ScoreType, TargetProfiles } from '../../../shared/types';
import { awardsEvidence, canBeOnARoute, CriState } from '../state/cri-state';
import { IdentityState } from '../state/identity-state';
import { JourneyState } from '../state/journey-state';
import { identityDataAfter, orderCris } from './ordering';
import { byBestRoute } from './ranking';
import { Route, RoutePlan } from './route';
import { nearestShortfall } from './shortfall';

// Finds every set of remaining CRIs that would reach a target profile, best first. A set
// that contains a smaller set already known to work is skipped, so no route carries a CRI
// it does not need. The engine routes by the first step of the best one, which is what
// stops it starting a journey it cannot finish.
export const planRoutes = ({ cris, identity }: JourneyState): RoutePlan => {
  const candidates = cris.filter(canBeOnARoute);
  const routes: Route[] = [];
  const workingSets: CriState[][] = [];

  for (const chosen of everySetOf(candidates)) {
    if (containsAWorkingSet(chosen, workingSets)) continue;

    const route = toRoute(chosen, identity);
    if (!route) continue;

    workingSets.push(chosen);
    routes.push(route);
  }

  if (routes.length > 0) {
    return { routes: routes.sort(byBestRoute(identity.targetProfiles)) };
  }

  // Nothing reaches a profile. Report the shortfall against the ceiling — every candidate
  // scoring its best at once — so the refusal can say what was missing and by how much.
  const ceiling = scoresIfAllPass(candidates, identity);

  return { routes: [], shortfall: nearestShortfall(identity.targetProfiles, ceiling) };
};

// Every combination of the candidates, from none of them to all of them. Smaller
// combinations of the earlier candidates come first, which is what lets a set be skipped
// for containing one already found to work.
const everySetOf = function* (candidates: CriState[]): Generator<CriState[]> {
  for (let members = 0; members < 1 << candidates.length; members++) {
    yield candidates.filter((_, index) => (members & (1 << index)) !== 0);
  }
};

const containsAWorkingSet = (chosen: CriState[], workingSets: CriState[][]): boolean =>
  workingSets.some(working => working.every(cri => chosen.includes(cri)));

// Turns a set of CRIs into a route, or undefined if the set would not get the user an
// identity. It must cover the mandatory CRIs still outstanding, mitigate every
// contra-indicator still outstanding, be runnable in some order, leave the user with all the
// identity data the policy requires, and reach a target profile with documents that are
// good enough for it.
const toRoute = (chosen: CriState[], identity: IdentityState): Route | undefined => {
  const coversMandatoryCris = identity.outstandingMandatoryCris.every(criId =>
    chosen.some(step => step.cri.id === criId)
  );
  if (!coversMandatoryCris) return undefined;

  // Not part of GPG45, but as binding.
  const mitigatesEveryContraIndicator = identity.outstandingContraIndicators.every(({ code }) =>
    chosen.some(step => step.mitigates.includes(code))
  );
  if (!mitigatesEveryContraIndicator) return undefined;

  const steps = orderCris(chosen, identity.identityData);
  if (!steps) return undefined;

  const collected = identityDataAfter(steps, identity.identityData);
  if (identity.missingIdentityData.some(data => !collected[data])) return undefined;

  const scores = scoresIfAllPass(steps, identity);
  const profile = profileReached(steps, scores, identity.targetProfiles);
  if (!profile) return undefined;

  return { steps, profile, scores };
};

// What the user would score with these CRIs added to the credentials they already hold,
// assuming each returns its best-case credential.
const scoresIfAllPass = (steps: CriState[], identity: IdentityState) =>
  buildScores([...identity.credentials, ...steps.map(step => step.bestCaseCredential)]);

// The first target profile these CRIs would reach, in the policy's order of preference.
const profileReached = (
  steps: CriState[],
  scores: Gpg45Scores,
  targetProfiles: TargetProfiles
): string | undefined =>
  Object.entries(targetProfiles).find(
    ([, profile]) => isSatisfiedBy(profile, scores) && documentsAreGoodEnough(steps, profile)
  )?.[0];

// A document check only belongs on a route if its own document is good enough for the
// profile the route reaches. Scores are pooled across credentials, so without this a
// check could be added purely to lend its verification or activity score to a document
// from somewhere else — the Post Office check, say, alongside online banking.
//
// A CRI that is there to mitigate a contra-indicator is on the route for that, whatever
// its document scores, so the rule does not apply to it.
const documentsAreGoodEnough = (steps: CriState[], profile: Gpg45Scores): boolean =>
  steps
    .filter(step => awardsEvidence(step) && step.mitigates.length === 0)
    .every(({ bestCaseCredential }) => {
      const strength = bestCaseCredential.scores[ScoreType.STRENGTH];
      const validity = bestCaseCredential.scores[ScoreType.VALIDITY];

      return (
        strength !== undefined &&
        validity !== undefined &&
        profile.evidences.some(required => satisfies({ strength, validity }, required))
      );
    });
