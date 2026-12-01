import { ContraIndicator, CriChecks, CriId, DocumentType, IdentityData, ScoreType } from './types';

// The results each CRI's stub can return. A result that raises a contra-indicator keeps
// whatever scores it has: most are failed checks that score nothing, but the fraud check
// can pass and raise one.
export const CRI_CHECKS: Record<CriId, CriChecks> = {
  [CriId.CLAIMED_IDENTITY]: {
    collectsIdentityData: [IdentityData.NAME, IdentityData.DOB],
    successful: [{ label: 'Name and date of birth collected', scores: {} }],
    failed: []
  },
  [CriId.APP]: {
    collectsIdentityData: [IdentityData.NAME, IdentityData.DOB],
    successful: [
      {
        label: 'Passed DCMAW chipped passport check',
        document: DocumentType.UK_PASSPORT,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 3, [ScoreType.ACTIVITY]: 1 },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Passed DCMAW chipped passport check',
        document: DocumentType.NON_UK_PASSPORT_WITH_BIOMETRIC_CHIP,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 3, [ScoreType.ACTIVITY]: 1 },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Passed DCMAW driving licence check (M1B)',
        document: DocumentType.UK_DRIVING_LICENCE,
        scores: { [ScoreType.STRENGTH]: 3, [ScoreType.VALIDITY]: 2, [ScoreType.ACTIVITY]: 1 },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Passed BRP check',
        document: DocumentType.UK_BRP,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 3 },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Passed BRC check',
        document: DocumentType.UK_BRC,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 3 },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Passed BRC/FWP check',
        document: DocumentType.UK_FWP,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 3 },
        biometricVerificationProcessLevel: 3
      }
    ],
    failed: [
      {
        label: 'Failed DCMAW driving licence liveness/likeness check',
        document: DocumentType.UK_DRIVING_LICENCE,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.ACTIVITY]: 0
        }
      },
      {
        label: 'Failed DCMAW NFC chipped passport check with CI',
        document: DocumentType.UK_PASSPORT,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 0 },
        contraIndicators: [ContraIndicator.APP]
      },
      {
        label: 'Failed BRP check with CI',
        document: DocumentType.UK_BRP,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 0 },
        contraIndicators: [ContraIndicator.APP]
      },
      {
        label: 'Failed DCMAW driving licence biometric check with CI',
        document: DocumentType.UK_DRIVING_LICENCE,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.ACTIVITY]: 0
        },
        contraIndicators: [ContraIndicator.APP]
      }
    ]
  },
  [CriId.F2F]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed f2f passport check',
        document: DocumentType.UK_PASSPORT,
        scores: {
          [ScoreType.STRENGTH]: 4,
          [ScoreType.VALIDITY]: 2,
          [ScoreType.VERIFICATION]: 3
        },
        biometricVerificationProcessLevel: 3
      }
    ],
    failed: [
      {
        label: 'Failed f2f passport check',
        document: DocumentType.UK_PASSPORT,
        scores: {
          [ScoreType.STRENGTH]: 4,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.VERIFICATION]: 3
        },
        biometricVerificationProcessLevel: 3
      },
      {
        label: 'Failed f2f passport check with CI',
        document: DocumentType.UK_PASSPORT,
        scores: {
          [ScoreType.STRENGTH]: 4,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.VERIFICATION]: 3
        },
        biometricVerificationProcessLevel: 3,
        contraIndicators: [ContraIndicator.F2F]
      }
    ]
  },
  [CriId.WEB_PASSPORT]: {
    collectsIdentityData: [IdentityData.NAME, IdentityData.DOB],
    successful: [
      {
        label: 'Passed passport check (M1A)',
        document: DocumentType.UK_PASSPORT,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 2 }
      }
    ],
    failed: [
      {
        label: 'Failed passport check with CI',
        document: DocumentType.UK_PASSPORT,
        scores: { [ScoreType.STRENGTH]: 4, [ScoreType.VALIDITY]: 0 },
        contraIndicators: [ContraIndicator.WEB_PASSPORT]
      }
    ]
  },
  [CriId.WEB_DL]: {
    collectsIdentityData: [IdentityData.NAME, IdentityData.DOB],
    successful: [
      {
        label: 'Passed driving licence check',
        document: DocumentType.UK_DRIVING_LICENCE,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 2,
          [ScoreType.ACTIVITY]: 1
        }
      }
    ],
    failed: [
      {
        label: 'Failed driving licence check with CI',
        document: DocumentType.UK_DRIVING_LICENCE,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.ACTIVITY]: 0
        },
        contraIndicators: [ContraIndicator.WEB_DL]
      }
    ]
  },
  [CriId.BAV]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed Bank account verification (Stub)',
        document: DocumentType.BANK_ACCOUNT,
        scores: { [ScoreType.STRENGTH]: 3, [ScoreType.VALIDITY]: 2 }
      }
    ],
    failed: [
      {
        label: 'Failed Bank account verification with CI (Stub)',
        document: DocumentType.BANK_ACCOUNT,
        scores: { [ScoreType.STRENGTH]: 3, [ScoreType.VALIDITY]: 0 },
        contraIndicators: [ContraIndicator.BAV]
      }
    ]
  },
  [CriId.NINO]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed National Insurance Number - identity check evidence requested',
        document: DocumentType.NATIONAL_INSURANCE_NUMBER,
        scores: { [ScoreType.STRENGTH]: 2, [ScoreType.VALIDITY]: 2 }
      }
    ],
    failed: [
      {
        label: 'Failed National Insurance Number - identity check evidence requested',
        document: DocumentType.NATIONAL_INSURANCE_NUMBER,
        scores: { [ScoreType.STRENGTH]: 2, [ScoreType.VALIDITY]: 0 }
      },
      {
        label: 'Failed National Insurance Number with CI - identity check evidence requested',
        document: DocumentType.NATIONAL_INSURANCE_NUMBER,
        scores: { [ScoreType.STRENGTH]: 2, [ScoreType.VALIDITY]: 0 },
        contraIndicators: [ContraIndicator.NINO]
      }
    ]
  },
  [CriId.ADDRESS]: {
    collectsIdentityData: [IdentityData.ADDRESS],
    successful: [{ label: 'Address collected', scores: {} }],
    failed: []
  },
  [CriId.FRAUD]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed fraud check (M1A)',
        scores: { [ScoreType.FRAUD]: 2, [ScoreType.ACTIVITY]: 0 }
      },
      {
        label: 'Passed fraud check with activity history (M1B)',
        scores: { [ScoreType.FRAUD]: 2, [ScoreType.ACTIVITY]: 1 }
      },
      // The check is done and its scores count, but the concern it raised has to be
      // cleared before there is an identity.
      {
        label: 'Fraud check with CI',
        scores: { [ScoreType.FRAUD]: 1, [ScoreType.ACTIVITY]: 1 },
        contraIndicators: [ContraIndicator.FRAUD]
      },
      {
        label: 'Fraud check with CI (PEP)',
        scores: { [ScoreType.FRAUD]: 2, [ScoreType.ACTIVITY]: 1 },
        contraIndicators: [ContraIndicator.FRAUD]
      }
    ],
    failed: [
      // A failure the policy tolerates, as when the check cannot be run for someone living
      // abroad: the fraud check counts as done and M1C, which needs no fraud score, opens.
      {
        label: 'Failed fraud check (International) (M1C)',
        scores: {},
        nonFatalFraudFailure: true
      },
      {
        label: 'Failed fraud check (Unavailable) (M1C)',
        scores: {},
        nonFatalFraudFailure: true
      },
      // A failure the policy does not tolerate: the fraud check stays outstanding and no
      // profile without a fraud score is opened, so the identity cannot be reached.
      {
        label: 'Failed fraud check (FATAL)',
        scores: {}
      },
      // Fails outright as well as raising a concern, so clearing the concern would not help.
      {
        label: 'Failed fraud check with CI (Mortality)',
        scores: { [ScoreType.FRAUD]: 0, [ScoreType.ACTIVITY]: 0 },
        contraIndicators: [ContraIndicator.FRAUD]
      }
    ]
  },
  [CriId.OPEN_BANKING]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Open Banking success',
        document: DocumentType.ONLINE_BANKING,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 3,
          [ScoreType.VERIFICATION]: 2
        }
      }
    ],
    failed: [
      {
        label: 'Failed Open Banking check',
        scores: { [ScoreType.VERIFICATION]: 0 }
      },
      {
        label: 'Failed Open Banking check with CI',
        document: DocumentType.ONLINE_BANKING,
        scores: {
          [ScoreType.STRENGTH]: 3,
          [ScoreType.VALIDITY]: 0,
          [ScoreType.VERIFICATION]: 0
        },
        contraIndicators: [ContraIndicator.OPEN_BANKING]
      }
    ]
  },
  [CriId.KBV]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed verification (M1A) with checkDetails',
        scores: { [ScoreType.VERIFICATION]: 2 }
      }
    ],
    failed: [
      {
        label: 'Failed verification with failedCheckDetails',
        scores: { [ScoreType.VERIFICATION]: 0 }
      }
    ]
  },
  [CriId.DWP_KBV]: {
    collectsIdentityData: [],
    successful: [
      {
        label: 'Passed DWP KBV (Stub)',
        scores: { [ScoreType.VERIFICATION]: 2 }
      }
    ],
    failed: [
      {
        label: 'Failed DWP KBV with CI (Stub)',
        scores: { [ScoreType.VERIFICATION]: 0 },
        contraIndicators: [ContraIndicator.DWP_KBV]
      }
    ]
  }
};
