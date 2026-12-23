// Shared by the paper renderer and the finding browser. Review evidence is always local to one review.
export const rubric = 'findings-v1';
export const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const digest = /^[a-f0-9]{64}$/;
export const findingId = /^f-[a-f0-9]{16}$/;
export const versionId = /^v[1-9]\d*$/;
export const str = value => typeof value === 'string' ? value.trim() : '';
export const list = value => Array.isArray(value) ? value : [];
const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
export const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;

// Only emit HTTPS links with public-looking hosts and known public query parameters.
const publicQueries = {
  'github.com': {tab: /^(?:readme-ov-file|MIT-1-ov-file|Apache-2\.0-1-ov-file)$/},
  'openreview.net': {id: /^[\w-]{1,48}$/},
  'youtube.com': {list: /^[\w-]{1,64}$/, v: /^[\w-]{11}$/},
};
export function external(value) {
  const raw = str(value);
  if (!/^https:\/\//i.test(raw) || /[\s\x00-\x1f\x7f\\]/u.test(raw)) return null;
  try {
    const url = new URL(raw);
    const host = url.hostname.replace(/\.$/, '');
    if (url.username || url.password || url.port || !/^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/.test(host) ||
        /(^|\.)(?:localhost|local|internal|test|invalid|example|onion|lan|home|corp|ts\.net|toni\.foo)$/.test(host)) return null;
    const rules = publicQueries[host.replace(/^www\./, '')];
    for (const [param, value] of url.searchParams) {
      if (!rules || !Object.hasOwn(rules, param) || !rules[param].test(value)) return null;
    }
    if (/(?:^|[?&#])[^?&#]*=/.test(url.hash) && !/^#(?:page|t)=[\d:.]+$/.test(url.hash)) return null;
    return url;
  } catch {
    return null;
  }
}
export const clean = value => str(value).replace(/(?:https?:\/\/|(?:file|s3):\/\/|\/\/)[^\s<>"']+/gi, raw => external(raw) ? raw : '[link omitted]')
  .replace(/(^|[\s(="'])(?:\/(?:home|Users|tmp|private|var|srv|opt|run|mnt)\/|(?:\.\/)?runtime\/)[^\s<>"']+/g, '$1[path omitted]');
export const prose = value => esc(clean(value));

export const labels = {
  research: {fundamental_advance: 'Fundamental advance', no_substantive_contribution: 'No fundamental advance identified', insufficient_evidence: 'Insufficient evidence', context_only: 'Context only', not_reviewed: 'Not reviewed'},
  application: {not_applicable: 'Not applicable', application_attempt: 'Application attempt', enabling_application: 'Enabling application', insufficient_evidence: 'Insufficient evidence', not_reviewed: 'Not reviewed'},
  significance: {fundamental: 'Fundamental', incremental: 'Incremental', none: 'No substantive advance', insufficient_evidence: 'Insufficient evidence'},
  kind: {experiment: 'Experiment', theory: 'Theory', diagnostic: 'Diagnostic', construction: 'Construction', resource: 'Resource'},
  scope: {formal_under_assumptions: 'Formal result under assumptions', beyond_original_setting: 'Tested beyond original setting', within_setting_only: 'Tested within original setting only', untested: 'Untested', unclear: 'Unclear'},
};
export function label(group, value, fallback = 'Not recorded') {
  return Object.hasOwn(labels[group], value) ? labels[group][value] : fallback;
}
export const hasFindingsAPI = info => Boolean(info?.endpoints?.finding_reviews && info?.coverage?.finding_review?.rubric === rubric);
export const isReview = review => review?.rubric === rubric && digest.test(review.revision) && Array.isArray(review.findings);

export function findingKey({work_id, version, revision, finding}) {
  return typeof work_id === 'string' && uuid.test(work_id) &&
    (version == null || typeof version === 'string' && versionId.test(version)) &&
    typeof revision === 'string' && digest.test(revision) && typeof finding?.id === 'string' && findingId.test(finding.id)
    ? [work_id, version ?? '-', revision, finding.id].join('.') : null;
}
export function parseFindingKey(key) {
  const [work_id, token, revision, id, ...extra] = key.split('.');
  if (extra.length || !token) return null;
  const parts = {work_id, version: token === '-' ? null : token, revision, finding: {id}};
  return findingKey(parts) === key ? parts : null;
}
export function compareRoute(keys, filters = new URLSearchParams(), compare = false) {
  const params = new URLSearchParams(filters);
  for (const key of keys) params.append('compare', key);
  if (compare) params.set('view', 'compare');
  return '/findings/' + (params.size ? '?' + params : '');
}
export const paperFindingPath = (work, finding) => `/papers/${work}/#${finding}`;

export function evidenceItems(ids, records) {
  const byId = new Map(list(records).filter(row => typeof row?.id === 'string').map(row => [row.id, row]));
  return [...new Set(list(ids))].map(id => {
    const item = byId.get(id);
    const url = external(item?.source_url);
    const page = Number.isSafeInteger(item?.page) && item.page > 0 ? item.page : null;
    if (url && page && !url.hash && /\/(?:pdf|[^/]+\.pdf)(?:\/|$)/i.test(url.pathname)) url.hash = `page=${page}`;
    const locator = clean(item?.locator);
    // Keep the full machine locator on the link, but use the section or
    // numbered float as its label. Distinguish multiple links into one section.
    const heading = locator.match(/^(.+?) · element #[^·]+ · [\w-]+ block \d+$/u)?.[1];
    const caption = [page && `p. ${page}`, heading || locator].filter(Boolean).join(', ');
    return {href: url?.href, caption, locator};
  });
}
export function evidenceLinks(ids, records) {
  const rows = evidenceItems(ids, records);
  if (!rows.length) return 'No source evidence linked.';
  return rows.map(({href, caption, locator}, index) => {
    if (!href) return caption ? `${esc(caption)} (source link unavailable)` : 'Source evidence unavailable';
    const repeated = rows.filter(row => row.caption === caption).length > 1;
    const order = rows.slice(0, index + 1).filter(row => row.caption === caption).length;
    const label = order > 1 ? `[${order}]` : (caption || 'Source') + (repeated ? ' [1]' : '');
    const accessible = order > 1 ? ` aria-label="${esc(caption)} [${order}]"` : '';
    return `<a href="${esc(href)}" title="${esc(locator)}"${accessible}>${esc(label)}</a>`;
  }).join(' &middot; ');
}
export const additionalEvidence = finding => list(finding.evidence).filter(id => !list(finding.result_evidence).includes(id));
export const fieldText = value => prose(value) || 'Not recorded in this review.';
export const scientificFields = [
  ['question', 'Question'], ['prior', 'Prior work or alternative'], ['intervention', 'Intervention or assumptions'],
  ['controls', 'Controls or comparisons'], ['result', 'Result'], ['knowledge', 'What this adds'],
  ['consequence', 'What it changes'], ['uncertainty', 'Uncertainty'], ['next_test', 'Next test'],
];
export function resultEvidence(finding, evidence) {
  return `<span class="review-sources"><b>Result evidence:</b> ${evidenceLinks(finding.result_evidence, evidence)}</span>`;
}
export function findingFields(finding, evidence, preview = false) {
  const sourceIds = additionalEvidence(finding);
  return `<dl class="review-fields">${scientificFields.filter(([key]) => !preview || !['question', 'result'].includes(key)).map(([key, title]) =>
    `<dt>${title}</dt><dd>${fieldText(finding[key])}${key === 'result' ? resultEvidence(finding, evidence) : ''}</dd>`).join('')}${sourceIds.length ?
    `<dt>Other evidence</dt><dd>${evidenceLinks(sourceIds, evidence)}</dd>` : ''}</dl>`;
}
export const findingLabels = finding => ['kind', 'significance', 'scope'].map(group => label(group, finding[group])).join(' &middot; ');
