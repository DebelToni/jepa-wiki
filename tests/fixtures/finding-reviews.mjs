// Isolated synthetic public records. Neither network nor a published catalogue is required.
export const snapshot = {id: 'a'.repeat(64)};
export const firstId = 'aaaaaaaa-0000-4000-8000-000000000001';
export const secondId = 'bbbbbbbb-0000-4000-8000-000000000002';
export const firstFinding = {
  id: 'f-0000000000000001', name: 'Latent planning on a tabletop benchmark', kind: 'experiment',
  question: 'Does the predictor improve planning on held-out objects?', prior: 'A frozen representation with a pixel-space goal.',
  intervention: 'Replace the pixel goal with a latent objective.', controls: 'Same 20 trajectories per task and the same inference budget.',
  result: 'Success rose from 40% to 60% over 20 trials.', knowledge: 'The objective changed the success rate on the tabletop benchmark.',
  consequence: 'Test held-out objects before scaling the policy.', uncertainty: 'The number of trials is small.', next_test: 'Repeat with independent seeds.',
  significance: 'fundamental', scope: 'within_setting_only', evidence: ['r1', 'r2'], result_evidence: ['r1'], source_finding_ids: [],
};
export const secondFinding = {
  ...firstFinding, id: 'f-0000000000000002', name: 'Formal reachability with deterministic dynamics', kind: 'theory',
  question: 'When is a goal reachable in a compressed representation?', intervention: 'Assume dynamics are deterministic and the encoding is injective.',
  controls: 'The argument does not include stochastic transitions.', result: 'Reachability is preserved under the stated assumptions.',
  prior: null, knowledge: 'Reachability depends on preserving distinct states in the encoding.', consequence: null,
  uncertainty: 'The result only covers deterministic dynamics.', next_test: null,
  significance: 'incremental', scope: 'formal_under_assumptions', evidence: ['r1'], result_evidence: ['r1'],
};
export const first = {
  work_id: firstId, title: 'Synthetic Paper A: Tabletop Planning Under Fixed Budgets', authors: ['Ada Example'], version: 'v3', arxiv_id: '9912.01234',
  finding_review: {
    rubric: 'findings-v1', revision: 'b'.repeat(64), assessment: 'independent_ai_read', human_reviewed: false,
    coverage: 'limited_source', limitations: 'The supplement was unavailable.', research: 'fundamental_advance', fundamental_ids: [firstFinding.id],
    application: 'application_attempt', application_basis: 'No realistic deployment was reported.', application_evidence: ['r2'], enabling_case: null,
    findings: [firstFinding], evidence: [
      {id: 'r1', source_url: 'https://arxiv.org/pdf/9912.01234v3', locator: 'Table 2', page: 7},
      {id: 'r2', source_url: 'https://arxiv.org/html/9912.01234v3#S4', locator: 'Section 4', page: null},
    ],
  },
  extraction: {
    summary: 'Historical extraction summary.', evidence: [{id: 'r1', source_url: 'https://arxiv.org/html/9912.01234v3#Legacy', locator: 'Legacy citation'}],
    findings: [{name: 'Experimental extraction entry', evidence: ['r1']}],
    contribution_review: {verdict: 'core_advance', contribution: 'Historical judgment text.'},
  },
};
export const second = {
  work_id: secondId, title: 'Synthetic Paper B: A Formal Treatment of Reachability', authors: ['Ben Example'], version: null,
  url: 'https://proceedings.mlr.press/v999/example99.html',
  finding_review: {...first.finding_review, revision: 'c'.repeat(64), coverage: 'normalized_text', limitations: null,
    fundamental_ids: [], research: 'no_substantive_contribution', application: 'not_applicable', application_basis: 'Formal result only.', application_evidence: ['r1'],
    findings: [secondFinding], evidence: [{id: 'r1', source_url: 'https://proceedings.mlr.press/v999/example99.html#theorem-1', locator: 'Theorem 1', page: null}]},
};
// Deliberately incomplete payload to exercise missing evidence without treating it as a refutation.
export const secondWithoutResultEvidence = {...second, finding_review: {...second.finding_review,
  findings: [{...secondFinding, result_evidence: []}]}};
export function findingResult(paper, finding = paper.finding_review.findings[0]) {
  const {work_id, title, version, arxiv_id, finding_review: review} = paper;
  return {work_id, title, version, arxiv_id, revision: review.revision, research: review.research, application: review.application,
    finding, evidence: review.evidence.filter(row => finding.evidence.includes(row.id))};
}
