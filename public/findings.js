import {fillCategory} from './topics.js';
import {additionalEvidence, clean, compareRoute, digest, esc, evidenceItems, evidenceLinks, fieldText,
  findingFields, findingKey, findingLabels, hasFindingsAPI, isReview, label, labels, link,
  paperFindingPath, parseFindingKey, resultEvidence, scientificFields, uuid} from './finding-review.mjs';

const pageSize = 20;
const filters = ['q', 'category', 'significance', 'kind', 'research', 'application'];
const endpoint = '/api/finding-reviews';
const validCount = n => Number.isSafeInteger(n) && n >= 0;

export function resolveFinding(pick, papers) {
  const paper = papers.find(row => row?.work_id === pick.work_id);
  const review = paper?.finding_review;
  if (!isReview(review) || review.revision !== pick.revision || (paper.version ?? null) !== pick.version) return null;
  const finding = review.findings.find(row => row?.id === pick.finding.id);
  return finding ? {...paper, finding, evidence: review.evidence} : null;
}

const scopeWarning = ([first, second]) => {
  if (!first || !second) return 'Comparison incomplete: at least one pinned finding is unavailable.';
  const scopes = [first, second].map(row => row.finding.scope);
  if (scopes.some(scope => !Object.hasOwn(labels.scope, scope) || ['unclear', 'untested'].includes(scope))) {
    return 'Scope compatibility is unknown: scope is unclear, untested or missing for at least one finding.';
  }
  if (scopes[0] !== scopes[1]) return 'Different demonstrated scopes. Do not treat the results as directly comparable.';
  return 'Same scope label. Check assumptions, controls, settings and measures before comparing results.';
};

export function comparisonHTML(picks, papers) {
  const rows = picks.map(pick => resolveFinding(pick, papers));
  const resultCitations = rows.filter(Boolean).map(row => evidenceItems(row.finding.result_evidence, row.evidence));
  const missingEvidence = resultCitations.some(items => !items.length || items.some(item => !item.href && !item.caption));
  const missingLink = resultCitations.some(items => items.some(item => !item.href && item.caption));
  const headers = rows.map((row, i) => row ? `<th scope="col" id="finding-col-${i}">${esc(clean(row.finding.name) || 'Unnamed finding')}
    <span>${link(paperFindingPath(row.work_id, row.finding.id), clean(row.title) || 'Paper and finding')} &middot; ${esc(row.version ?? 'Version not recorded')}</span></th>` :
    `<th scope="col" id="finding-col-${i}">Pinned finding unavailable<span>The current catalogue does not contain this exact paper version, review revision and finding. ${link(`/papers/${picks[i].work_id}/`, 'Current paper record')}</span></th>`);
  const entry = (key, title, cell) => `<tr><th colspan="2" id="compare-${key}">${title}</th></tr><tr>${rows.map((row, i) =>
    `<td headers="finding-col-${i} compare-${key}">${row ? cell(row) : 'Unavailable for this revision.'}</td>`).join('')}</tr>`;
  return `<div class="review-note"><p><b>${scopeWarning(rows)}</b></p>
    ${missingEvidence ? '<p>Missing result evidence in at least one finding.</p>' : ''}
    ${missingLink ? '<p>At least one result citation has a locator but no usable source link.</p>' : ''}
    <p>AI assessments. No agreement or contradiction is inferred.</p></div>
    <table class="review-compare"><thead><tr>${headers.join('')}</tr></thead><tbody>
    ${entry('scope', 'Demonstrated scope', ({finding}) => label('scope', finding.scope))}
    ${entry('result', 'Result', ({finding, evidence}) => fieldText(finding.result) + resultEvidence(finding, evidence))}
    ${scientificFields.filter(([key]) => key !== 'result').map(([key, title]) => entry(key, title, ({finding}) => fieldText(finding[key]))).join('')}
    ${entry('kind', 'Kind', ({finding}) => label('kind', finding.kind))}
    ${entry('significance', 'Significance', ({finding}) => label('significance', finding.significance))}
    ${entry('evidence', 'Other evidence', ({finding, evidence}) => evidenceLinks(additionalEvidence(finding), evidence))}
    </tbody></table>`;
}

