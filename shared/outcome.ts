import { CheckOutcome, VerifiableCredential } from './types';

// What to make of a credential's check. One that failed in a way the policy tolerates is
// not a pass, but it is not held against the user either: the check counts as done.
export const outcomeOf = (credential: VerifiableCredential): CheckOutcome => {
  if (credential.successful) return CheckOutcome.PASSED;

  return credential.nonFatalFraudFailure === true ? CheckOutcome.TOLERATED : CheckOutcome.FAILED;
};
