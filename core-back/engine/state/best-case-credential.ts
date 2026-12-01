import { resolveScores } from '../../../shared/gpg45';
import { CriCheck, DocumentType, ScoreType, UserCapabilities } from '../../../shared/types';

// The most a CRI could award this user, and the document it would be awarded for. Routes
// are planned as if every CRI on them returns this.
export interface BestCaseCredential {
  scores: Partial<Record<ScoreType, number>>;
  document?: DocumentType;
}

// The strongest of the results the CRI could return. A document the user has confirmed
// holding wins over a higher-scoring one they may not have, so the app is planned on its
// driving licence check if that is all the user said they had.
export const bestCaseCredentialFor = (
  results: CriCheck[],
  capabilities: UserCapabilities
): BestCaseCredential => {
  const onHeldDocuments = results.filter(
    ({ document }) => document !== undefined && capabilities.documents.includes(document)
  );
  const [best] = [...(onHeldDocuments.length > 0 ? onHeldDocuments : results)].sort(strongestFirst);

  return { scores: best ? resolveScores(best) : {}, document: best?.document };
};

const strongestFirst = (a: CriCheck, b: CriCheck): number => {
  const [left, right] = [rank(a), rank(b)];
  return right[0] - left[0] || right[1] - left[1] || right[2] - left[2];
};

// Strength first, then validity, then everything the result awards added together.
const rank = (result: CriCheck): number[] => {
  const scores = resolveScores(result);
  const total = Object.values(scores).reduce((sum, score) => sum + (score ?? 0), 0);

  return [scores[ScoreType.STRENGTH] ?? -1, scores[ScoreType.VALIDITY] ?? -1, total];
};
