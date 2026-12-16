const catalogue = 'https://jepa.toni.foo';
const query = (new URLSearchParams(location.search).get('q') || '').trim();
document.querySelector('#q').value = query;
const tokens = text => text.normalize('NFKC').toLowerCase().replace(/\u00ad/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Collapse only explicit, unambiguous paper links; never follow a pasted URL.
const references = new Set(Array.from(query.matchAll(/(?:^|[\s(\[<"'“])(?:https?:\/\/)?(?:(?:(?:www\.|export\.)?arxiv\.org\/(?:abs|pdf|src|html)|(?:www\.)?alphaxiv\.org\/(?:abs|overview)|huggingface\.co\/papers)\/|arxiv:\s*)(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?(?=$|[\s?#/.,;:!)\]>"'”])/gi), m => m[1]));
const bare = query.match(/^(\d{4}\.\d{4,5})(?:v\d+)?$/i);
const forum = query.match(/^https?:\/\/openreview\.net\/(?:forum|pdf)\?id=([A-Za-z0-9_-]{1,64})(?:[&#].*)?$/i);
const programme = query.match(/^https?:\/\/neurips\.cc\/(virtual\/2026\/(?:loc\/(?:atlanta|paris|sydney)\/)?(?:poster|oral)\/[1-9]\d*)\/?(?:[?#].*)?$/i);
const lookup = references.size === 1 ? [...references][0] : bare?.[1] ||
  (forum ? `https://openreview.net/forum?id=${forum[1]}` : programme ? `https://neurips.cc/${programme[1]}` : query);
const terms = tokens(lookup);
const phrase = terms.join(' ');
const listed = new Set();
const list = document.querySelector('#results ol');
const boosted = new Set(['2611.01815', '2610.31716']);
const ranked = [];

// A good title match can break a tie, but never outweigh a title prefix.
function addResult(item, id, title, text) {
  if (!phrase) return list.append(item);
  const words = tokens(title);
  const name = words.join(' ');
  const content = tokens(text);
  const coverage = field => terms.filter(word => field.includes(word)).length / terms.length;
  const titleMatch = coverage(words);
  const textMatch = coverage(content);
  let score = 45 * titleMatch + 10 * textMatch;
  if (` ${name} `.includes(` ${phrase} `)) score += 20;
  if (name.startsWith(phrase + ' ')) score += 10;
  if (boosted.has(id)) score += 7 * titleMatch + 2 * textMatch;
  if (name === phrase || id === lookup) score += 200;
  ranked.push({item, score});
}
function showRanked() {
  if (!phrase) return;
  ranked.sort((a, b) => b.score - a.score);
  list.replaceChildren(...ranked.map(result => result.item));
}

for (const item of document.querySelectorAll('main ul li')) {
  const link = item.querySelector('a');
  const id = link.pathname.split('/').pop();
  const text = `${item.textContent} ${item.dataset.terms || ''} arXiv ${id}`;
  const index = tokens(text);
  if (id !== lookup && !terms.every(word => index.some(token => token === word || (word.length >= 3 && token.includes(word))))) continue;
  listed.add(id);
  if (phrase) addResult(item, id, link.textContent, text);
}
if (query) {
  for (const group of document.querySelectorAll('main ul')) {
    group.hidden = group.previousElementSibling.hidden = true;
  }
  document.querySelector('#results h2').textContent = 'Search results';
  showRanked();
}

const statusLine = document.querySelector('[role=status]');
const more = document.querySelector('#results button');
async function load(path) {
  statusLine.textContent = 'Searching…';
  more.hidden = true;
  try {
    const response = await fetch(catalogue + path);
    if (response.status === 409) {
      statusLine.textContent = 'The catalogue changed. Search again to see the new results.';
      return;
    }
    if (response.status === 400) {
      statusLine.textContent = 'Try a shorter title or a direct paper link.';
      return;
    }
    if (!response.ok) throw Error(response.status);
    const data = await response.json();
    for (const paper of data.results) {
      if (listed.has(paper.arxiv_id)) continue;
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = catalogue + paper.links.html;
      link.textContent = paper.title;
      li.append(link, document.createElement('br'));
      const authors = paper.authors;
      li.append(authors.length > 4 ? `${authors[0]} et al.` : authors.join(', '));
      if (paper.published) li.append(` (${paper.published.slice(0, 4)})`);
      if (paper.arxiv_id) {
        const source = document.createElement('a');
        source.href = 'https://arxiv.org/abs/' + paper.arxiv_id;
        source.textContent = 'arXiv';
        li.append(' · ', source);
      }
      if (paper.summary) {
        const intro = paper.summary.split(/(?<=[.!?])\s+(?=[A-Z])/)[0];
        li.append(document.createElement('br'), intro.length > 380 ? intro.slice(0, 377) + '…' : intro);
      }
      addResult(li, paper.arxiv_id, paper.title, `${paper.title} ${authors.join(' ')} ${paper.summary || ''}`);
    }
    showRanked();
    statusLine.textContent = list.childElementCount || listed.size ? '' :
      `No match in the published catalogue for “${lookup}”. Try the paper title or arXiv ID.`;
    if (data.next) {
      more.hidden = false;
      more.onclick = () => load(data.next);
    }
  } catch {
    statusLine.textContent = 'Could not load the research catalogue.';
  }
}
if (query && !phrase) {
  statusLine.textContent = `No papers found for “${query}”.`;
  more.hidden = true;
} else {
  load('/api/search?limit=15' + (lookup ? '&q=' + encodeURIComponent(lookup) : ''));
}
