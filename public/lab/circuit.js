// The same questions have different answers in each training recipe.
const variants = {
  railway: {
    left:['West, lamp on','x = (−1, +1)'], right:['East, lamp on','y = (+1, +1)'],
    a:['Shared encoder','u = −0.5'], b:['Same weights','t = +1.5'],
    predict:['Flip sign','t̂ = +0.5'], target:['No change','t = +1.5'],
    cost:'Squared error: 1',
    update:'Both branches update the same two encoder weights. The predictor learns its own multiplier.',
  },
  image: {
    left:['Visible patches','207 positions'], right:['Full image','256 positions'],
    a:['Student','207 × 1,280'], b:['Teacher','256 × 1,280'],
    predict:['Query 49 places','49 × 1,280'], target:['Normalize & select','49 × 1,280'],
    cost:'Smooth L1 over 62,720 numbers',
    update:'Gradients update the student and predictor. The teacher follows a moving average of the student. Sizes are for the center mask in the patch viewer.',
  },
  align: {
    left:['One crop','of image A'], right:['All crops','of image A'],
    a:['One network','one vector'], b:['Same network','one per crop'],
    predict:['Identity','keep this vector'], target:['Average','across crops'],
    cost:'Mean squared error to the center',
    update:'The same network processes every crop. Their mean supplies the target. A second loss tests the distribution across images. This is the minimal LeJEPA recipe.',
  },
  action: {
    left:['Recent frames','three in Reacher'], right:['Next frame','from the log'],
    a:['Image encoder','3 × 192'], b:['Same network','1 × 192'],
    predict:['Add actions','predict 192 values'], target:['Next state','192 values'],
    cost:'Mean squared error on the next state',
    update:'Gradients reach both uses of the same image encoder, the action encoder and the predictor. An extra distribution penalty acts on the image embeddings.',
  },
  language: {
    left:['Video','visual input'], right:['Written answer','“The train stops.”'],
    a:['Vision network','video features'], b:['Text network','answer features'],
    predict:['Condition on query','“What happens?”'], target:['Answer vector','one per example'],
    cost:'Match answers against others in the batch',
    update:'A question can condition the predictor during supervised fine-tuning. Initial training uses video-caption pairs without a query. The answer encoder and predictor learn together.',
  },
};
const panel = document.querySelector('#switchboard');
const buttons = panel.querySelectorAll('button');
const diagram = panel.querySelector('.wiring');
const defaults = diagram.cloneNode(true);
const note = panel.querySelector('.switch-note');
const intro = note.textContent;
for (const button of buttons) {
  button.onclick = () => {
    for (const b of buttons) b.setAttribute('aria-pressed', b === button);
    const spec = variants[button.dataset.circuit];
    if (!spec) {
      diagram.replaceChildren(...defaults.cloneNode(true).children);
      note.textContent = intro;
      return;
    }
    ['left','right','a','b','predict','target'].forEach((key,i) => {
      const slot = diagram.children[i];
      slot.children[0].textContent = spec[key][0];
      slot.children[1].textContent = spec[key][1];
    });
    diagram.lastElementChild.textContent = spec.cost;
    note.textContent = spec.update;
  };
}
