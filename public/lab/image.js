import {picker, color, load, mount} from './grids.js';

const $ = selector => document.querySelector('#patches ' + selector);
const region = $('#region'), donor = $('#donor');
const variants = [...document.querySelectorAll('#patches [data-swap]')];
const fmt = value => value.toFixed(3);

async function start() {
  const data = await load('/lab/ijepa.json');
  const {images, masks, grid} = data;
  const size = grid.imageSize;
  const d = grid.patchSize;
  const photos = new Map();
  await Promise.all(images.map(async source => {
    const img = new Image();
    img.src = '/lab/' + source.path;
    await img.decode();
    photos.set(source.id, img);
  }));
  let main = images[0], variant = 'matched', mask, scores, heat, selected;
  const buttons = images.map(photo => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', photo.title);
    const img = photos.get(photo.id);
    img.alt = photo.alt;
    b.append(img);
    b.onclick = () => selectPhoto(photo);
    $('.photo-pick').append(b);
    return b;
  });
  masks.forEach(m => region.add(new Option(m.title,m.id)));
  region.value = 'center';
  region.onchange = selectMask;
  donor.onchange = compare;
  variants.forEach(button => button.onclick = () => { variant = button.dataset.swap; render(); });

  function selectPhoto(photo) {
    const previous = donor.value;
    donor.replaceChildren();
    images.forEach((other,i) => {
      buttons[i].setAttribute('aria-pressed', other === photo);
      if (other !== photo) donor.add(new Option(other.title,other.id));
    });
    donor.value = previous ? (previous === photo.id ? main.id : previous) : 'coffee';
    main = photo;
    selectMask();
  }
  function selectMask() {
    mask = masks.find(m => m.id === region.value);
    heat = picker($('#heat'),mask.height,mask.width,i => {selected = i; render();});
    selected = Math.floor(mask.height / 2) * mask.width + Math.floor(mask.width / 2);
    $('#visible-count').textContent = `${mask.contextIndices.length} visible patches`;
    $('#target-count').textContent = `All ${grid.rows * grid.cols} patches`;
    $('#patch-count').textContent = mask.targetIndices.length;
    compare();
  }
  function compare() {
    const test = data.cases.find(c => c.imageId === main.id && c.maskId === mask.id);
    const other = test.wrongByImage.find(w => w.imageId === donor.value);
    scores = {matched:test.matched, whole:other, swapInside:other.swapInside, swapOutside:other.swapOutside};
    variants.forEach(b => b.querySelector('samp').textContent = fmt(scores[b.dataset.swap].meanSmoothL1));
    render();
  }
  function picture(canvas, outside, inside, col, row) {
    const ctx = canvas.getContext('2d');
    const rect = [mask.col*d,mask.row*d,mask.width*d,mask.height*d];
    ctx.setTransform(2,0,0,2,0,0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(photos.get(outside),0,0,size,size);
    if (inside) ctx.drawImage(photos.get(inside),...rect,...rect);
    else {
      ctx.fillStyle = '#211835';
      ctx.fillRect(...rect);
      ctx.strokeStyle = '#73678e';
      ctx.lineWidth = .5;
      mask.targetIndices.forEach(i => ctx.strokeRect(i%grid.cols*d,Math.floor(i/grid.cols)*d,d,d));
    }
    ctx.strokeStyle = '#ffdb42';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(...rect);
    ctx.strokeStyle = '#100a1c';
    ctx.lineWidth = 4;
    ctx.strokeRect(col*d,row*d,d,d);
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 2;
    ctx.strokeRect(col*d,row*d,d,d);
  }
  function render() {
    variants.forEach(b => b.setAttribute('aria-pressed', variant === b.dataset.swap));
    const score = scores[variant];
    const id = mask.targetIndices[selected];
    const row = Math.floor(id / grid.cols), col = id % grid.cols;
    const inside = ['swapInside','whole'].includes(variant) ? donor.value : main.id;
    const outside = ['swapOutside','whole'].includes(variant) ? donor.value : main.id;
    const name = key => images.find(img => img.id === key).title;
    picture($('#context-img'),main.id,null,col,row);
    picture($('#target-img'),outside,inside,col,row);
    $('#context-img').setAttribute('aria-label', `${main.title} with ${mask.title.toLowerCase()} rectangle missing`);
    $('#target-img').setAttribute('aria-label', `Teacher: ${name(outside)} outside, ${name(inside)} inside the rectangle`);
    heat.buttons.forEach((b,i) => {
      const idx = mask.targetIndices[i];
      const cost = score.patchSmoothL1[i];
      b.style.backgroundColor = color(cost / .6);
      b.title = `Row ${1+Math.floor(idx/grid.cols)}, column ${1+idx%grid.cols}: ${fmt(cost)}`;
      b.setAttribute('aria-label',b.title);
    });
    heat.mark(selected);
    $('#patch-mean').textContent = fmt(score.meanSmoothL1);
    $('.loss-ruler i').style.left = `${100 * score.meanSmoothL1 / .6}%`;
    $('#patch-score').textContent = `Row ${row+1}, column ${col+1} · loss ${fmt(score.patchSmoothL1[selected])}`;
    const caption = `Teacher: ${name(outside)} outside, ${name(inside)} inside.`;
    if ($('#patch-caption').textContent !== caption) $('#patch-caption').textContent = caption;
  }
  $('#restore-patch').onclick = () => {
    region.value = 'center';
    variant = 'matched';
    donor.value = '';
    selectPhoto(images[0]);
  };
  selectPhoto(main);
}
mount('patches', start);
