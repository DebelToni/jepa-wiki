export async function fetchTopics() {
  const response = await fetch('/api/taxonomy');
  if (!response.ok) throw Error(`Taxonomy HTTP ${response.status}`);
  const {taxonomy, counts} = await response.json();
  const children = new Map();
  for (const topic of taxonomy?.nodes ?? []) {
    if (!children.has(topic.parent)) children.set(topic.parent, []);
    children.get(topic.parent).push({...topic, count: counts[topic.id] ?? 0});
  }
  return children;
}

export async function fillCategory(select) {
  const children = await fetchTopics();
  const selected = select.value;
  select.options.length = 1;
  function add(parent, depth) {
    for (const {id, label} of children.get(parent) ?? []) {
      select.add(new Option('\u00a0\u00a0'.repeat(depth) + label, id));
      add(id, depth + 1);
    }
  }
  add(null, 0);
  if (selected && !Array.from(select.options).some(option => option.value === selected)) {
    select.add(new Option(selected, selected));
  }
  select.value = selected;
}

const tree = globalThis.document?.querySelector('#topic-tree');
if (tree) {
  const status = document.querySelector('#topics-status');
  status.textContent = 'Loading topics…';
  fetchTopics().then(children => {
    function render(parent, list) {
      for (const topic of children.get(parent) ?? []) {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = '/papers/?' + new URLSearchParams({category: topic.id});
        link.textContent = topic.label;
        item.append(link, ` (${topic.count.toLocaleString('en-US')})`);
        if (children.has(topic.id)) {
          const branch = document.createElement('ul');
          render(topic.id, branch);
          item.append(branch);
        }
        list.append(item);
      }
    }
    render(null, tree);
    tree.hidden = !tree.children.length;
    status.textContent = tree.hidden ? 'No topics are published yet.' : '';
  }).catch(() => {
    status.textContent = 'Could not load catalogue topics. Reload the page to try again.';
  });
}
