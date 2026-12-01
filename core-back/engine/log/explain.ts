// What the engine prints about each request: everything it knew, laid out as tables, and
// what it decided. This is the only place the engine draws anything, and nothing in the
// engine's own logic calls it — the server hands it a finished decision.
import { holdsDocument, isFinalDocument } from '../../../shared/capabilities';
import { evidenceIsSatisfactory, resolveScores } from '../../../shared/gpg45';
import {
  Column,
  amber,
  banner,
  bold,
  cyan,
  decision,
  dim,
  green,
  plain,
  red,
  rule,
  table,
  truncate
} from '../../../shared/terminal';
import {
  Action,
  AskOutcome,
  CapabilityQuestion,
  CapabilityQuestionKind,
  CheckOutcome,
  CriOption,
  DocumentType,
  EngineRequest,
  EngineResult,
  Evidence,
  Gpg45Scores,
  RouteQuestion,
  ScoreType,
  TargetProfiles,
  UserCapabilities,
  VerifiableCredential
} from '../../../shared/types';
import { Decision } from '../engine';
import { CriAvailability, CriState } from '../state/cri-state';
import { ContraIndicatorState } from '../state/identity-state';

// What the engine answered.
const decided = (result: EngineResult): string[] => {
  switch (result.action) {
    case Action.COMPLETE:
      return [decision(`complete — ${result.message}`)];

    case Action.STOP:
      return [decision(`stop — ${result.message}`)];

    case Action.ASK:
      return [
        decision(`ask the user — ${result.questions.length} question(s) in one batch`),
        rule('Questions in this batch, in the order they are asked'),
        ...routeQuestions(result.questions, result.otherwise)
      ];

    case Action.REDIRECT:
      return [decision(`redirect — to ${result.option.criId}`), ...redirect(result.option)];
  }
};

const nothingAnswered = ({ device, documents, documentsNotHeld }: UserCapabilities): boolean =>
  device === undefined && documents.length === 0 && documentsNotHeld.length === 0;

// Everything the engine knew when it answered, then the answer, as lines to print. The
// point is that the decision should be explainable from what is printed above it.
//
// A request about a user nothing is known of yet — the check a front end makes before it
// asks anything — gets the answer alone.
export const explain = (request: EngineRequest, { state, result }: Decision): string[] => {
  const { identity, cris } = state;
  const heading = banner(
    'NEXT STEP',
    `${request.requiredLevelOfConfidence} · ${request.userId} · ${identity.credentials.length} VC(s)`
  );

  if (identity.credentials.length === 0 && nothingAnswered(state.capabilities)) {
    return [heading, dim('  Nothing is known about this user yet.'), ...decided(result), ''];
  }

  return [
    heading,
    rule('Scores held, against every target profile'),
    ...identityScores(identity.scores, identity.targetProfiles),
    rule(`EVCS — ${identity.credentials.length} credential(s)`),
    ...credentials(identity.credentials),
    ...(identity.contraIndicators.length > 0
      ? [
          rule('Contra-indicators — who raised each, and what clears it'),
          ...contraIndicators(identity.contraIndicators)
        ]
      : []),
    rule('Capabilities the front end sent'),
    ...capabilities(state.capabilities),
    rule('CRI availability — weight, state, and the most each could award'),
    ...availability(cris),
    ...decided(result),
    ''
  ];
};

// One line for a credential that has just been stored: what to make of its check, any
// contra-indicators it raises, and any it cleared on the credentials already held.
export const explainStored = (
  userId: string,
  credential: VerifiableCredential,
  { outcome, mitigated, raised }: { outcome: CheckOutcome; mitigated: string[]; raised: string[] }
): string => {
  return (
    `  ${dim(`stored for ${userId}:`)} ${credential.cri} — ${credential.check} ` +
    `${outcome === CheckOutcome.PASSED ? green(outcome) : red(outcome)}` +
    (raised.length > 0 ? ` ${amber(`raises ${raised.join(', ')}`)}` : '') +
    (mitigated.length > 0 ? ` ${green(`clears ${mitigated.join(', ')}`)}` : '')
  );
};

const SCORES: { type: ScoreType; label: string }[] = [
  { type: ScoreType.STRENGTH, label: 'S' },
  { type: ScoreType.VALIDITY, label: 'V' },
  { type: ScoreType.ACTIVITY, label: 'A' },
  { type: ScoreType.FRAUD, label: 'F' },
  { type: ScoreType.VERIFICATION, label: 'Ve' }
];

const SCORE_COLUMNS: Column[] = SCORES.map(({ label }) => ({ header: label, align: 'right' }));

const scoreCells = (scores: Partial<Record<ScoreType, number>>): string[] =>
  SCORES.map(({ type }) => {
    const score = scores[type];
    return score === undefined ? dim('·') : score === 0 ? dim('0') : String(score);
  });

const SINGLE_SCORES = [
  { key: 'activity', label: 'A' },
  { key: 'fraud', label: 'F' },
  { key: 'verification', label: 'Ve' }
] as const;

