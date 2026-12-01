import { TargetProfiles } from '../../../shared/types';
import { ROUTE_PRIORITIES, RoutePriority } from '../../config/ranking-config';
import { CriAvailability } from '../state/cri-state';
import { Route } from './route';

// Something measured about one route, where lower is better.
type Measure = (route: Route, targetProfiles: TargetProfiles) => number;

// The comparison used to sort every route the engine found, best first. Which priorities
// count, and in what order, is configuration: ROUTE_PRIORITIES. Two routes are compared on
// the first; only if they come out equal is the next one looked at, and so on down.
export const byBestRoute = (targetProfiles: TargetProfiles) => (route: Route, other: Route): number => {
  for (const priority of ROUTE_PRIORITIES) {
    const measure = MEASURES[priority];
    const difference = measure(route, targetProfiles) - measure(other, targetProfiles);
    if (difference !== 0) return difference;
  }

  return 0;
};

// ---- What each priority measures ----

// An answer the user has already given: a route that asks them to reconsider a "no".
const answersToReconsider: Measure = route => count(route, CriAvailability.SECOND_CHANCE);

// The configured weights carry what we prefer — a CRI to keep for when nothing else works
// simply weighs more than all the others together.
const totalWeight: Measure = route => route.steps.reduce((sum, step) => sum + step.cri.weight, 0);

const numberOfSteps: Measure = route => route.steps.length;

// Where the profile the route reaches comes in the policy's list.
const profileOrder: Measure = (route, targetProfiles) =>
  Object.keys(targetProfiles).indexOf(route.profile);

// How many questions a route still needs answered. The engine asks whatever its preferred
// route needs, so this is best kept for separating routes that are otherwise equal.
const crisNotAskedAbout: Measure = route => count(route, CriAvailability.NOT_ASKED);

const MEASURES: Record<RoutePriority, Measure> = {
  [RoutePriority.FEWEST_ANSWERS_TO_RECONSIDER]: answersToReconsider,
  [RoutePriority.LOWEST_TOTAL_WEIGHT]: totalWeight,
  [RoutePriority.FEWEST_STEPS]: numberOfSteps,
  [RoutePriority.PROFILE_LISTED_FIRST]: profileOrder,
  [RoutePriority.FEWEST_CRIS_NOT_ASKED_ABOUT]: crisNotAskedAbout
};

const count = (route: Route, availability: CriAvailability): number =>
  route.steps.filter(step => step.availability === availability).length;
