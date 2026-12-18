import {load, mount, picker} from './grids.js';

mount('patches', async () => {
  const [{images, masks}, features] = await Promise.all(['ijepa','features'].map(name => load(`/lab/${name}.json`)));
  const {width, height} = masks.find(m => m.id === features.mask);
  const $ = sel => document.querySelector(`#patches ${sel}`);
  const photo = $('#scene');
  const keys = ['coffee', 'chelsea', 'astronaut', 'eagle', 'camera'];
  let selected = 24, data, scale;
  const maps = ['#guess','#answer'].map(sel => {
    const el = $(sel);
    const map = picker(el, height, width, inspect);
    el.onpointermove = e => {
      if (e.pointerType === 'touch' || e.buttons !== 1) return;
      const i = map.buttons.indexOf(e.target);
      if (i !== -1 && selected !== i) inspect(i);
    };
    return map;
  });
  function inspect(i) {
    selected = i;
    const col = i % width, row = Math.floor(i / width);
    for (const map of maps) map.mark(i);
    $('.locate i').style.transform = `translate(${col*100}%,${row*100}%)`;
    $('#which-patch').textContent = `Row ${row+1}, column ${col+1}`;
    const pairs = data.a[i].map((p,j) => [p,data.b[i][j]]);
    $('#values').innerHTML = '<path d="M0 73H640" stroke="#9889aa"/>' + pairs.map((pair,j) =>
      pair.map((v,k) => `<rect x="${40*j+8+13*k}" y="${73-Math.max(0,v*scale)}" width="11" height="${Math.abs(v*scale)}" fill="${k?'#91e8d5':'#ffe277'}"/>`).join('')).join('');
  }
  function switchPhoto(id) {
    const image = images.find(item => item.id === id);
    data = features.images[id];
    scale = 66 / Math.max(...[...data.a,...data.b].flat().map(Math.abs));
    photo.src = `/lab/${image.path}`;
    photo.alt = image.alt;
    choices.forEach((b,j) => b.setAttribute('aria-pressed', keys[j] === id));
    maps.forEach((map,k) => map.buttons.forEach((button,i) => {
      const color = (k ? data.target : data.predicted)[i];
      button.style.backgroundColor = `rgb(${color.join(',')})`;
      button.setAttribute('aria-label',`${image.title}, ${k?'teacher':'prediction'}, row ${Math.floor(i/width)+1}, column ${i%width+1}`);
    }));
    inspect(selected);
  }
  const choices = keys.map(id => {
    const {path,title} = images.find(item => item.id === id);
    const button = document.createElement('button');
    const thumb = new Image(54,54);
    thumb.src = `/lab/${path}`;
    thumb.alt = title;
    button.append(thumb);
    button.onclick = () => switchPhoto(id);
    $('.photo-pick').append(button);
    return button;
  });
  switchPhoto(keys[0]);
  await photo.decode();
});
