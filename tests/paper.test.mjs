import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderPaper } from '../src/worker/paper.mjs';

const id = '832c45a8-022e-4f7f-a501-917b6cb367da';
const cited = 'f7758b92-5b39-4b24-85fa-a0674db30370';
const citing = '0668a437-55f2-4212-99d8-de7044c02616';
const detail = {paper: {work_id: id, title: 'LeJEPA: Signs < & >', authors: ['Randall Balestriero', 'Yann LeCun'],
  arxiv_id: '2511.08544', version: 'v3', published: '2025-11-11T18:21:55Z', doi: '10.1234/has(1)', status: 'partial',
  url: 'https://arxiv.org/abs/2511.08544v1', topics: ['Predictive representations / Objectives'],
  classification: {model: 'example-model', human_reviewed: false}, category_ids: ['representations/objectives'],
}};
const locator = {id: 'c0:e1', source_url: 'https://arxiv.org/html/2511.08544v3#S3.p1.1', locator: '3. Linear probing; element #S3.p1.1; p block 77'};
const claim = {text: 'This is a test claim.', attribution: 'author', evidence: [locator.id]};

const render = (paper = {}, citations = null) => renderPaper({paper: {...detail.paper, ...paper}}, citations);

test('native shell and canonical, versioned arXiv and DOI links for metadata-only records', () => {
  const html = render({}, {results: [], total: 0});
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<title>LeJEPA: Signs &lt; &amp; &gt; \| JEPA\.wiki<\/title>/);
  assert.match(html, /<meta name="description" content="LeJEPA: Signs &lt; &amp; &gt;/);
  for (const href of [`https://jepa.wiki/papers/${id}/`, `/api/papers/${id}`, `/data/papers/${id}.md`, '/paper.css', '/masthead.svg', '/papers/', '/topics/', '/methodology/', '/developers/', 'mailto:contact@jepa.wiki', 'https://doi.org/10.1234/has(1)', 'https://arxiv.org/abs/2511.08544v3', 'https://arxiv.org/pdf/2511.08544v3']) {
    assert.ok(html.includes(`href="${href}"`) || html.includes(`src="${href}"`), href);
  }
  assert.match(html, /Metadata only/);
  assert.match(html, /href="\/papers\/\?category=representations%2Fobjectives"/);
  assert.doesNotMatch(html, /HTML on arXiv/);
  assert.match(html, /No citation links in the catalogue/);
  assert.match(html, /<summary>Cite this paper<\/summary>/);
  assert.doesNotMatch(html, /<script(?! type="application\/ld\+json">)|arxiv\.org\/abs\/2511\.08544v1|id="findings"/);
  assert.match(render({arxiv_id: 'chao-dyn/9706028', version: null}), /arxiv\.org\/abs\/chao-dyn\/9706028/);
  assert.match(render({arxiv_id: null, doi: null, url: 'https://openreview.net/forum?id=BZ5a1r-kVsf'}), /href="https:\/\/openreview\.net\/forum\?id=BZ5a1r-kVsf"/);
});

test('JSON-LD separates the wiki page from the original publication and keeps markup inert', () => {
  const title = '"</script><script>alert(1)</script> & <tag>';
  const html = render({title, authors: [title], extraction: {summary: 'A wiki annotation.'}});
  assert.equal(html.match(/<script\b/gi).length, 1);
  assert.equal(html.match(/<\/script>/gi).length, 1);
  const data = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  assert.equal(data.url, `https://jepa.wiki/papers/${id}/`);
  assert.equal(data.breadcrumb.itemListElement[1].item, data.url);
  assert.equal(data.description, 'A wiki annotation.');
  const article = data.mainEntity;
  assert.equal(article['@type'], 'ScholarlyArticle');
  assert.equal(article.headline, title);
  assert.deepEqual(article.author, [{'@type': 'Person', name: title}]);
  assert.equal(article.datePublished, detail.paper.published);
  assert.equal(article.url, 'https://arxiv.org/abs/2511.08544v3');
  assert.equal(article.sameAs, 'https://doi.org/10.1234/has(1)');
  assert.deepEqual(article.identifier, ['arXiv:2511.08544v3', 'doi:10.1234/has(1)']);
  assert.ok(!JSON.stringify(article).includes('wiki annotation'));
  assert.doesNotMatch(render({arxiv_id: null, doi: null, url: 'https://secret.local/file', published: 'unknown'}), /secret\.local|datePublished/);
});

