import { IdentityData } from '../../../shared/types';
import { CRI_CONFIG } from '../../config/cri-config';
import { CriState } from '../state/cri-state';

type Collected = Record<IdentityData, boolean>;

// Puts the chosen CRIs in the order to visit them, so each runs only once the identity
// data it needs has been collected by an earlier one. Returns undefined when no such order
// exists — eg. a bank account check with nothing in the set to collect a name and date of
// birth.
export const orderCris = (chosen: CriState[], collected: Collected): CriState[] | undefined => {
  const remaining = [...chosen];
  const ordered: CriState[] = [];
  let have = collected;

  while (remaining.length > 0) {
    const next = remaining
      .filter(step => hasIdentityDataFor(step, have))
      .reduce<CriState | undefined>(
        (first, step) => (first === undefined || runsBefore(step, first) ? step : first),
        undefined
      );

    if (!next) return undefined;

    remaining.splice(remaining.indexOf(next), 1);
    ordered.push(next);
    have = identityDataAfter([next], have);
  }

  return ordered;
};

// The identity data held once these CRIs have run on top of what was already collected.
export const identityDataAfter = (steps: CriState[], collected: Collected): Collected => {
  const after = { ...collected };

  for (const step of steps) {
    for (const data of step.cri.collectsIdentityData) after[data] = true;
  }

  return after;
};

const hasIdentityDataFor = (step: CriState, collected: Collected): boolean =>
  step.cri.needsIdentityData.every(data => collected[data]);

// Which CRI goes first when several are ready: one that mitigates a contra-indicator, so
// the user deals with it as soon as they can; then mandatory CRIs, then the order the
// config's weights declare, then the order they are declared in.
const runsBefore = (a: CriState, b: CriState): boolean => {
  if (isMitigating(a) !== isMitigating(b)) return isMitigating(a);
  if (a.mandatory !== b.mandatory) return a.mandatory;
  if (a.cri.weight !== b.cri.weight) return a.cri.weight < b.cri.weight;
  return CRI_CONFIG.indexOf(a.cri) < CRI_CONFIG.indexOf(b.cri);
};

const isMitigating = (step: CriState): boolean => step.mitigates.length > 0;
