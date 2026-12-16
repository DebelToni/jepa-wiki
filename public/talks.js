const field = document.querySelector('#q');
const normalize = text => ' ' + text.toLowerCase().replace(/[-‐‑–]/g, '').replace(/[^\p{L}\p{N}:]+/gu, ' ');
field.value = new URLSearchParams(location.search).get('q') || '';
function filter() {
  const terms = normalize(field.value).trim().split(/\s+/).filter(Boolean).map(word => ' ' + word);
  let count = 0;
  for (const section of document.querySelectorAll('main section')) {
    for (const talk of section.querySelectorAll(':scope > ul > li')) {
      const description = normalize(talk.dataset.summary + ' ' + talk.textContent);
      talk.hidden = !terms.every(term => description.includes(term));
      if (talk.hidden) continue;
      count++;
      const hits = talk.querySelector('.hits');
      for (const chapter of hits.children) {
        const title = normalize(chapter.textContent);
        chapter.hidden = !terms.some(term => title.includes(term));
      }
      hits.hidden = !hits.querySelector('li:not([hidden])');
    }
    section.hidden = !section.querySelector(':scope > ul > li:not([hidden])');
  }
  document.querySelector('#matches').textContent = terms.length ? `${count} ${count === 1 ? 'talk' : 'talks'} found` : '';
}
field.addEventListener('input', filter);
filter();
