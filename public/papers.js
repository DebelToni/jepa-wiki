import {fillCategory} from './topics.js';
import {hasFindingsAPI, label, labels} from './finding-review.mjs';

const form = document.querySelector('.catalogue-search');
const params = new URLSearchParams(location.search);
const query = params.get('q') ?? '';
const filters = ['category', 'year', 'extracted', 'has_code', 'has_dataset', 'has_weights', 'has_demo', 'contribution', 'research', 'application'];
const reviewFilters = ['research', 'application'];
for (const name of reviewFilters) {
  const select = form.elements.namedItem(name);
  for (const [value, text] of Object.entries(labels[name])) select.add(new Option(text, value));
}
const request = new URLSearchParams({limit: '20'});
for (const name of ['q', ...filters, 'sort']) {
  const field = form.elements.namedItem(name);
  const value = params.get(name) ?? '';
  if (name === 'category' && value) field.add(new Option(value, value));
  if (field.type === 'checkbox') field.checked = value === 'true';
  else field.value = value;
  if (!value) continue;
  if (name === 'year') {
    request.set('year_from', value);
    request.set('year_to', value);
  } else {
    request.set(name, value);
  }
}
form.addEventListener('submit', event => {
  event.preventDefault();
  const values = new URLSearchParams([...new FormData(form)].filter(([, value]) => value));
  location.assign('/papers/' + (values.size ? '?' + values : ''));
});

const category = form.elements.namedItem('category');
fillCategory(category).catch(() => {
  category.options[0].textContent = 'Topics unavailable';
});

const curated = document.querySelector('#curated');
const filtered = filters.some(name => Boolean(params.get(name)));
const browsing = !query.trim() && !filtered && !request.has('sort');
curated.hidden = !browsing;
if (!browsing) document.querySelector('#results-title').lastChild.textContent = 'Search results';
const editorial = new Map(Array.from(curated.querySelectorAll('li'), item => {
  const link = item.querySelector('a');
  return [link.pathname.split('/')[2], {item, title: link.textContent, text: `${item.textContent} ${item.dataset.terms ?? ''}`}];
}));
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const words = text => text.normalize('NFKC').toLowerCase().replace(/\u00ad/g, '').match(/\d+(?:\.\d+)+|[\p{L}\p{N}]+/gu) ?? [];
const terms = words(query);
const phrase = terms.join(' ');
const editorialOrder = terms.length && !query.includes('://') && !filtered
  && (!request.has('sort') || request.get('sort') === 'relevance');
const preferred = new Set(['2611.01815', '2610.31716']);

// The public API stays neutral. Rank matches from both the catalogue and the reading list here.
function relevance(paper) {
  const entry = editorial.get(paper.work_id);
  const content = words([paper.title, ...paper.authors, paper.summary, entry?.text].join(' '));
  const coverage = field => terms.filter(word => field.includes(word)).length / terms.length;
  return Math.max(...[paper.title, entry?.title].filter(Boolean).map(title => {
    const titleWords = words(title);
    const name = titleWords.join(' ');
    const titleMatch = coverage(titleWords);
    const textMatch = coverage(content);
    return 45 * titleMatch + 10 * textMatch + (name === phrase ? 200 : 0)
      + (` ${name} `.includes(` ${phrase} `) ? 20 : 0) + (name.startsWith(phrase + ' ') ? 10 : 0)
      + (preferred.has(paper.arxiv_id) ? 7 * titleMatch + 2 * textMatch : 0);
  }));
}

function paperItem(paper) {
  const item = document.createElement('li');
  const title = document.createElement('a');
  title.href = `/papers/${paper.work_id}/`;
  title.textContent = paper.title;
  item.append(title);
  const authors = paper.authors.length > 4 ? `${paper.authors[0]} et al.` : paper.authors.join(', ');
  const year = paper.published?.slice(0, 4);
  if (authors || year) item.append(document.createElement('br'), authors, year ? (authors ? ` (${year})` : year) : '');
  if (paper.arxiv_id && /^(?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})$/i.test(paper.arxiv_id)) {
    const source = document.createElement('a');
    source.href = 'https://arxiv.org/abs/' + paper.arxiv_id;
    source.textContent = 'arXiv';
    item.append(' · ', source);
  }
  if (reviewFilters.every(name => Object.hasOwn(labels[name], paper[name]))) {
    item.append(document.createElement('br'), `Research: ${label('research', paper.research)} · Application: ${label('application', paper.application)}`);
    if (Number.isSafeInteger(paper.reviewed_findings) && paper.reviewed_findings > 0) {
      const findings = document.createElement('a');
      findings.href = `/findings/?work_id=${paper.work_id}`;
      findings.textContent = `${paper.reviewed_findings} reviewed ${paper.reviewed_findings === 1 ? 'finding' : 'findings'}`;
      item.append(' · ', findings);
    }
  }
  if (paper.summary) {
    const intro = paper.summary.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
    item.append(document.createElement('br'), intro.length > 380 ? intro.slice(0, 377) + '…' : intro);
  }
  return item;
}

