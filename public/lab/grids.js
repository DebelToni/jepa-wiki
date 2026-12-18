// Two-dimensional picker: one Tab stop; arrow keys select neighbouring cells.
export function picker(container, rows, cols, choose) {
  container.style.gridTemplateColumns = `repeat(${cols},1fr)`;
  container.replaceChildren();
  const buttons = Array.from({length: rows * cols}, (_, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.onclick = () => choose(i);
    b.onkeydown = event => {
      const offsets = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-cols, ArrowDown:cols};
      if (!Object.hasOwn(offsets,event.key)) return;
      event.preventDefault();
      const j = i + offsets[event.key];
      if (!buttons[j] || (Math.abs(j-i) === 1 && Math.floor(j/cols) !== Math.floor(i/cols))) return;
      buttons[j].focus();
      choose(j);
    };
    container.append(b);
    return b;
  });
  return {buttons, mark(i) {
    buttons.forEach((b,j) => {
      b.setAttribute('aria-pressed',j === i);
      b.tabIndex = j === i ? 0 : -1;
    });
  }};
}

// Distance scale runs from dark purple through teal to hot yellow.
export function color(fraction) {
  const palette = [[43,17,84],[52,73,142],[21,139,145],[101,198,116],[255,219,66]];
  const v = Math.max(0, Math.min(1, fraction)) * (palette.length-1);
  const i = Math.min(palette.length-2, Math.floor(v));
  const rgb = palette[i].map((c,k) => Math.round(c + (v-i)*(palette[i+1][k]-c)));
  return `rgb(${rgb.join(',')})`;
}

// Load heavy data only as a reader approaches a lab. Keep the text lesson usable
// on a slow connection, or when a particular file is unavailable.
export function mount(id, start) {
  const figure = document.getElementById(id);
  const ui = figure.querySelector('.bench');
  const notice = figure.querySelector('.load-status');
  const observer = new IntersectionObserver(async entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer.disconnect();
    try {
      await start();
      ui.inert = false;
      notice.hidden = true;
    } catch (error) {
      console.error(error);
      ui.hidden = true;
      notice.textContent = 'Could not load these measurements. Reload the page to try again.';
    }
  }, {rootMargin:'1200px 0px'});
  observer.observe(figure);
}

export async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Missing measurements: ${response.status}`);
  const data = await response.json();
  if (data.schemaVersion !== 1) throw new Error('Unsupported measurement version');
  return data;
}