function findingRow(row, key) {
  const {finding, evidence, work_id, title, version} = row;
  return `<li class="review-finding">
    <h3>${link(paperFindingPath(work_id, finding.id), clean(finding.name) || 'Unnamed finding')}</h3>
    <p>${link(`/papers/${work_id}/`, clean(title) || 'Paper record')}${version ? ` (${esc(version)})` : ''}</p>
    <p class="review-note">${findingLabels(finding)}</p>
    <p><b>Question:</b> ${fieldText(finding.question)}</p>
    <p><b>Result:</b> ${fieldText(finding.result)}${resultEvidence(finding, evidence)}</p>
    <details><summary>Finding details</summary>${findingFields(finding, evidence, true)}</details>
    <button class="pick-finding" type="button" data-key="${esc(key)}">Select for comparison</button>
  </li>`;
}

class CatalogueResponse extends Error {}
async function get(path) {
  const res = await fetch(path, {cache: 'no-store'});
  if (!res.ok) throw new CatalogueResponse({
    400: 'Invalid query, filter or page. Check the search or start over.',
    409: 'The catalogue changed. Open the latest snapshot to continue.',
    429: 'Too many requests. Wait a moment, then try again.',
    503: 'The catalogue is temporarily unavailable.',
  }[res.status] || 'Could not load catalogue data.');
  return res.json();
}