const list = document.querySelector('#results ol');
const status = document.querySelector('#search-status');
const button = document.querySelector('#more-papers');
const firstPage = '/api/search?' + request;
const papers = new Map();
const arxivIds = new Set();
// Include direct matches in editorial notes and aliases even before the API's first page
// arrives. Never add a selection to a filtered, sorted-by-date or exact-link search.
function showSelections() {
  if (!editorialOrder || query.length > 500 || terms.length > 32) return;
  for (const [id, entry] of editorial) {
    const arxiv = entry.item.querySelector('a[href^="https://arxiv.org/abs/"]')?.pathname.split('/').pop();
    const index = words(`${entry.text} ${arxiv}`);
    if (!terms.every(term => index.some(word => word === term || (term.length >= 3 && word.includes(term))))) continue;
    const score = relevance({work_id: id, title: entry.title, arxiv_id: arxiv, authors: []});
    papers.set(id, {id, arxiv, item: entry.item, score});
    if (arxiv) arxivIds.add(arxiv);
  }
  renderResults();
}
function renderResults() {
  list.replaceChildren(...Array.from(papers.values()).sort((a, b) => b.score - a.score).map(row => row.item));
}
showSelections();
let nextAction;
button.addEventListener('click', () => nextAction());

function nextPage(path) {
  if (!path) return null;
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || url.pathname !== '/api/search') throw Error('Invalid next page');
  return url.pathname + url.search;
}

async function load(path, restart = false) {
  status.textContent = papers.size && !restart ? 'Loading more papers…' : 'Searching…';
  button.disabled = true;
  let failure = 'Could not load catalogue results. Try again.';
  try {
    const response = await fetch(path, restart ? {cache: 'no-cache'} : undefined);
    if (response.status === 409) {
      status.textContent = 'The catalogue changed. Restart the search for the latest results.';
      button.textContent = 'Restart search';
      nextAction = () => load(firstPage, true);
      button.hidden = false;
      return;
    }
    if (response.status === 400) {
      status.textContent = 'Invalid search. Check the query and filters.';
      button.hidden = true;
      return;
    }
    if (response.status === 429) failure = 'Too many requests. Wait a moment, then try again.';
    if (response.status === 503) failure = 'The catalogue is temporarily unavailable. Try again shortly.';
    if (!response.ok) throw Error();
    const data = await response.json();
    const next = nextPage(data.next);
    if (!Number.isSafeInteger(data.total) || !Array.isArray(data.results)) throw Error();
    const rows = data.results.map(paper => {
      if (!uuid.test(paper.work_id)) throw Error();
      return {id: paper.work_id, arxiv: paper.arxiv_id, item: paperItem(paper), score: editorialOrder ? relevance(paper) : 0};
    });
    if (restart) {
      papers.clear();
      arxivIds.clear();
      showSelections();
    }
    for (const row of rows) {
      if ((browsing && editorial.has(row.id)) || papers.has(row.id) || arxivIds.has(row.arxiv)) continue;
      papers.set(row.id, row);
      if (row.arxiv) arxivIds.add(row.arxiv);
    }
    renderResults();
    const total = browsing ? data.total : next ? Math.max(data.total, papers.size) : papers.size;
    const count = total.toLocaleString('en-US') + (total === 1 ? ' paper' : ' papers');
    status.textContent = total ? (browsing ? `${count} in the catalogue` : `${count} found`) :
      'No papers found. Try a different query or clear a filter.';
    button.textContent = 'More papers';
    nextAction = () => load(next);
    button.hidden = !next;
  } catch {
    status.textContent = failure;
    button.textContent = 'Retry';
    nextAction = () => load(path, restart);
    button.hidden = false;
  } finally {
    button.disabled = false;
  }
}
const gate = fetch('/api', {cache: 'no-store'}).then(response => {
  if (!response.ok) throw Error();
  return response.json();
}).then(info => {
  if (!hasFindingsAPI(info)) return false;
  for (const name of reviewFilters) {
    const field = form.elements.namedItem(name);
    field.disabled = false;
    field.closest('label').hidden = false;
  }
  return true;
}).catch(() => false);
if (reviewFilters.some(name => request.has(name))) {
  status.textContent = 'Checking review filters…';
  gate.then(enabled => {
    if (enabled) return load(firstPage);
    const previous = new URLSearchParams(params);
    reviewFilters.forEach(name => previous.delete(name));
    const clear = document.createElement('a');
    clear.href = '/papers/' + (previous.size ? '?' + previous : '');
    clear.textContent = 'Clear review filters';
    status.replaceChildren('Review filters are unavailable in this catalogue snapshot. ', clear, '.');
  });
} else load(firstPage);
