// What happens when a credential comes back from a CRI. Before it is stored, it is held up
// against every outstanding contra-indicator on the credentials the user already holds, and
// the result is written onto the credential that raised each one. Only a check made after a
// contra-indicator can mitigate it: whatever the new credential raises itself is stored as
// outstanding.
//
// So the store always says where each contra-indicator stands, and the engine only has to
// read it.
import { outcomeOf } from '../../shared/outcome';
import {
  CheckOutcome,
  CredentialStore,
  RaisedContraIndicator,
  VerifiableCredential
} from '../../shared/types';
import { Mitigation, mitigationsFor } from '../config/ci-config';

export interface CriResponse {
  // How many credentials are now held for the user.
  stored: number;
  // What to make of the check behind the new credential.
  outcome: CheckOutcome;
  // The contra-indicators already held that the new credential mitigated.
  mitigated: string[];
  // The contra-indicators the new credential raised, all of them outstanding.
  raised: string[];
}

export const processCriResponse = (
  evcs: CredentialStore,
  userId: string,
  response: VerifiableCredential
): CriResponse => {
  const mitigated: string[] = [];

  const held = evcs.fetch(userId).map(credential => ({
    ...credential,
    contraIndicators: (credential.contraIndicators ?? []).map(raised => {
      const now = contraIndicatorAfter(raised, response);
      if (now.mitigatedBy !== raised.mitigatedBy) mitigated.push(raised.code);

      return now;
    })
  }));

  // The credentials are put back as they now stand, then the new one is stored after them.
  evcs.replace(userId, held);
  evcs.store(userId, response);

  return {
    stored: held.length + 1,
    outcome: outcomeOf(response),
    mitigated: [...new Set(mitigated)],
    raised: (response.contraIndicators ?? []).map(({ code }) => code)
  };
};

// ---- The new credential mitigates what one already held raised ----

// Where a contra-indicator stands once the new credential is taken into account. One
// already mitigated stays as it is. One the new credential mitigates is marked with its
// CRI. One it could have mitigated and did not — the check failed, or used another
// document — records the failed attempt, as each mitigating CRI gets one go.
const contraIndicatorAfter = (
  raised: RaisedContraIndicator,
  response: VerifiableCredential
): RaisedContraIndicator => {
  if (raised.mitigatedBy !== undefined) return raised;

  const mitigations = mitigationsFor(raised.code);
  if (!isFromMitigatingCri(mitigations, response)) return raised;

  if (mitigates(mitigations, response)) return { code: raised.code, mitigatedBy: response.cri };

  return {
    ...raised,
    failedMitigationAttempts: [
      ...new Set([...(raised.failedMitigationAttempts ?? []), response.cri])
    ]
  };
};

// ---- What counts as a mitigation ----

const isFromMitigatingCri = (mitigations: Mitigation[], credential: VerifiableCredential): boolean =>
  mitigations.some(({ cri }) => cri === credential.cri);

// A check mitigates when it passed, at a CRI the list names, and — where the entry names
// documents — on one of those documents.
const mitigates = (mitigations: Mitigation[], credential: VerifiableCredential): boolean =>
  credential.successful &&
  mitigations.some(
    ({ cri, documents }) =>
      cri === credential.cri &&
      (documents === undefined ||
        (credential.document !== undefined && documents.includes(credential.document)))
  );