async function init() {
  const $ = sel => document.querySelector(sel);
  const params = new URLSearchParams(location.search);
  const compareMode = params.get('view') === 'compare';
  let keys = params.getAll('compare');
  const picks = keys.map(parseFindingKey);
  const validPicks = keys.length <= 2 && picks.every(Boolean) && new Set(picks.map(pick => pick.work_id)).size === picks.length;
  if (!validPicks) keys = [];
  const browseParams = new URLSearchParams();
  for (const name of [...filters, 'work_id', 'offset', 'snapshot']) {
    if (params.get(name)) browseParams.set(name, params.get(name));
  }
  const firstPage = () => {
    const cleanParams = new URLSearchParams(browseParams);
    for (const name of ['offset', 'snapshot']) cleanParams.delete(name);
    return cleanParams;
  };
  const status = $('#status');
  const comparison = $('#comparison');
  if (compareMode) {
    comparison.hidden = false;
    $('#return-to-results').href = compareRoute(keys, browseParams);
    if (!validPicks || keys.length !== 2) {
      status.textContent = 'This link must identify two findings from different papers.';
      return;
    }
  }
  try {
    const info = await get('/api');
    if (!hasFindingsAPI(info)) {
      status.innerHTML = `Finding reviews are not available in this catalogue snapshot. ${link('/papers/', 'Browse papers')}.`;
      return;
    }
    if (!digest.test(info.snapshot?.id)) throw Error('Invalid snapshot ID');
    if (compareMode) {
      status.textContent = 'Loading pinned findings…';
      const batch = new URLSearchParams({ids: picks.map(pick => pick.work_id).join(','),
        fields: 'work_id,title,version,finding_review', snapshot: info.snapshot.id});
      const data = await get('/api/papers?' + batch);
      if (data.snapshot?.id !== info.snapshot.id || !Array.isArray(data.papers)) throw Error('Invalid paper batch');
      $('#comparison-content').innerHTML = comparisonHTML(picks, data.papers);
      $('#comparison-permalink').href = compareRoute(keys, undefined, true);
      $('#comparison-permalink').hidden = false;
      status.textContent = '';
      return;
    }

    const form = $('.catalogue-search');
    const workId = browseParams.get('work_id');
    const offset = Number(browseParams.get('offset') ?? 0);
    const pin = browseParams.get('snapshot') ?? info.snapshot.id;
    const clear = $('#clear-selection');
    const view = $('#view-comparison');
    const results = $('#review-results');
    const rows = $('.review-results-list');
    const category = form.elements.namedItem('category');
    const count = $('#results-count');
    let page;

    for (const name of filters) {
      const field = form.elements.namedItem(name);
      if (labels[name]) for (const [value, text] of Object.entries(labels[name])) {
        if (value !== 'not_reviewed') field.add(new Option(text, value));
      }
      const value = browseParams.get(name) ?? '';
      if (name === 'category' && value) field.add(new Option(value, value));
      field.value = value;
    }
    fillCategory(category).catch(() => { category.options[0].textContent = 'Topics unavailable'; });
    form.hidden = false;
    form.addEventListener('submit', event => {
      event.preventDefault();
      const values = new URLSearchParams([...new FormData(form)].filter(([, value]) => value.trim()));
      if (uuid.test(workId)) values.set('work_id', workId);
      location.assign(compareRoute(keys, values));
    });

    function updateTray() {
      const selectedWorks = new Set(keys.map(key => parseFindingKey(key).work_id));
      $('#selection-count').textContent = keys.length === 2 ? '2 findings selected.' : keys.length === 1 ? '1 selected. Choose a finding from another paper.' : '';
      $('#compare-tray').hidden = !keys.length;
      view.hidden = keys.length !== 2;
      view.href = compareRoute(keys, browseParams, true);
      for (const button of rows.querySelectorAll('.pick-finding')) {
        const selected = keys.includes(button.dataset.key);
        button.textContent = selected ? 'Remove from comparison' : 'Select for comparison';
        button.disabled = !selected && (keys.length === 2 || selectedWorks.has(parseFindingKey(button.dataset.key).work_id));
      }
      if (!page) return;
      function pager(target, text, rel) {
        const url = new URLSearchParams(browseParams);
        if (target) url.set('offset', target);
        else url.delete('offset');
        url.set('snapshot', pin);
        return `<a rel="${rel}" href="${esc(compareRoute(keys, url))}#review-results">${text}</a>`;
      }
      for (const nav of document.querySelectorAll('.review-pager')) {
        const items = [offset > 0 && pager(Math.max(0, offset - pageSize), 'Previous page', 'prev'),
          offset + pageSize < page.total && pager(offset + pageSize, 'Next page', 'next')].filter(Boolean);
        nav.innerHTML = items.join(' &middot; ');
      }
      if (uuid.test(workId)) {
        const scope = $('#work-scope');
        const all = firstPage();
        all.delete('work_id');
        scope.innerHTML = `Paper: ${link(`/papers/${workId}/`, clean(page.results[0]?.title) || 'Open scoped paper')} &middot; ${link(compareRoute(keys, all), 'Clear paper scope')}`;
        scope.hidden = false;
      }
    }
    function select(next) {
      keys = next;
      history.replaceState(null, '', compareRoute(keys, browseParams) + location.hash);
      updateTray();
    }
    clear.addEventListener('click', () => {
      select([]);
      $('#review-results-title').focus();
    });
    rows.addEventListener('click', event => {
      const button = event.target.closest('button[data-key]');
      if (!button || button.disabled) return;
      const key = button.dataset.key;
      select(keys.includes(key) ? keys.filter(value => value !== key) : [...keys, key]);
    });

    if (!validCount(offset) || !digest.test(pin) || (workId && !uuid.test(workId))) {
      status.innerHTML = `Invalid page link. ${link(compareRoute(keys, firstPage()), 'Start from the first page')} or ${link('/findings/', 'browse all findings')}.`;
      return;
    }
    status.textContent = 'Loading findings…';
    const request = new URLSearchParams(browseParams);
    request.set('limit', pageSize);
    request.set('snapshot', pin);
    page = await get(`${endpoint}?${request}`);
    if (!Array.isArray(page.results) || !validCount(page.total) || page.limit !== pageSize || page.offset !== offset || page.snapshot?.id !== pin) {
      throw Error('Invalid finding page');
    }
    rows.start = offset + 1;
    rows.innerHTML = page.results.map(row => {
      const key = findingKey(row);
      if (!key) throw Error('Invalid finding identity');
      return findingRow(row, key);
    }).join('');
    count.textContent = page.results.length ? `Showing ${(offset + 1).toLocaleString()}–${(offset + page.results.length).toLocaleString()} of ${page.total.toLocaleString()} findings` :
      page.total ? 'No findings on this page. Go back to an earlier page.' : 'No findings match. Try other words or clear a filter.';
    results.hidden = false;
    status.textContent = '';
    updateTray();
    if (location.hash === '#review-results') results.scrollIntoView();
  } catch (error) {
    const message = error instanceof CatalogueResponse ? error.message : 'Could not load catalogue data.';
    const restart = compareRoute(keys, firstPage(), compareMode);
    status.innerHTML = `${esc(message)} ${link(restart, 'Reload from the latest snapshot')}.`;
  }
}

if (typeof document !== 'undefined') init();
