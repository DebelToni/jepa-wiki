const site = 'https://jepa.wiki';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const arxivId = /^(?:\d{4}\.\d{4,5}|[a-z][a-z.-]*\/\d{7})$/i;
const versionId = /^v[1-9]\d*$/;
const siteNav = [['/', 'Home'], ['/papers/', 'Papers'], ['/talks/', 'Talks'], ['/slides', 'Slides'], ['/#show', 'Demos'], ['/#source', 'Code'], ['/developers/', 'API']];

// Editorial picks keyed to the work, not to words in an AI-generated annotation.
const media = {
  '2511.08544': [
    ['/talks/PkaYC3fwEsc/#t=2198', 'Balestriero: LeJEPA’s Gaussian target and collapse prevention (36:38)'],
    ['/decks/lecun-20260204-world-model-workshop.pdf#page=80', 'Mila slides: SIGReg and random projections (pp. 80–82)'],
  ],
  '2506.09985': [
    ['/talks/o8Cexk56oBk/#t=650', 'Ballas: V-JEPA 2’s two-stage training recipe (10:50)'],
    ['/talks/7Gyuar7nMz0/#t=29655', 'Assran: V-JEPA 2 at the Mila workshop (8:14:15)'],
  ],
  '2603.19312': [
    ['/talks/v_jDvpEGTIg/#t=1362', 'Welch Labs: LeWorldModel and the Push-T task (22:42)'],
    ['/decks/lecun-20260911-eccv-keynote.pdf#page=41', 'ECCV slides: LeWorldModel training and planning (pp. 41–44)'],
  ],
  '2610.06805': [
    ['/decks/lecun-20220720-leshouches-03.pdf#page=44', 'Background: LeCun’s original H-JEPA sketch (pp. 44–45)'],
  ],
};

const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => entities[c]);
const str = value => typeof value === 'string' ? value.trim() : '';
const list = value => Array.isArray(value) ? value : [];
const dots = parts => parts.filter(Boolean).join(' &middot; ');
const words = value => str(value).replaceAll('_', ' ');
const usableNumber = value => Number.isFinite(value);
const yearOf = value => /^(\d{4})(?:-\d\d-\d\d|$)/.exec(str(value))?.[1] ?? '';
const link = (href, label) => `<a href="${esc(href)}">${esc(label)}</a>`;
const links = parts => dots(parts.map(([href, label]) => link(href, label)));
const items = (rows, tag = 'ul') => rows.length ? `<${tag}>${rows.map(row => `<li>${row}</li>`).join('')}</${tag}>` : '';
const disclosure = (label, body, id = '') => body ? `<details${id ? ` id="${esc(id)}"` : ''}><summary>${esc(label)}</summary>${body}</details>` : '';
const section = (id, label, content, icon = '') => content ? `<section id="${id}"><h2>${icon ? `<img src="/${icon}.png" alt="">` : ''}${label}</h2>${content}</section>` : '';

