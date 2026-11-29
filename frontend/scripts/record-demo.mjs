// Automated demo video for the Kiroween submission (Playwright, 1280x800 WebM).
//
//   node scripts/record-demo.mjs <public-url> <seminar.png> <evidence-dir> <out-dir>
//
// Drives the PUBLIC deployment through the illustrated world: upload one
// synthetic screenshot, consent, real OpenAI analysis (1 call), real OpenAI
// planning (1 call), review the exact payload, approve, and run it through the
// SIMULATED tool connection. It ends with title cards built from the sanitized
// evidence of the separately authorized live Calendar event and Gmail draft.
// No credential is read; nothing real is written by this script.
import { chromium } from 'playwright';
import { readFileSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

const [BASE, SEMINAR, EVIDENCE, OUT] = process.argv.slice(2);
if (!BASE || !SEMINAR || !EVIDENCE || !OUT) {
  console.error('usage: record-demo.mjs <public-url> <seminar.png> <evidence-dir> <out-dir>');
  process.exit(2);
}
mkdirSync(OUT, { recursive: true });
const size = { width: 1280, height: 800 };
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: size, recordVideo: { dir: OUT, size } });
const page = await context.newPage();
const pause = (ms) => page.waitForTimeout(ms);

async function caption(text, ms = 2600) {
  await page.evaluate((t) => {
    let el = document.getElementById('demo-caption');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-caption';
      el.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:99999;max-width:980px;'
        + 'padding:12px 20px;border-radius:12px;background:rgba(18,10,30,.88);color:#f6e7c8;font:600 20px/1.35 system-ui;'
        + 'box-shadow:0 6px 24px rgba(0,0,0,.45);text-align:center;pointer-events:none';
      document.body.appendChild(el);
    }
    el.textContent = t;
  }, text);
  await pause(ms);
}

async function card(title, lines, ms = 6500) {
  const items = lines.map((l) => `<li>${l}</li>`).join('');
  await page.setContent(`<!doctype html><html><body style="margin:0;height:100vh;display:grid;place-items:center;
    background:radial-gradient(circle at 30% 20%,#3a2450,#120a1e 70%);color:#f6e7c8;font-family:system-ui">
    <div style="max-width:1020px;padding:40px"><h1 style="font-size:40px;margin:0 0 18px;color:#f3cd8c">${title}</h1>
    <ul style="font-size:22px;line-height:1.55;padding-left:24px">${items}</ul></div></body></html>`);
  await pause(ms);
}

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