test('annotations distinguish findings, reported numbers, limitations, and independent AI review', () => {
  const html = render({extraction: {summary: 'A summary. Source: https://arxiv.org/html/2511.08544v3', summary_evidence: [locator.id], completeness: 'partial',
    sections: {mechanism: [claim], limitations: [{...claim, attribution: 'analyst'}]}, evidence: [locator],
    findings: [{name: 'Benchmark results', interpretation: {...claim, attribution: 'analyst'}, caveats: [claim], key_results: [{name: 'Held-out test', metric: 'Accuracy', value: '0', units: '%', dataset: 'Dataset A', split: 'Validation', label_budget: '10-shot', method: 'Frozen encoder', protocol: 'Linear probe', uncertainty: '± 0.1', evidence: [locator.id]}]}],
    quality: {score: null, rubric: 'theory-unrated', coverage: 0, dimensions: [], flags: []}, validation: {human_reviewed: false},
    contribution_review: {contribution: 'A reusable idea.', verdict: 'core_advance', demonstrated_scope: 'Sampled tasks', most_informative_next_test: 'Matched baseline', source_coverage: {coverage: 'sampled_normalized_text'}, evidence: [{...locator, id: 'contribution:1'}]},
  }});
  for (const text of ['AI-generated notes', 'Not human reviewed', 'Partial extraction', 'Findings', 'Methods', 'Limitations', 'Benchmark results', 'Caveats', 'Dataset A', 'Validation', '10-shot', 'Frozen encoder', 'Linear probe', '± 0.1', 'A reusable idea.', 'Sampled tasks', 'Matched baseline', 'Sampled source text', 'Unrated', '0% rubric coverage', 'Source evidence index (1)', 'Related talks and slides']) assert.ok(html.includes(text), text);
  assert.match(html, /Held-out test: <b>0 %<\/b> \(Accuracy\)/);
  assert.match(html, /\(authors\)/);
  assert.match(html, /\(analysis\)/);
  assert.match(html, /href="https:\/\/arxiv\.org\/html\/2511\.08544v3#S3\.p1\.1"/);
  assert.match(html, /href="https:\/\/arxiv\.org\/html\/2511\.08544v3">HTML on arXiv/);
  assert.doesNotMatch(html, /A summary\. Source:|null\/100|NaN|undefined/);
});

test('citation edges use native paths and match their direction and target; pagination stays same-origin', () => {
  const edge = (source, target, paper, title) => ({edge: {source, target, relation: 'cites', provider: 'openalex'}, paper: {work_id: paper, title, authors: ['Person'], published: '2024-01-02', links: {html: 'https://bad.dev/fake'}}});
  const out = edge(id, cited, cited, 'A cited paper');
  const html = render({}, {total: 120, limit: 100, next: 'https://bad.dev/next', snapshot: {id: 'a'.repeat(64)}, results: [out, out, edge(citing, id, citing, 'A citing paper'), edge(citing, cited, citing, 'Wrong edge')]});
  assert.match(html, /<h3>Cites<\/h3>.*A cited paper/s);
  assert.match(html, /<h3>Cited by<\/h3>.*A citing paper/s);
  assert.equal(html.split(`/papers/${cited}/`).length, 2);
  assert.match(html, new RegExp(`/papers/${citing}/`));
  assert.ok(html.includes(`/api/papers/${id}/citations?limit=100&amp;offset=100&amp;snapshot=${'a'.repeat(64)}`));
  assert.doesNotMatch(html, /bad\.dev|Wrong edge/);
  assert.match(render(), /temporarily unavailable/);
});

test('resource provenance is preserved, dubious destinations are omitted and prose stays inert', () => {
  const good = 'https://github.com/org/code';
  const bad = ['javascript:evil()', '//bad.dev/x', 'http://bad.dev/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://secret.local/file', 'https://staging.ts.net/file', 'https://user:pass@bad.dev/x', 'https://bad.dev:8443/x', 'https://bad.dev/x?token=secret', 'https://bad.dev/x#access_token=secret'];
  const resource = url => ({kind: 'code', url, relationship: 'baseline', status: 'linked', note: '<img src=x onerror=evil()> https://bad.dev/x?token=secret'});
  const html = render({resources: [resource(good), resource(good), ...bad.map(resource)], extraction: {artifacts: [resource('https://github.com/org/not-selected')]}});
  assert.equal(html.split(`href="${good}"`).length, 2);
  assert.match(html, /Code: .*github\.com\/org\/code.*\(baseline\)/);
  assert.match(html, /licensing and reproducibility may not have been checked/);
  assert.match(html, /&lt;img src=x onerror=evil\(\)&gt; \[link omitted\]/);
  for (const url of bad) assert.ok(!html.includes(url), url);
  assert.doesNotMatch(html, /<img src=x|not-selected/);
  assert.match(render({extraction: {artifacts: [{kind: 'project page', url: good, note: 'Project description'}]}}), /project page:.*relationship unconfirmed/);
});