const evidenceLabel = (evidence: Evidence): string => `${evidence.strength}/${evidence.validity}`;

const evidencesLabel = (evidences: Evidence[]): string => evidences.map(evidenceLabel).join(' + ');

const identityScores = (current: Gpg45Scores, targets: TargetProfiles): string[] => {
  const held = SINGLE_SCORES.map(({ key }) =>
    current[key] === 0 ? dim('0') : bold(String(current[key]))
  );

  const rows: string[][] = [
    [
      bold('you have'),
      current.evidences.length === 0 ? dim('none') : bold(evidencesLabel(current.evidences)),
      ...held,
      ''
    ]
  ];

  for (const [name, profile] of Object.entries(targets)) {
    const evidenceMet = evidenceIsSatisfactory(profile.evidences, current.evidences);
    const required = evidencesLabel(profile.evidences);

    const cells = SINGLE_SCORES.map(({ key }) => {
      if (profile[key] === 0) return dim('·');
      return current[key] >= profile[key] ? green(String(profile[key])) : red(String(profile[key]));
    });

    const short = [
      ...(evidenceMet ? [] : [red(`S/V ${required}`)]),
      ...SINGLE_SCORES.filter(({ key }) => current[key] < profile[key]).map(({ key, label }) =>
        red(`${label} ${profile[key]}`)
      )
    ];

    const status = short.length === 0 ? green('✔ met') : dim('short of ') + short.join(dim(', '));

    rows.push([dim(name), evidenceMet ? green(required) : red(required), ...cells, status]);
  }

  return table(
    [
      { header: 'profile' },
      { header: 'S/V' },
      ...SINGLE_SCORES.map(({ label }) => ({ header: label, align: 'right' as const })),
      { header: '' }
    ],
    rows
  );
};

const credentials = (stored: VerifiableCredential[]): string[] => {
  if (stored.length === 0) return [dim('  empty — no credentials issued yet')];

  const rows = stored.map((credential, index) => [
    dim(String(index + 1)),
    credential.cri,
    credential.successful ? green('✔') : red('✘'),
    truncate(credential.check, 36),
    credential.document ?? dim('—'),
    ...scoreCells(resolveScores(credential)),
    credential.collected.length === 0
      ? dim('—')
      : dim(credential.collected.join(' ')),
    (credential.contraIndicators ?? []).length === 0
      ? dim('—')
      : (credential.contraIndicators ?? [])
          .map(({ code, mitigatedBy }) => (mitigatedBy ? green(`${code} ✔`) : red(code)))
          .join(' ')
  ]);

  return table(
    [
      { header: '#', align: 'right' },
      { header: 'cri' },
      { header: '' },
      { header: 'check' },
      { header: 'document' },
      ...SCORE_COLUMNS,
      { header: 'collected' },
      { header: 'cis' }
    ],
    rows
  );
};

const AVAILABILITY: Record<CriAvailability, { icon: string; label: string; paint: (text: string) => string }> = {
  [CriAvailability.AVAILABLE]: { icon: '✔', label: 'available', paint: green },
  [CriAvailability.NOT_ASKED]: { icon: '?', label: 'not asked', paint: amber },
  [CriAvailability.SECOND_CHANCE]: { icon: '↻', label: 'second chance', paint: cyan },
  [CriAvailability.RULED_OUT]: { icon: '✘', label: 'ruled out', paint: red }
};

const stateLegend = (): string =>
  `  ${[
    green('✔ available'),
    amber('? not asked'),
    cyan('↻ second chance'),
    red('✘ ruled out'),
    dim('· attempted')
  ].join(dim('  ·  '))}`;

// A mitigation in words: "app with UK passport".
const mitigationLabel = ({ cri, documents }: ContraIndicatorState['mitigations'][number]): string =>
  documents ? `${cri} with ${documents.join(' / ')}` : cri;

const contraIndicators = (raised: ContraIndicatorState[]): string[] =>
  table(
    [{ header: 'ci' }, { header: 'raised by' }, { header: 'status' }, { header: 'cleared by' }],
    raised.map(({ code, raisedBy, mitigations, mitigatedBy, failedMitigationAttempts }) => [
      code,
      raisedBy,
      mitigatedBy !== undefined
        ? green(`✔ cleared by ${mitigatedBy}`)
        : mitigations.length === 0
          ? red('✘ cannot be mitigated')
          : amber('! outstanding'),
      mitigations.length === 0
        ? dim('—')
        : mitigations
            .map(mitigation =>
              failedMitigationAttempts.includes(mitigation.cri)
                ? dim(`${mitigationLabel(mitigation)} (used)`)
                : mitigationLabel(mitigation)
            )
            .join(dim(' or '))
    ])
  );