try {
  await card('Screenshot Graveyard', [
    'Screenshots finish their unfinished business.',
    'Real AI reads one screenshot only after you consent, proposes actions, and nothing runs until you approve the exact payload and press Run.',
    'Public demo: real OpenAI analysis, simulated Calendar / Gmail / Notion (clearly labelled).',
  ], 5500);

  await page.goto(`${BASE}/?view=world`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-testid="lumi"]');
  await caption('The illustrated graveyard. Lumi guides you through six rooms.', 3200);

  // Simulated app connection (the public demo has no real accounts).
  await page.getByRole('button', { name: 'Portal Hall' }).click();
  await caption('Portal Hall: connect a SIMULATED Google Calendar (no real account in the public demo).');
  const connect = page.getByRole('region', { name: 'App connections' }).getByRole('button', { name: 'Connect' }).first();
  await connect.click();
  await pause(1500);
  await page.keyboard.press('Escape');
  await pause(800);

  // Upload one synthetic screenshot.
  await page.getByRole('button', { name: 'Upload Well' }).click();
  await caption('Upload Well: bury a synthetic seminar screenshot. Originals are write-once and checksummed.');
  await page.getByLabel('Choose screenshot files').setInputFiles(SEMINAR);
  await page.getByText(/Summoned 1 screenshot ghost/).waitFor({ timeout: 30000 });
  await caption('Nothing is sent to the AI yet: consent comes first, per screenshot.');
  await page.getByRole('button', { name: /Review AI consent for/ }).click();
  await pause(1200);

  const card1 = page.getByTestId('action-card');
  const openConsent = card1.getByRole('button', { name: 'Open AI interpretation and consent' });
  if (await openConsent.isVisible().catch(() => false)) await openConsent.click();
  await caption('The disclosure says exactly what is sent to OpenAI. Allow AI processing for this screenshot only.', 3200);
  await card1.getByRole('button', { name: 'Allow AI processing' }).click();
  await pause(1200);
  await caption('Revive: one real OpenAI call. Lumi shows Analyzing while it works.', 1800);
  await card1.getByRole('button', { name: /Revive with (Fake )?AI/ }).click();
  await card1.getByText('Visible facts').waitFor({ timeout: 90000 });
  await card1.getByText('Visible facts').scrollIntoViewIfNeeded();
  await caption('Grounded result: category, epitaph and the facts actually visible. It never claims to know why you saved it.', 4200);

  await caption('Plan actions: a second real OpenAI call proposes tools from a fixed catalog.', 1800);
  await card1.getByRole('button', { name: 'Plan actions' }).click();
  await card1.getByTestId('plan-rationale').waitFor({ timeout: 90000 });
  await card1.getByTestId('plan-rationale').scrollIntoViewIfNeeded();
  await caption('The planner chose a calendar event with the date, time and time zone it could actually read.', 4000);
  const exact = card1.getByText(/Exact data that would be sent/).first();
  if (await exact.isVisible().catch(() => false)) {
    await exact.click();
    await exact.scrollIntoViewIfNeeded();
    await caption('You review the EXACT payload. No guests, no notifications, nothing invented.', 4000);
  }

  // Missing details are never guessed: if the plan lacks a required field,
  // the viewer sees it and the demo fills it in openly as a user edit.
  const approveBtn = card1.getByRole('button', { name: 'Approve this version' });
  const problems = card1.locator('.sg-plan__problems li');
  if (await problems.count() > 0 && await card1.getByLabel('End time (HH:MM)').count() > 0) {
    await problems.first().scrollIntoViewIfNeeded();
    await caption('A required detail is missing, so approval is blocked. The user fills it in; that saves a new version.', 3600);
    const endTime = card1.getByLabel('End time (HH:MM)');
    if (!(await endTime.inputValue())) await endTime.fill('16:30');
    await card1.getByRole('button', { name: 'Save changes as a new version' }).click();
    await pause(2500);
  }
  const reviewed = card1.getByLabel(/I reviewed version/);
  if (await reviewed.isVisible().catch(() => false) && await approveBtn.count() > 0 && (await card1.locator('.sg-plan__problems li').count()) === 0) {
    await reviewed.scrollIntoViewIfNeeded();
    await reviewed.check();
    await caption('Approve this exact version. Approving runs nothing.', 2200);
    await approveBtn.click();
    const confirm = card1.getByLabel(/Create this in .* now/).first();
    await confirm.waitFor({ timeout: 30000 });
    await confirm.scrollIntoViewIfNeeded();
    await confirm.check();
    await caption('Run needs its own confirmation. Here it goes to the simulated app, labelled as simulated.', 2600);
    await card1.getByRole('button', { name: 'Run' }).first().click();
    await pause(4000);
    await caption('Running it again is refused: executions are deduplicated and never retried blindly.', 3500);
  } else {
    await caption('This plan still needs your input before it can be approved (missing details are never guessed).', 4000);
  }

  // Evidence of the separately authorized live writes (dedicated test account).
  const cal = JSON.parse(readFileSync(join(EVIDENCE, '5a3b-calendar.json'), 'utf8'));
  const gm = JSON.parse(readFileSync(join(EVIDENCE, '5a3b-gmail.json'), 'utf8'));
  await card('Verified live writes (dedicated test Google account)', [
    `Google Calendar event <b>${esc(cal.event.summary)}</b>, ${esc(cal.event.start.dateTime)} → ${esc(cal.event.end.dateTime)} (${esc(cal.event.start.timeZone)})`,
    `Independently read back: delivery marker matches the ledger = <b>${cal.delivery_marker_matches_ledger}</b>; guests invited: none`,
    `Gmail draft to <b>${esc(gm.draft.to)}</b>: "${esc(gm.draft.subject)}"`,
    `Read back: recipient, subject and body match the approved payload = <b>${gm.independently_verified}</b>; labels: ${esc(gm.labels.join(', '))} (never sent)`,
    'Each write was separately authorized, approved by exact version and run once.',
  ], 9000);
  await card('Safety by design', [
    'Consent before any AI call · exact-payload approval · separate Run · deduplicated executions',
    'Unknown outcomes are never retried · credentials are hidden from AI text and blocked from payloads',
    'Notion: execution stays blocked because its permission cannot be verified (fail-closed, no override)',
    'Built with Kiro: specs, steering and hooks drove every phase.',
  ], 7000);
} finally {
  await context.close();
  await browser.close();
  const webm = readdirSync(OUT).filter((f) => f.endsWith('.webm')).sort().pop();
  if (webm) renameSync(join(OUT, webm), join(OUT, 'screenshot-graveyard-demo.webm'));
  console.log('video:', join(OUT, 'screenshot-graveyard-demo.webm'));
}
