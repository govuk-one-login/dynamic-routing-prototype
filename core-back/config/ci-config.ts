import { ContraIndicator, CriId, DocumentType } from '../../shared/types';

// One way to clear a contra-indicator: a successful check at this CRI, issued after the
// contra-indicator was raised. With documents listed, only a check on one of those counts.
export interface Mitigation {
  cri: CriId;
  documents?: DocumentType[];
}

// What clears each contra-indicator. Any one of the mitigations listed is enough, and the
// engine picks between them as it picks between any routes. An empty list — or a code that
// is not here at all — cannot be cleared, and ends the journey as soon as it is raised.
//
// This is not part of GPG45: a contra-indicator is a requirement of its own, on top of
// the scores an identity needs.
export const MITIGATIONS: Record<string, Mitigation[]> = {
  [ContraIndicator.FRAUD]: [{ cri: CriId.APP, documents: [DocumentType.UK_PASSPORT] }],
  [ContraIndicator.WEB_PASSPORT]: [{ cri: CriId.WEB_DL }],
  [ContraIndicator.WEB_DL]: [{ cri: CriId.WEB_PASSPORT }],
  [ContraIndicator.OPEN_BANKING]: [{ cri: CriId.KBV }, { cri: CriId.F2F }],
  [ContraIndicator.APP]: [],
  [ContraIndicator.F2F]: [],
  [ContraIndicator.BAV]: [],
  [ContraIndicator.DWP_KBV]: [],
  [ContraIndicator.NINO]: []
};

export const mitigationsFor = (contraIndicator: string): Mitigation[] =>
  MITIGATIONS[contraIndicator] ?? [];