// The renderer does not resolve or fetch external URLs. Only emit ordinary HTTPS
// links with public-looking hostnames and known public query parameters.
const publicQueries = {
  'github.com': {tab: /^(?:readme-ov-file|MIT-1-ov-file|Apache-2\.0-1-ov-file)$/},
  'openreview.net': {id: /^[\w-]{1,48}$/},
  'youtube.com': {list: /^[\w-]{1,64}$/, v: /^[\w-]{11}$/},
};
function external(value) {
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

const clean = value => str(value).replace(/(?:https?:\/\/|(?:file|s3):\/\/|\/\/)[^\s<>"']+/gi, raw => external(raw) ? raw : '[link omitted]');
const prose = value => esc(clean(value));
function summaryText(value) {
  return clean(str(value).replace(/\s*(?:Original source:|Source:|The paper (?:and inspected records )?(?:is|are) available at)\s+https?:\/\/\S+\s*$/i, ''));
}

function paperSources(paper) {
  const arxiv = arxivId.test(str(paper.arxiv_id)) ? str(paper.arxiv_id) : '';
  const version = arxiv && versionId.test(str(paper.version)) ? str(paper.version) : '';
  const doi = /^10\.\d{4,9}\/[\x21-\x7e]+$/i.test(str(paper.doi)) ? str(paper.doi) : '';
  const doiUrl = doi && `https://doi.org/${doi.split('/').map(encodeURIComponent).join('/')}`;
  const original = external(paper.url);
  const source = arxiv ? `https://arxiv.org/abs/${arxiv}${version}` : doiUrl || original?.href || '';
  const all = arxiv ? [[source, `arXiv:${arxiv}${version}`], [`https://arxiv.org/pdf/${arxiv}${version}`, 'PDF on arXiv']] : [];
  const htmlUrl = `https://arxiv.org/html/${arxiv}${version}`;
  if (arxiv && list(paper.extraction?.evidence).some(e => str(e?.source_url).split('#', 1)[0] === htmlUrl)) all.push([htmlUrl, 'HTML on arXiv']);
  if (doi) all.push([doiUrl, `DOI: ${doi}`]);
  if (!all.length && source) all.push([source, 'Source record']);
  return {arxiv, version, doi, source, doiUrl, all};
}

function evidenceIndex(extraction) {
  const byId = new Map();
  const byLocation = new Map();
  for (const record of [...list(extraction.evidence), ...list(extraction.contribution_review?.evidence)]) {
    const id = str(record?.id);
    const locator = clean(record?.locator);
    if (!id || !locator || byId.has(id)) continue;
    const url = external(record.source_url);
    if (url && Number.isInteger(record.page) && record.page > 0 && !url.hash && /\/(?:pdf|[^/]+\.pdf)(?:\/|$)/i.test(url.pathname)) url.hash = `page=${record.page}`;
    const href = url?.href ?? '';
    // Keep source locators, not the long captions or TeX snippets they may carry.
    const caption = /;\s*((?:Figure|Table|Algorithm)\s+[\w.]+):/i.exec(locator)?.[1];
    const location = Number.isInteger(record.page) && record.page > 0 ? `p. ${record.page}, ` : '';
    const label = location + (caption || locator.split(/;\s*(?:element|(?:\w+ )?block)\b/i)[0]);
    const key = href.includes('#') ? href : `${href} ${locator}`;
    let item = byLocation.get(key);
    if (!item) {
      item = {href, label: shorten(label, 150), number: byLocation.size + 1};
      byLocation.set(key, item);
    }
    byId.set(id, item);
  }
  const refs = ids => {
    const resolved = [...new Set(list(ids).map(id => byId.get(typeof id === 'string' ? id : id?.id)).filter(Boolean))];
    return resolved.length ? ` <span class="paper-refs" aria-label="Source evidence">${resolved.map(({number, href, label}) =>
      `<a href="${esc(href || `#evidence-${number}`)}" title="${esc(label)}" aria-label="Evidence ${number}: ${esc(label)}">${number}</a>`).join(' ')}</span>` : '';
  };
  const index = () => {
    const rows = [...byLocation.values()];
    return disclosure(`Source evidence index (${rows.length})`, rows.length ? `<ol class="paper-evidence">${rows.map(({href, number, label}) =>
      `<li id="evidence-${number}">${href ? link(href, label) : esc(label)}${href.startsWith('https://arxiv.org/src/') ? ' (arXiv source archive)' : ''}</li>`).join('')}</ol>` : '', 'evidence');
  };
  return {refs, index};
}

function shorten(value, limit) {
  const chars = Array.from(value);
  return chars.length <= limit ? value : chars.slice(0, limit - 1).join('').replace(/\s+\S*$/, '') + '…';
}

function annotations(extraction, {refs, index}) {
  const claim = c => `${prose(c?.text)}${c?.attribution === 'author' ? ' <span class="paper-attribution">(authors)</span>' : c?.attribution === 'analyst' ? ' <span class="paper-attribution">(analysis)</span>' : ''}${refs(c?.evidence)}`;
  const claims = values => items(list(values).filter(c => str(c?.text)).map(claim));
  const p = (label, text) => str(text) ? `<p><b>${label}:</b> ${prose(text)}</p>` : '';
  const result = r => {
    const value = str(r.value) || (usableNumber(r.numeric_value) ? String(r.numeric_value) : '');
    const units = str(r.units);
    const data = value ? `<b>${prose(value.replaceAll('\\%', '%'))}${units && !value.includes(units) ? ` ${prose(units)}` : ''}</b>` : '';
    const scope = dots([r.dataset, r.split, r.label_budget, r.method, r.protocol].map(prose));
    return `${prose(r.name)}${data ? `: ${data}` : ''}${r.metric ? ` (${prose(r.metric)})` : ''}${r.uncertainty ? ` · ${prose(r.uncertainty)}` : ''}${refs(r.evidence)}${scope ? `<br><span class="paper-context">${scope}</span>` : ''}`;
  };
  const findings = list(extraction.findings).map(f => `<div class="paper-finding"><h3>${prose(f.name)}</h3>${f.interpretation?.text ? `<p>${claim(f.interpretation)}</p>` : ''}${items(list(f.key_results).map(result))}${f.caveats?.length ? `<p class="paper-label"><b>Caveats</b></p>${claims(f.caveats)}` : ''}${!f.interpretation?.evidence?.length && f.evidence?.length ? `<p>Evidence ${refs(f.evidence)}</p>` : ''}</div>`).join('');
  const s = extraction.sections ?? {};
  const methods = claims(s.mechanism) + disclosure('Assumptions and theory', claims(s.assumptions) + claims(s.theory)) + disclosure('Research questions and hypotheses', claims(s.research_questions) + claims(s.hypotheses));
  const r = extraction.contribution_review;
  const verdicts = {core_advance: 'Core advance', transferable_candidate: 'Potentially transferable', application_study: 'Application study', context_only: 'Context only', insufficient_evidence: 'Insufficient evidence'};
  const generalization = {formal_under_assumptions: 'Formal result under assumptions', beyond_original_setting: 'Tested beyond the original setting', within_setting_only: 'Tested within the original setting', untested: 'Generalization untested', unclear: 'Generalization unclear'};
  const contribution = (r ? `<p class="paper-context">${dots(['Independent AI reading', esc(verdicts[r.verdict]), esc(generalization[r.generalization]), r.source_coverage?.coverage === 'sampled_normalized_text' ? 'Sampled source text' : ''])}</p>${p('Contribution', r.contribution)}${p('Demonstrated scope', r.demonstrated_scope)}${p('Next test', r.most_informative_next_test)}${r.evidence?.length ? `<p>Source evidence ${refs(r.evidence)}</p>` : ''}` : '') +
    (r ? disclosure('Contributions stated in the paper', claims(s.contributions)) : claims(s.contributions));
  const q = extraction.quality;
  const validation = extraction.validation ?? {};
  const coverage = usableNumber(q?.coverage) ? `${Math.round(q.coverage * 100)}% rubric coverage` : '';
  const quality = q ? `<p>${dots([usableNumber(q.score) ? `<b>${esc(q.score)}/100</b>` : 'Unrated', coverage, esc(q.rubric), link('/methodology/', 'Rubric and caveats')])}</p>` +
    disclosure('Assessment details', `<p>${validation.location_resolved === true ? 'Evidence locations resolved.' : 'Evidence locations not confirmed.'} ${validation.source_support_checked === true ? 'Source-support check recorded.' : 'Source support not independently checked.'}</p>` +
      items(list(q.dimensions).map(d => `<b>${esc(words(d.name))}${usableNumber(d.score) ? ` (${esc(d.score)}/4)` : ''}:</b> ${prose(d.reason)}${refs(d.evidence)}`)) +
      items(list(q.flags).filter(flag => !/human review|ai.generated|source support not checked/i.test(flag)).map(prose))) : '';
  return [
    ['findings', 'Findings', findings, 'papers'],
    ['limitations', 'Limitations', claims(s.limitations) + disclosure('Future work', claims(s.future_work))],
    ['methods', 'Methods', methods],
    ['contribution', 'Contribution', contribution],
    ['quality', 'Evidence quality', quality, 'disk'],
    ['evidence-notes', 'Evidence', index()],
  ];
}

function resources(paper) {
  const structured = list(paper.resources);
  const labels = {code: 'Code', data: 'Data', weights: 'Weights', demo: 'Demo', project: 'Project', other: 'Resource'};
  const seen = new Set();
  const rows = [];
  for (const r of structured.length ? structured : list(paper.extraction?.artifacts)) {
    const url = external(r?.url);
    if (!url || seen.has(url.href)) continue;
    seen.add(url.href);
    const kind = Object.hasOwn(labels, r.kind) ? labels[r.kind] : clean(r.kind) || 'Resource';
    const relation = ['primary', 'baseline', 'dependency', 'related'].includes(r.relationship) ? r.relationship : 'relationship unconfirmed';
    const status = ['reachable', 'downloaded', 'inspected'].includes(r.status) ? r.status : '';
    const note = prose(r.note);
    const name = shorten(url.hostname + url.pathname.replace(/\/$/, ''), 90);
    rows.push(`${esc(kind)}: ${link(url.href, name)} <span class="paper-context">(${dots([relation, status])})</span>${note ? `<br>${note}` : ''}`);
  }
  return rows.length ? `<p>External links. Availability, licensing and reproducibility may not have been checked.</p>${items(rows)}` : '';
}

function citationNeighbors(citations, id) {
  if (!citations) return '<p>Citation links are temporarily unavailable.</p>';
  const groups = [new Map(), new Map()];
  for (const {edge, paper} of list(citations.results)) {
    if (edge?.relation !== 'cites' || !uuid.test(paper?.work_id) || paper.work_id === id) continue;
    const outgoing = edge.source === id && edge.target === paper.work_id;
    const incoming = edge.target === id && edge.source === paper.work_id;
    if (outgoing || incoming) groups[+incoming].set(paper.work_id, paper);
  }
  const total = citations.total;
  const rows = groups.map((group, i) => {
    const label = i ? 'Cited by' : 'Cites';
    if (!group.size) return '';
    const papers = [...group.values()].map(p => {
      const authors = list(p.authors).map(str).filter(Boolean);
      const byline = authors.length > 3 ? `${authors[0]} et al.` : authors.join(', ');
      const info = dots([prose(byline), yearOf(p.published)]);
      return `${link(`/papers/${p.work_id}/`, clean(p.title) || 'Paper record')}${info ? `<br><span class="paper-context">${info}</span>` : ''}`;
    });
    return `<div><h3>${label}</h3>${items(papers.slice(0, 5))}${disclosure(`Show ${papers.length - 5} more`, items(papers.slice(5)))}</div>`;
  });
  const limit = citations.limit;
  const snapshot = /^[a-f0-9]{64}$/.test(citations.snapshot?.id) ? `&snapshot=${citations.snapshot.id}` : '';
  const next = citations.next && Number.isInteger(limit) && limit > 0 && limit < total ?
    `<p>${link(`/api/papers/${id}/citations?limit=${limit}&offset=${limit}${snapshot}`, `Next citation page (JSON; records ${limit + 1}–${Math.min(limit * 2, total)} of ${total})`)}</p>` : '';
  return rows.some(Boolean) ? `<p class="paper-context">Links between indexed papers.</p><div class="paper-citations">${rows.join('')}</div>${next}` : '<p>No citation links in the catalogue.</p>';
}

function paperSchema(paper, source, canonical, title, description) {
  const authors = list(paper.authors).map(clean).filter(Boolean);
  const topics = list(paper.topics).map(clean).filter(Boolean);
  const identifiers = [source.arxiv && `arXiv:${source.arxiv}${source.version}`, source.doi && `doi:${source.doi}`].filter(Boolean);
  const published = str(paper.published);
  const data = {
    '@context': 'https://schema.org', '@type': 'WebPage', url: canonical, name: title, description,
    isPartOf: {'@id': `${site}/#website`},
    breadcrumb: {'@type': 'BreadcrumbList', itemListElement: [
      {'@type': 'ListItem', position: 1, name: 'Papers', item: `${site}/papers/`},
      {'@type': 'ListItem', position: 2, name: title, item: canonical},
    ]},
    mainEntity: {
      '@type': 'ScholarlyArticle', headline: title, name: title,
      url: source.source || undefined,
      sameAs: source.arxiv && source.doiUrl || undefined,
      identifier: identifiers.length ? identifiers : undefined,
      author: authors.length ? authors.map(name => ({'@type': 'Person', name})) : undefined,
      datePublished: /^\d{4}(?:-\d\d-\d\d(?:T\d\d:\d\d:\d\dZ)?)?$/.test(published) ? published : undefined,
      keywords: topics.length ? topics : undefined,
    },
  };
  // JSON-LD is raw script text: prevent record values from closing the element.
  return JSON.stringify(data).replaceAll('<', '\\u003c');
}

export function renderPaper(detail, citations) {
  const paper = detail?.paper;
  if (!uuid.test(paper?.work_id)) throw new TypeError('Expected a public paper detail record with a work UUID');
  const id = paper.work_id;
  const title = clean(paper.title) || 'Untitled paper';
  const canonical = `${site}/papers/${id}/`;
  const api = `/api/papers/${id}`;
  const source = paperSources(paper);
  const year = yearOf(paper.published);
  const authors = list(paper.authors).map(str).filter(Boolean).join(', ');
  const publication = year ? `<time datetime="${esc(paper.published.slice(0, 10))}">${esc(paper.published.slice(0, 10))}</time>` : '';
  const extraction = paper.extraction;
  const summary = summaryText(extraction?.summary);
  const description = shorten(summary || `${title}${authors ? ` by ${clean(authors)}` : ''}. Paper record on JEPA.wiki.`, 160);
  const evidence = extraction ? evidenceIndex(extraction) : null;
  const categoryIds = list(paper.category_ids);
  const labels = list(paper.topics).map((topic, i) => {
    if (!str(topic)) return '';
    return /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(str(categoryIds[i])) ? link(`/papers/?category=${encodeURIComponent(categoryIds[i])}`, clean(topic)) : prose(topic);
  }).filter(Boolean);
  const review = extraction ? dots(['AI-generated notes', extraction.validation?.human_reviewed === true ? 'Human reviewed' : 'Not human reviewed', extraction.completeness === 'partial' ? 'Partial extraction' : '']) : 'Metadata only';
  const cite = `${authors ? `${prose(authors)}. ` : ''}${year ? `(${year}). ` : ''}<cite>${esc(title)}</cite>. ${source.doiUrl || source.source ? link(source.doiUrl || source.source, source.doiUrl || source.source) : ''}`;
  const sections = [
    ...(extraction ? annotations(extraction, evidence) : []),
    ['resources', 'Code, data and other resources', resources(paper), 'computer'],
    ['watch-read', 'Related talks and slides', media[source.arxiv] ? items(media[source.arxiv].map(([href, label]) => link(href, label))) : '', 'tape'],
    ['citations', 'Citation links', citationNeighbors(citations, id), 'papers'],
  ].filter(([, , html]) => html);
  const quick = sections.filter(([key]) => ['findings', 'methods', 'contribution', 'resources', 'watch-read', 'citations'].includes(key));
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)} | JEPA.wiki</title>
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${canonical}">
  <meta property="og:site_name" content="JEPA.wiki">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${site}/jepa-wiki.png">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${paperSchema(paper, source, canonical, title, description)}</script>
  <link rel="icon" href="/globe.png">
  <link rel="stylesheet" href="/wiki.css">
  <link rel="stylesheet" href="/paper.css">
</head>
<body class="archive paper-page">
  <header>
    <a href="/"><img src="/masthead.svg" alt="JEPA.wiki" width="206" height="52"></a>
    <nav class="site" aria-label="Site">${siteNav.map(([href, label]) => link(href, label)).join(' &bull; ')}</nav>
  </header>
  <main>
    <article>
      <h1>${esc(title)}</h1>
      ${authors ? `<p class="paper-authors">${prose(authors)}</p>` : ''}
      <p class="paper-context">${dots([publication, review])}</p>
      <p class="paper-source-links">${links([...source.all, [api, 'JSON'], [`/data/papers/${id}.md`, 'Markdown']])}</p>
      ${disclosure('Cite this paper', `<p>${cite}</p>`)}
      ${labels.length ? `<p class="paper-topics">${link('/topics/', 'Topics')}${paper.classification?.human_reviewed === true ? ' (human reviewed)' : paper.classification?.model ? ' (AI-assigned)' : ''}: ${dots(labels)}</p>` : ''}
      ${summary ? `<p class="paper-summary">${esc(summary)}${evidence.refs(extraction.summary_evidence)}</p>` : ''}
      ${quick.length > 1 ? `<nav class="paper-jump" aria-label="On this page">${links(quick.map(([id, label]) => [`#${id}`, label === 'Code, data and other resources' ? 'Resources' : label]))}</nav>` : ''}
      ${sections.map(args => section(...args)).join('\n      ')}
    </article>
  </main>
  <footer>${links([['/', 'Back to JEPA.wiki'], ['/methodology/', 'Methodology'], ['/developers/', 'API docs'], ['mailto:contact@jepa.wiki', 'contact@jepa.wiki']])}</footer>
</body>
</html>`;
}
