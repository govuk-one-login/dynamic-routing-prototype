// Core front in a terminal. It walks the same journey as the website, asks the same
// questions with the same answers (both come from the shared journey), and talks to the
// engine over HTTP in the same way. It knows nothing about how the engine decides: why a
// step was chosen is in the engine's own log, in the terminal the engine runs in.
import { randomUUID } from 'node:crypto';
import * as readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import {
  answerPage,
  askedOn,
  askEngine,
  createCoreBackClient,
  currentPage,
  failureNotice,
  identityShown,
  IdentityShown,
  LEVEL_QUESTION,
  LEVELS,
  Page,
  startSession,
  takeEngineResult
} from '../shared/journey/journey';
import * as terminal from '../shared/terminal';
import { Action } from '../shared/types';
import { answerOn, Say } from './prompts';
import { parseSelection, Prompter } from './selection';

const rl = readline.createInterface({ input, output });

const menu = (options: readonly string[]): string =>
  options
    .map((option, index) => `  ${terminal.dim(`${index + 1}`.padStart(2))}  ${option}`)
    .join('\n');

const ask = async (prompt: string, options: readonly string[]): Promise<number> => {
  while (true) {
    const answer = await rl.question(
      `${terminal.question(prompt)}\n${menu(options)}\n${terminal.cursor()}`
    );
    const index = parseInt(answer, 10) - 1;
    if (options[index] !== undefined) return index;
    console.log(terminal.warn('Invalid choice, try again.'));
  }
};

// A multiple-choice question: the user types the number of every option that applies, run
// together — 13 for the first and third. The last option is "none of the above", and the
// question is asked again if it is picked along with anything else.
const askMany = async (prompt: string, options: readonly string[]): Promise<number[]> => {
  const hint = terminal.dim('  Type the number of every one that applies, for example 13.');

  while (true) {
    const answer = await rl.question(
      `${terminal.question(prompt)}\n${menu(options)}\n${hint}\n${terminal.cursor()}`
    );
    const selection = parseSelection(answer, options.length);
    if ('selected' in selection) return selection.selected;
    console.log(terminal.warn(`${selection.error} Try again.`));
  }
};

const prompter: Prompter = { one: ask, many: askMany };

// Text on a page that is there to be read: the first line stands out, the rest follow it.
const say: Say = ([first, ...rest]) => {
  console.log(terminal.prompt(first));
  for (const line of rest) console.log(`  ${line}`);
};

// What the identity is made of, as the identity stub reports it. The website shows the
// same on its last page.
const printIdentity = ({ tag, banner, caption, title, identity }: IdentityShown) => {
  const { evidences, activity, fraud, verification } = identity.scores;

  console.log(terminal.banner(title.toUpperCase(), caption));
  console.log(terminal.dim(`  [${tag}] ${banner}\n`));

  console.log(terminal.rule('Scores'));
  console.log(
    `  evidence ${evidences.map(({ strength, validity }) => `${strength}/${validity}`).join(' + ') || 'none'}` +
      ` · activity ${activity} · fraud ${fraud} · verification ${verification}`
  );

  console.log(terminal.rule('Credentials held in EVCS'));
  for (const credential of identity.credentials) {
    const mark = credential.successful ? terminal.green('✔') : terminal.red('✘');
    console.log(`  ${mark} ${credential.cri} — ${credential.check}`);
  }
  console.log();
};

const isBatchPage = (page: Page): boolean => page.kind === 'choose-route' || page.kind === 'question';

const simulateJourney = async () => {
  console.log(terminal.banner('DYNAMIC IPV'));

  // The engine runs as its own process and holds EVCS. Each run is a new user, because the
  // engine keeps a user's credentials for as long as it is up.
  const engine = createCoreBackClient();
  console.log(
    terminal.dim(
      '  A CLI simulation of a dynamic identity journey.\n' +
        `  Engine: ${engine.url} — its terminal shows what it knew and why it chose each step.\n`
    )
  );

  const level = await answerOn(LEVEL_QUESTION, prompter, say);
  const requiredLevelOfConfidence = LEVELS[level && 'index' in level ? level.index : 0];

  let session = startSession(`user-${randomUUID().slice(0, 8)}`, requiredLevelOfConfidence);

  // Ask the engine before collecting anything. If the requested level of confidence is out
  // of reach for everyone there is no point putting the user through triage first.
  const feasibility = await askEngine(session, engine);
  if (feasibility.result.action === Action.STOP) {
    session = takeEngineResult(session, feasibility.result);
  } else {
    console.log(terminal.rule(`Triage — targeting ${requiredLevelOfConfidence}`));
  }

  let asked = 0;
  let cameFromBatch = false;

  for (;;) {
    const page = currentPage(session);

    // With nothing pending the engine is asked what comes next.
    if (page.kind === 'ask-engine') {
      if (++asked > 3) throw new Error('The engine keeps answering with nothing to do.');

      const { result } = await askEngine(session, engine);
      console.log(terminal.decision(result.action.toLowerCase()));
      session = takeEngineResult(session, result);
      cameFromBatch = false;
      continue;
    }

    asked = 0;

    if (page.kind === 'result') {
      const identity = await engine.identity(session.userId, session.requiredLevelOfConfidence);
      printIdentity(identityShown(identity));
      break;
    }

    // Where the user goes after a batch can come with the batch, saving a call.
    if (cameFromBatch && !isBatchPage(page)) {
      console.log(terminal.dim('\n  Carried in the batch — the engine was not asked again.'));
    }

    const notice = failureNotice(page, session.failed, session.raised);
    if (notice) console.log(`\n  ${terminal.warn(notice)}`);

    const submitted = await answerOn(askedOn(page), prompter, say);
    if (!submitted) break;

    cameFromBatch = isBatchPage(page);
    session = await answerPage(session, page, submitted, engine);
  }

  console.log();
  rl.close();
};

simulateJourney().catch(error => {
  console.error(`\n${terminal.warn(error instanceof Error ? error.message : String(error))}\n`);
  rl.close();
  process.exitCode = 1;
});
