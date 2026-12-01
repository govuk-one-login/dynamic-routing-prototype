export enum IdentityData {
  NAME = 'NAME',
  DOB = 'DOB',
  ADDRESS = 'ADDRESS'
}

export enum ScoreType {
  STRENGTH = 'strength',
  VALIDITY = 'validity',
  FRAUD = 'fraud',
  ACTIVITY = 'activity',
  VERIFICATION = 'verification'
}

export enum LevelOfConfidence {
  LOW = 'P1',
  MEDIUM = 'P2',
  HIGH = 'P3'
}

export enum DocumentType {
  UK_PASSPORT = "UK passport",
  NON_UK_PASSPORT_WITH_BIOMETRIC_CHIP = "Non UK passport with biometric chip",
  NON_UK_PASSPORT = "Non UK passport",
  UK_DRIVING_LICENCE = "UK driving licence",
  EU_DRIVING_LICENCE = "EU driving licence",
  UK_BRP = "UK Biometric residence permit",
  UK_BRC = "UK Biometric residence card",
  UK_FWP = "UK Frontier worker permit",
  NATIONAL_IDENTITY_CARD = "National Identity Card",
  BANK_ACCOUNT = "UK bank account",
  ONLINE_BANKING = "Online banking",
  NATIONAL_INSURANCE_NUMBER = "National Insurance number",
  // Not a document, but asked about and held in the same way: something the user either
  // has or does not, which a CRI needs before they can use it.
  DWP_BENEFIT = "Universal Credit or PIP"
}

export enum Residency {
  UK = 'UK',
  INTERNATIONAL = 'INTERNATIONAL'
}

export enum DeviceAccess {
  COMPATIBLE_PHONE = 'COMPATIBLE_PHONE',
  NO_COMPATIBLE_PHONE = 'NO_COMPATIBLE_PHONE'
}

export interface UserCapabilities {
  // Where the user lives. No CRI needs it, but the policy can limit a journey by it.
  residency?: Residency;
  device?: DeviceAccess;
  // The documents the user has told us they have.
  documents: DocumentType[];
  // The documents the user was asked about and said they do not have. A document in
  // neither list has not been asked about yet.
  documentsNotHeld: DocumentType[];
  // "No" answers the user has given a second time, which are not asked about again.
  finalAnswers: { documents: DocumentType[]; device: boolean };
}

export enum CapabilityQuestionKind {
  DOCUMENTS = 'DOCUMENTS',
  DEVICE = 'DEVICE'
}

export type CapabilityQuestion =
  // Which of these documents does the user have? Any one of them is enough. With a single
  // document this is a yes/no question.
  | { kind: CapabilityQuestionKind.DOCUMENTS; documents: DocumentType[] }
  | { kind: CapabilityQuestionKind.DEVICE };

// The CRI to send the user to, and the document it is planned on where it takes several.
export interface CriOption {
  criId: CriId;
  document?: DocumentType;
  // The contra-indicators the user is being sent there to clear.
  mitigates?: string[];
}

// Something a route needs from the user that they have yet to tell us, and the CRI on the
// route that needs it.
export interface RouteNeed {
  question: CapabilityQuestion;
  criId: CriId;
  // The user has already said no to this once.
  retry?: boolean;
}

// One way to an identity, as the first thing it needs from the user. Where the route
// needs more than that — a second document for another check, or a phone as well as a
// document — the rest is in `alsoNeeds`, so it can all be asked together.
export interface RouteQuestion extends RouteNeed {
  document?: DocumentType;
  achieves: string;
  scores: Partial<Record<ScoreType, number>>;
  alsoNeeds?: RouteNeed[];
  // The document checks on the route that the user can already use, with nothing more to
  // ask. When every question in a batch has the same ones, the questions are not about
  // different ways to prove an identity but about how to finish the same one.
  usableDocumentCris?: CriId[];
  // The contra-indicators the CRI that needs the answer would clear.
  mitigates?: string[];
  // Where to send the user if they have everything the route needs. Absent when that
  // depends on which documents they have, and the engine has to be asked again.
  onYes?: CriOption;
}

export type AskOutcome = { option: CriOption } | { message: string };

