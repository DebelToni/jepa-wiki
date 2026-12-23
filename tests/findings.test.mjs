import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonHTML, resolveFinding} from '../public/findings.js';
import {compareRoute, evidenceLinks, findingKey, hasFindingsAPI, parseFindingKey} from '../public/finding-review.mjs';
import {renderPaper} from '../src/worker/paper.mjs';
import {findingResult, first, firstId, second, firstFinding, secondFinding, secondWithoutResultEvidence} from './fixtures/finding-reviews.mjs';

const keys = [first, second].map(paper => findingKey(findingResult(paper)));
const picks = keys.map(parseFindingKey);

test('feature gate is snapshot-aware; older and unknown review rubrics do not activate filters', () => {
  const endpoints = {finding_reviews: '/api/finding-reviews'};
  assert.equal(hasFindingsAPI({endpoints, coverage: {}}), false);
  assert.equal(hasFindingsAPI({endpoints, coverage: {finding_review: {rubric: 'unknown'}}}), false);
  assert.equal(hasFindingsAPI({endpoints, coverage: {finding_review: {rubric: 'findings-v1'}}}), true);
  for (const review of [undefined, null, {...first.finding_review, rubric: 'unknown'}]) {
    const html = renderPaper({paper: {...first, finding_review: review}}, null);
    assert.match(html, /No finding review is available/);
    assert.match(html, /Historical contribution review \(v1\)/);
    assert.doesNotMatch(html, /Findings were refuted|review-finding/);
  }
});

test('paper review comes first, independent of extraction; legacy citations stay in their own namespace', () => {
  const html = renderPaper({paper: first}, null);
  const start = html.indexOf('<section id="finding-review"');
  const end = html.indexOf('<section id="legacy"');
  assert.ok(start >= 0 && end > start);
  const review = html.slice(start, end);
  assert.match(review, /<dt>Research<\/dt><dd>Fundamental advance: <a href="#f-0000000000000001"/);
  assert.match(review, /<dt>Application<\/dt><dd>Application attempt/);
  assert.match(review, /Not human reviewed.*Limited source coverage/);
  assert.match(review, /<dt>Controls or comparisons<\/dt><dd>Same 20 trajectories/);
  assert.match(review, /<dt>Next test<\/dt><dd>Repeat with independent seeds/);
  assert.match(review, /pdf\/9912\.01234v3#page=7/);
  assert.match(review, /Result evidence/);
  assert.match(review, /id="f-0000000000000001"/);
  assert.ok(review.includes(`href="${compareRoute([keys[0]])}"`));
  assert.doesNotMatch(review, /#Legacy/);
  assert.match(html.slice(end), /#Legacy/);
  const noExtraction = renderPaper({paper: second}, null);
  assert.ok(noExtraction.includes(secondFinding.name));
  assert.doesNotMatch(noExtraction, /Metadata only|Legacy annotations/);
});

test('the five application checks have separate claims and review citations', () => {
  const application = Object.fromEntries(['operational_success', 'alternatives_fail', 'jepa_attribution', 'realistic_validation', 'robustness']
    .map(name => [name, {claim: `Evidence for ${name}`, evidence: ['r1']}]));
  const html = renderPaper({paper: {...first, finding_review: {...first.finding_review,
    application: 'enabling_application', enabling_case: application}}}, null);
  assert.match(html, /<dt>Application<\/dt><dd>Enabling application/);
  const checks = html.split('<summary>Enabling application evidence</summary>')[1].split('</details>')[0];
  for (const name of Object.keys(application)) assert.match(checks, new RegExp(`Evidence for ${name}`));
  assert.equal(checks.match(/pdf\/9912\.01234v3#page=7/g).length, 5);
});

test('comparison references preserve exact version and review revision, including a null version', () => {
  assert.equal(picks[1].version, null);
  assert.equal(resolveFinding(picks[0], [second, first]).finding, firstFinding);
  assert.equal(resolveFinding(picks[1], [second, first]).finding, secondFinding);
  assert.equal(parseFindingKey(`${keys[0]}.trailing`), null);
  assert.equal(parseFindingKey(keys[0].replace('v3', '<x>')), null);
  assert.equal(parseFindingKey(keys[0].replace(firstId, 'https://secret.local')), null);
  for (const paper of [{...first, version: 'v4'}, {...first, finding_review: {...first.finding_review, revision: 'd'.repeat(64)}},
    {...first, finding_review: {...first.finding_review, findings: []}}]) {
    assert.equal(resolveFinding(picks[0], [paper]), null);
    assert.match(comparisonHTML(picks, [paper, second]), /Pinned finding unavailable/);
    assert.doesNotMatch(comparisonHTML(picks, [paper, second]), /Success rose/);
  }
  const url = new URL(compareRoute(keys, new URLSearchParams({q: 'latent planning', offset: '20'}), true), 'https://jepa.wiki');
  assert.deepEqual(url.searchParams.getAll('compare'), keys);
  assert.equal(url.searchParams.get('q'), 'latent planning');
  assert.equal(url.searchParams.get('offset'), '20');
});

test('side by side comparison calls out scope, missing evidence and limits without inferring an agreement', () => {
  const html = comparisonHTML(picks, [secondWithoutResultEvidence, first]);
  assert.match(html, /Different demonstrated scopes/);
  assert.match(html, /Missing result evidence/);
  assert.match(html, /No agreement or contradiction is inferred/);
  assert.match(html, /Table 2/);
  assert.match(html, /Theorem 1/);
  assert.match(html, /No source evidence linked/);
  assert.match(html, /Not recorded in this review/);
  assert.ok(html.indexOf(firstFinding.name) < html.indexOf(secondFinding.name));
  assert.match(html, /<td headers="finding-col-0 compare-result">Success rose/);
  const changeScope = scope => ({...second, finding_review: {...second.finding_review, findings: [{...secondFinding, scope}]}});
  assert.match(comparisonHTML(picks, [first, changeScope('unclear')]), /Scope compatibility is unknown/);
  assert.match(comparisonHTML(picks, [first, changeScope(firstFinding.scope)]), /Check assumptions, controls, settings and measures/);
});

test('escape finding fields, redact private paths and never emit unsafe evidence destinations', () => {
  const unsafe = '<img src=x onerror=alert(1)> /home/synthetic/private.md';
  const paper = {...first, finding_review: {...first.finding_review, limitations: unsafe, findings: [
    {...firstFinding, name: unsafe, controls: unsafe},
  ], evidence: [{id: 'r1', source_url: 'https://hidden.local/private', locator: '<locator>'},
    {id: 'r2', source_url: 'javascript:doSomething()', locator: unsafe}]}};
  for (const html of [comparisonHTML(picks, [paper, second]), renderPaper({paper}, null)]) {
    assert.doesNotMatch(html, /<img src=x|hidden\.local|javascript:|\/home\/synthetic/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; \[path omitted\]/);
    assert.match(html, /&lt;locator&gt; \(source link unavailable\)/);
  }
  assert.equal(evidenceLinks(['missing'], []), 'Source evidence unavailable');
});
