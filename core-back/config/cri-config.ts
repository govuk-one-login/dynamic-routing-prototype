import { CRI_CHECKS } from '../../shared/checks';
import {
  CriCheck,
  CriId,
  DeviceAccess,
  DocumentType,
  IdentityData,
  Residency
} from '../../shared/types';

// What a user must have to use a CRI. Each line lists the acceptable alternatives: the
// user needs one of the documents, to live in one of the places, to have one of the devices.
// The policy uses the same shape to say which users a restriction applies to.
export interface UserConditions {
  documents?: DocumentType[];
  residency?: Residency[];
  device?: DeviceAccess[];
}

export interface CriConfig {
  id: CriId;
  enabled: boolean;
  // How much we like it: smaller is preferred. A route costs the sum of its CRIs' weights
  // and the cheapest route wins, so a CRI to use only when nothing else works gets a weight
  // larger than all the others added together. Also orders checks within a route.
  weight: number;
  successfulResults: CriCheck[]; // (max) scores this CRI provides
  needsIdentityData: IdentityData[]; // prerequisite identity data this CRI needs to perform its check
  collectsIdentityData: IdentityData[]; // identity data this CRI collects
  eligibility?: UserConditions;
}

// In order of weight, so the list reads from the most preferred CRI to the least.
export const CRI_CONFIG: CriConfig[] = [
  {
    id: CriId.APP,
    enabled: true,
    weight: 10,
    successfulResults: CRI_CHECKS[CriId.APP].successful,
    needsIdentityData: [],
    collectsIdentityData: CRI_CHECKS[CriId.APP].collectsIdentityData,
    eligibility: {
      documents: [
        DocumentType.UK_PASSPORT,
        DocumentType.NON_UK_PASSPORT_WITH_BIOMETRIC_CHIP,
        DocumentType.UK_DRIVING_LICENCE,
        DocumentType.UK_BRP
      ],
      device: [DeviceAccess.COMPATIBLE_PHONE]
    }
  },
  {
    id: CriId.WEB_PASSPORT,
    enabled: true,
    weight: 20,
    successfulResults: CRI_CHECKS[CriId.WEB_PASSPORT].successful,
    needsIdentityData: [],
    collectsIdentityData: CRI_CHECKS[CriId.WEB_PASSPORT].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.UK_PASSPORT]
    }
  },
  {
    id: CriId.WEB_DL,
    enabled: true,
    weight: 30,
    successfulResults: CRI_CHECKS[CriId.WEB_DL].successful,
    needsIdentityData: [],
    collectsIdentityData: CRI_CHECKS[CriId.WEB_DL].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.UK_DRIVING_LICENCE]
    }
  },
  {
    id: CriId.BAV,
    enabled: true,
    weight: 40,
    successfulResults: CRI_CHECKS[CriId.BAV].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.BAV].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.BANK_ACCOUNT]
    }
  },
  {
    id: CriId.NINO,
    enabled: true,
    weight: 50,
    successfulResults: CRI_CHECKS[CriId.NINO].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.NINO].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.NATIONAL_INSURANCE_NUMBER]
    }
  },
  {
    id: CriId.CLAIMED_IDENTITY,
    enabled: true,
    weight: 60,
    successfulResults: CRI_CHECKS[CriId.CLAIMED_IDENTITY].successful,
    needsIdentityData: [],
    collectsIdentityData: CRI_CHECKS[CriId.CLAIMED_IDENTITY].collectsIdentityData
  },
  {
    id: CriId.ADDRESS,
    enabled: true,
    weight: 70,
    successfulResults: CRI_CHECKS[CriId.ADDRESS].successful, // no scores
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB],
    collectsIdentityData: CRI_CHECKS[CriId.ADDRESS].collectsIdentityData
  },
  {
    id: CriId.FRAUD,
    enabled: true,
    weight: 80,
    // Planned on a clean pass: a result that raises a contra-indicator is not one to aim for.
    successfulResults: CRI_CHECKS[CriId.FRAUD].successful.filter(
      check => (check.contraIndicators ?? []).length === 0
    ),
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.FRAUD].collectsIdentityData
  },
  {
    id: CriId.OPEN_BANKING,
    enabled: true,
    weight: 90,
    successfulResults: CRI_CHECKS[CriId.OPEN_BANKING].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.OPEN_BANKING].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.ONLINE_BANKING]
    }
  },
  {
    id: CriId.DWP_KBV,
    enabled: true,
    weight: 100,
    successfulResults: CRI_CHECKS[CriId.DWP_KBV].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.DWP_KBV].collectsIdentityData,
    eligibility: {
      documents: [DocumentType.DWP_BENEFIT]
    }
  },
  {
    id: CriId.KBV,
    enabled: true,
    weight: 110,
    successfulResults: CRI_CHECKS[CriId.KBV].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.KBV].collectsIdentityData
  },
  // Weighs more than every other CRI put together, so a route through the Post Office is
  // only the best one when there is no route that avoids it.
  {
    id: CriId.F2F,
    enabled: true,
    weight: 1000,
    successfulResults: CRI_CHECKS[CriId.F2F].successful,
    needsIdentityData: [IdentityData.NAME, IdentityData.DOB, IdentityData.ADDRESS],
    collectsIdentityData: CRI_CHECKS[CriId.F2F].collectsIdentityData,
    eligibility: {
      documents: [
        DocumentType.EU_DRIVING_LICENCE,
        DocumentType.NON_UK_PASSPORT,
        DocumentType.NATIONAL_IDENTITY_CARD
      ]
    }
  }
];