export enum CriId {
  CLAIMED_IDENTITY = 'claimed-identity',
  APP = "app",
  F2F = "F2F",
  WEB_PASSPORT = 'web-passport',
  WEB_DL = 'web-dl',
  ADDRESS = 'address',
  FRAUD = 'fraud',
  KBV = 'kbv',
  DWP_KBV = 'dwp-kbv',
  BAV = 'bav',
  NINO = 'nino',
  OPEN_BANKING = 'open-banking'
}

// A contra-indicator a CRI can raise on a credential: a concern about the identity that
// has nothing to do with its GPG45 scores. One code for each CRI that raises them.
export enum ContraIndicator {
  FRAUD = 'CI-FRAUD',
  APP = 'CI-APP',
  WEB_PASSPORT = 'CI-WEB-PASSPORT',
  WEB_DL = 'CI-WEB-DL',
  F2F = 'CI-F2F',
  BAV = 'CI-BAV',
  DWP_KBV = 'CI-DWP-KBV',
  NINO = 'CI-NINO',
  OPEN_BANKING = 'CI-OPEN-BANKING'
}

export interface Evidence {
  strength: number;
  validity: number;
}

export interface Gpg45Scores {
  evidences: Evidence[];
  activity: number;
  fraud: number;
  verification: number;
}

export type TargetProfiles = Record<string, Gpg45Scores>;

export interface CriCheck {
  label: string;
  document?: DocumentType;
  scores: Partial<Record<ScoreType, number>>;
  biometricVerificationProcessLevel?: number;
  nonFatalFraudFailure?: boolean;
  // Raised alongside the result. The scores stand as they are: a contra-indicator is
  // judged separately from them.
  contraIndicators?: string[];
}

export interface CriChecks {
  collectsIdentityData: IdentityData[];
  successful: CriCheck[];
  failed: CriCheck[];
}

// A contra-indicator as it stands on the credential that raised it. When a later credential
// arrives, what it means for this contra-indicator is recorded here: that it cleared it, or
// that it came from a CRI that could have and did not.
export interface RaisedContraIndicator {
  code: string;
  // The CRI whose check cleared it. Absent while it is outstanding.
  mitigatedBy?: CriId;
  // Mitigating CRIs the user has been to since it was raised without clearing it.
  failedMitigationAttempts?: CriId[];
}

export interface VerifiableCredential {
  cri: CriId;
  check: string;
  successful: boolean;
  document?: DocumentType;
  scores: Partial<Record<ScoreType, number>>;
  biometricVerificationProcessLevel?: number;
  nonFatalFraudFailure?: boolean;
  collected: IdentityData[];
  contraIndicators: RaisedContraIndicator[];
}

// What the engine makes of a credential. A check can fail in a way the policy tolerates:
// it counts as done, though it scores nothing.
export enum CheckOutcome {
  PASSED = 'PASSED',
  FAILED = 'FAILED',
  TOLERATED = 'TOLERATED'
}

export interface CredentialStore {
  store: (userId: string, credential: VerifiableCredential) => void;
  fetch: (userId: string) => VerifiableCredential[];
  // Puts these in place of everything held for the user, in the order given.
  replace: (userId: string, credentials: VerifiableCredential[]) => void;
}

export interface EngineRequest {
  userId: string;
  capabilities: UserCapabilities;
  requiredLevelOfConfidence: LevelOfConfidence;
  attempted: CriId[];
}

// What a user's credentials amount to at a level of confidence. The engine does not send
// this with its answers; it comes from a stub endpoint that stands in for wherever a
// finished identity would be read from.
export interface IdentityResult {
  levelOfConfidence: LevelOfConfidence;
  // The profile met, or nothing if the credentials do not yet make an identity.
  profile?: string;
  scores: Gpg45Scores;
  credentials: VerifiableCredential[];
}

export enum Action {
  COMPLETE = 'COMPLETE',
  REDIRECT = 'REDIRECT',
  ASK = 'ASK',
  STOP = 'STOP'
}

export type EngineResult =
  | { action: Action.COMPLETE; message: string }
  | { action: Action.REDIRECT; option: CriOption }
  | { action: Action.ASK; questions: RouteQuestion[]; otherwise: AskOutcome }
  | { action: Action.STOP; message: string };

