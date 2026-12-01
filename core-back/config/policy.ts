import { CriId, IdentityData, LevelOfConfidence, Residency } from '../../shared/types';
import { UserConditions } from './cri-config';

// Limits a journey to the CRIs listed. `when` says which users it applies to, in the same
// terms as a CRI's requirements; left out, it applies to everyone. Where several apply, a
// CRI has to be allowed by all of them.
export interface Restriction {
  when?: UserConditions;
  allowedCris: CriId[];
}

// What an identity must have, whichever route got the user there.
export const POLICY: {
  PROFILES: Record<LevelOfConfidence, string[]>; // in order of preference
  MANDATORY_CRIS: CriId[];
  REQUIRED_IDENTITY_DATA: IdentityData[];
  RESTRICTIONS: Restriction[];
} = {
  PROFILES: {
    [LevelOfConfidence.LOW]: ['L1A'],
    [LevelOfConfidence.MEDIUM]: ['M1A', 'M1B', 'M2B', 'M1C'],
    [LevelOfConfidence.HIGH]: ['H1A']
  },
  MANDATORY_CRIS: [CriId.FRAUD],
  REQUIRED_IDENTITY_DATA: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
  RESTRICTIONS: [
    // Someone living abroad proves their identity through the app and nothing else. The
    // address and fraud checks are listed because the app alone does not make an identity.
    {
      when: { residency: [Residency.INTERNATIONAL] },
      allowedCris: [CriId.APP, CriId.ADDRESS, CriId.FRAUD]
    }
  ]
};
