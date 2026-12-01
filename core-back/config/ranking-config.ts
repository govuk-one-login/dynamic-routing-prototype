// The things the engine can compare two routes on. What each one measures is defined in
// engine/planning/ranking.ts.
export enum RoutePriority {
  // A route that asks the user to reconsider a "no" they have already given comes last.
  FEWEST_ANSWERS_TO_RECONSIDER = 'fewest-answers-to-reconsider',
  // The weights of the CRIs on the route, added up (see cri-config.ts).
  LOWEST_TOTAL_WEIGHT = 'lowest-total-weight',
  // How many CRIs the user still has to visit.
  FEWEST_STEPS = 'fewest-steps',
  // The profile the route reaches, in the order the policy lists them (see policy.ts).
  PROFILE_LISTED_FIRST = 'profile-listed-first',
  // How many CRIs on the route the user has not been asked about yet.
  FEWEST_CRIS_NOT_ASKED_ABOUT = 'fewest-cris-not-asked-about'
}

// How the engine picks the best route, most important first. Two routes are compared on
// the first priority; only if they come out equal is the next one looked at, and so on
// down. Reorder the list to change what wins; leave a priority out and it plays no part.
export const ROUTE_PRIORITIES: RoutePriority[] = [
  RoutePriority.FEWEST_ANSWERS_TO_RECONSIDER, // pushed to end of the queue
  RoutePriority.LOWEST_TOTAL_WEIGHT,
  RoutePriority.FEWEST_STEPS,
  RoutePriority.PROFILE_LISTED_FIRST,
  RoutePriority.FEWEST_CRIS_NOT_ASKED_ABOUT
];