const availability = (results: CriState[]): string[] => {
  // Ordered by weight, which is the order the engine prefers them in.
  const ordered = [...results].sort((a, b) => a.cri.weight - b.cri.weight);

  const toRow = (result: CriState): string[] => {
    // The engine's own view, which reopens a CRI that has a contra-indicator to clear.
    const done = result.closed;
    const { icon, label, paint } = AVAILABILITY[result.availability];
    // Colour codes cannot nest, so an attempted row is flattened before being dimmed.
    const faint = (cell: string) => dim(plain(cell));

    return [
      done ? faint(result.cri.id) : result.cri.id,
      dim(String(result.cri.weight)),
      done ? dim('·') : paint(icon),
      done ? dim('attempted') : paint(label),
      ...scoreCells(maxOf(result)).map(cell => (done ? faint(cell) : cell)),
      dim(truncate(why(result), 46))
    ];
  };

  return [
    stateLegend(),
    '',
    ...table(
      [
        { header: 'cri' },
        { header: 'wt', align: 'right' },
        { header: '' },
        { header: 'status' },
        ...SCORE_COLUMNS,
        { header: 'why' }
      ],
      ordered.map(toRow)
    )
  ];
};

// Why a CRI stands where it does: what it is there to mitigate, then why it is ruled out
// or what it is waiting on.
const why = ({ mitigates, reason }: CriState): string =>
  [mitigates.length > 0 ? `clears ${mitigates.join(', ')}` : undefined, reason]
    .filter(Boolean)
    .join(' — ');

// The best each CRI could award, so the availability table doubles as a view of what is
// still on the table score-wise.
const maxOf = (result: CriState): Partial<Record<ScoreType, number>> => {
  const scores: Partial<Record<ScoreType, number>> = {};

  for (const check of result.cri.successfulResults) {
    for (const [type, score] of Object.entries(resolveScores(check))) {
      const key = type as ScoreType;
      scores[key] = Math.max(scores[key] ?? 0, score as number);
    }
  }

  return scores;
};

const answer = (value: boolean | undefined, final = false): string =>
  value === undefined
    ? dim('not asked')
    : value
      ? green('yes')
      : final
        ? red('no — confirmed twice')
        : red('no');

// What a route question asks about, so the table shows which answer each row is waiting on.
const asksAbout = (question: CapabilityQuestion): string =>
  question.kind === CapabilityQuestionKind.DOCUMENTS
    ? question.documents.join(' / ')
    : 'compatible phone';

const capabilities = (bundle: UserCapabilities): string[] => {
  const rows: string[][] = [
    ['residency', bundle.residency === undefined ? dim('not asked') : cyan(bundle.residency)],
    [
      'device',
      bundle.device === undefined
        ? dim('not asked')
        : bundle.finalAnswers.device
          ? red(`${bundle.device} — confirmed twice`)
          : cyan(bundle.device)
    ],
    // Documents the user has not been asked about are left out.
    ...Object.values(DocumentType)
      .filter(type => holdsDocument(bundle, type) !== undefined)
      .map(type => [type, answer(holdsDocument(bundle, type), isFinalDocument(bundle, type))])
  ];

  return table([{ header: 'capability' }, { header: 'answer' }], rows);
};

const clearsLabel = (mitigates?: string[]): string =>
  mitigates && mitigates.length > 0 ? amber(mitigates.join(' ')) : dim('—');

// The CRI the engine is sending the user to, and the document it is planned on.
const redirect = (option: CriOption): string[] =>
  table(
    [{ header: 'cri' }, { header: 'document' }, { header: 'clears' }],
    [[option.criId, option.document ?? dim('—'), clearsLabel(option.mitigates)]]
  );

const routeQuestions = (questions: RouteQuestion[], otherwise: AskOutcome): string[] => {
  const rows = questions.map((entry, index) => [
    dim(String(index + 1)),
    // Everything the way needs, and every check that needs it, joined with "+".
    truncate([entry, ...(entry.alsoNeeds ?? [])].map(need => asksAbout(need.question)).join(' + '), 40),
    [...new Set([entry.criId, ...(entry.alsoNeeds ?? []).map(need => need.criId)])].join(' + '),
    green(entry.achieves),
    ...scoreCells(entry.scores),
    entry.document ?? dim('—'),
    entry.retry === true ? cyan('↻ second chance') : dim('—'),
    clearsLabel(entry.mitigates),
    entry.onYes === undefined
      ? amber('ask engine again')
      : green(`redirect → ${entry.onYes.criId}`)
  ]);

  const outcome =
    'option' in otherwise
      ? green(`redirect → ${otherwise.option.criId}`)
      : red(`stop — ${otherwise.message}`);

  return [
    ...table(
      [
        { header: '#', align: 'right' },
        { header: 'asks about' },
        { header: 'unlocks' },
        { header: 'reaches' },
        ...SCORE_COLUMNS,
        { header: 'document' },
        { header: '' },
        { header: 'clears' },
        { header: 'on yes' }
      ],
      rows
    ),
    '',
    `  ${dim('every answer no:')} ${outcome}`
  ];
};
