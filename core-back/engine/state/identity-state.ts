import { buildScores, matchProfile } from '../../../shared/gpg45';
import { outcomeOf } from '../../../shared/outcome';
import {
  CheckOutcome,
  CriId,
  Gpg45Scores,
  IdentityData,
  LevelOfConfidence,
  TargetProfiles,
  VerifiableCredential
} from '../../../shared/types';
import { Mitigation, mitigationsFor } from '../../config/ci-config';
import { GPG45_PROFILES } from '../../config/gpg45-profiles';
import { POLICY } from '../../config/policy';

// Where one contra-indicator stands: who raised it, what would clear it, and whether
// anything has.
export interface ContraIndicatorState {
  code: string;
  raisedBy: CriId;
  mitigations: Mitigation[];
  // The CRI whose check cleared it. Absent while it is outstanding.
  mitigatedBy?: CriId;
  // Mitigating CRIs the user has been to since it was raised without clearing it. Each
  // gets one go, so these are not offered again for it.
  failedMitigationAttempts: CriId[];
}

// Everything the engine knows from the credentials the user holds in EVCS, measured
// against what the policy asks of an identity at the requested level of confidence.
export interface IdentityState {
  levelOfConfidence: LevelOfConfidence;
  credentials: VerifiableCredential[];
  scores: Gpg45Scores;
  // Every contra-indicator raised, cleared or not.
  contraIndicators: ContraIndicatorState[];
  // The ones still to be cleared. There is no identity while there are any.
  outstandingContraIndicators: ContraIndicatorState[];
  identityData: Record<IdentityData, boolean>;
  missingIdentityData: IdentityData[];
  outstandingMandatoryCris: CriId[];
  targetProfiles: TargetProfiles;
  // The profile the user has reached: the first target profile the scores meet, once
  // nothing the policy requires is missing and no contra-indicator is left to clear.
  achievedProfile?: string;
}

export const buildIdentityState = (
  credentials: VerifiableCredential[],
  levelOfConfidence: LevelOfConfidence
): IdentityState => {
  const scores = buildScores(credentials);
  const identityData = collectedIdentityData(credentials);
  const targetProfiles = targetProfilesFor(levelOfConfidence, credentials);
  const succeeded = credentials.filter(countsAsDone).map(credential => credential.cri);
  const contraIndicators = contraIndicatorStates(credentials);

  // What still stands between the user and an identity, whatever their scores.
  const outstandingContraIndicators = contraIndicators.filter(
    ({ mitigatedBy }) => mitigatedBy === undefined
  );
  const missingIdentityData = POLICY.REQUIRED_IDENTITY_DATA.filter(data => !identityData[data]);
  const outstandingMandatoryCris = POLICY.MANDATORY_CRIS.filter(criId => !succeeded.includes(criId));
  const nothingOutstanding =
    outstandingContraIndicators.length === 0 &&
    missingIdentityData.length === 0 &&
    outstandingMandatoryCris.length === 0;

  return {
    levelOfConfidence,
    credentials,
    scores,
    contraIndicators,
    outstandingContraIndicators,
    identityData,
    missingIdentityData,
    outstandingMandatoryCris,
    targetProfiles,
    achievedProfile: nothingOutstanding ? matchProfile(targetProfiles, scores) : undefined
  };
};

// Every contra-indicator on the credentials, as the store has it. Whether one has been
// cleared, and which CRIs have been tried on it, is written onto the credential that raised
// it when later credentials arrive (see process-cri-response). The engine only reads that,
// and adds what the config says would clear it.
const contraIndicatorStates = (credentials: VerifiableCredential[]): ContraIndicatorState[] =>
  credentials.flatMap(credential =>
    (credential.contraIndicators ?? []).map(({ code, mitigatedBy, failedMitigationAttempts = [] }) => ({
      code,
      raisedBy: credential.cri,
      mitigations: mitigationsFor(code),
      ...(mitigatedBy !== undefined ? { mitigatedBy } : {}),
      failedMitigationAttempts: mitigatedBy !== undefined ? [] : failedMitigationAttempts
    }))
  );

// A fraud check that failed in a way the policy tolerates lets the user through on a
// profile that needs no fraud score. Otherwise only profiles with a fraud score count.
const isFraudScoreRequired = (credentials: VerifiableCredential[]): boolean =>
  !credentials.some(
    credential => credential.cri === CriId.FRAUD && credential.nonFatalFraudFailure === true
  );

const targetProfilesFor = (
  levelOfConfidence: LevelOfConfidence,
  credentials: VerifiableCredential[]
): TargetProfiles => {
  const fraudScoreRequired = isFraudScoreRequired(credentials);
  const profiles: TargetProfiles = {};

  for (const name of POLICY.PROFILES[levelOfConfidence] ?? []) {
    const profile = GPG45_PROFILES[name];
    if (fraudScoreRequired && profile.fraud <= 0) continue;
    profiles[name] = profile;
  }

  return profiles;
};

const collectedIdentityData = (
  credentials: VerifiableCredential[]
): Record<IdentityData, boolean> => {
  const collected = credentials.flatMap(credential => credential.collected);

  return {
    [IdentityData.NAME]: collected.includes(IdentityData.NAME),
    [IdentityData.DOB]: collected.includes(IdentityData.DOB),
    [IdentityData.ADDRESS]: collected.includes(IdentityData.ADDRESS)
  };
};

const countsAsDone = (credential: VerifiableCredential): boolean =>
  outcomeOf(credential) !== CheckOutcome.FAILED;
