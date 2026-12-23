const form = document.querySelector('main form');
const query = document.getElementById('question-q');
const rows = Array.from(document.querySelectorAll('#questions li'), row =>
  [row, (row.textContent + ' ' + row.dataset.terms).toLowerCase()]);
function search() {
  const terms = query.value.toLowerCase().trim().split(/\s+/);
  for (const [row, text] of rows) row.hidden = !terms.every(term => text.includes(term));
  document.getElementById('empty').hidden = rows.some(([row]) => !row.hidden);
}
query.value = new URLSearchParams(location.search).get('q') || '';
if (rows.length > 1 || query.value) form.hidden = false;
query.addEventListener('input', search);
search();
