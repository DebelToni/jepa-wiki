import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {initial, objective, steps, train, trip} from '../public/lab/model.mjs';

const asset = path => readFileSync(new URL('../public/lab/' + path, import.meta.url));
const near = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b) < eps, `${a} vs ${b}`);
const avg = a => a.reduce((x,y) => x+y,0)/a.length;

test('the answer changes but the predictor never sees the second observation', () => {
  const when = (model,s,l) => trip(model,[-1,1],[s,l]);
  const sample = when(initial,1,1);
  for (const [k,v] of Object.entries({context:-.5,prediction:.5,target:1.5,loss:1,da:0,db:4,dv:1})) near(sample[k],v);
  assert.equal(when(initial,1,-1).loss,0);
  assert.equal(when(initial,-1,1).prediction,.5);
  for (const l of [1,-1]) {
    assert.equal(when({...initial,b:0},1,l).loss,0);
    assert.equal(when({...initial,b:0},-1,l).loss,4);
  }
});

test('all three railway objectives agree with the population formula, gradients and displayed outcomes', () => {
  for (const [lambda,blink] of [[0,false],[2,false],[2,true]]) {
    const history = train(lambda,blink);
    assert.equal(history.length,steps+1);
    for (const {a,b,v,total,variance} of history) {
      const model = {a,b,v};
      const loss = m => objective(m,lambda,blink).total;
      const V = a*a + b*b;
      near(variance,V);
      near(total,(1+v*v)*V+2*v*(.8*a*a+Number(blink)*b*b)+lambda*(V-1)**2);
      const result = objective(model,lambda,blink);
      for (const k in model) {
        const h = 1e-5;
        near(result['d'+k],(loss({...model,[k]:model[k]+h}) - loss({...model,[k]:model[k]-h}))/(2*h));
      }
    }
    const last = history.at(-1);
    if (!lambda) {
      near(history[1].v,-.946); near(history[1].a,.952); near(history[1].b,.38);
      assert.ok(last.variance<.00001);
    } else if (blink) {
      assert.ok(last.a < .002 && last.b>.999);
    } else {
      near(last.variance,.91);near(last.v,-.8);near(last.b,0);
    }
  }
});

test('photo swaps use the same positions and the article numbers follow from the patch arrays', () => {
  const data = JSON.parse(asset('ijepa.json'));
  const {images, masks, cases, controls} = data;
  assert.equal(images.length,5);
  assert.equal(cases.length,25);
  const groups = {matched:[], swapInside:[], swapOutside:[], wrong:[]};
  for (const {id} of images) for (const m of masks) {
    const c = cases.find(t => t.imageId === id && t.maskId === m.id);
    assert.equal(new Set([...m.targetIndices,...m.contextIndices]).size,256);
    for (let i=0;i<m.width*m.height;i++) {
      assert.equal(m.targetIndices[i],16*(m.row+Math.floor(i/m.width)) + m.col+i%m.width);
    }
    assert.equal(c.wrongByImage.length,4);
    for (const alt of images.filter(x => x.id !== id)) {
      const donor = c.wrongByImage.find(d => d.imageId === alt.id);
      const scores = {matched:c.matched, wrong:donor, swapInside:donor.swapInside, swapOutside:donor.swapOutside};
      for (const [label,score] of Object.entries(scores)) {
        assert.equal(score.patchSmoothL1.length, m.targetIndices.length);
        near(avg(score.patchSmoothL1),score.meanSmoothL1,1.1e-6);
        groups[label].push(...score.patchSmoothL1);
      }
    }
  }
  for (const [label, expected] of Object.entries({matched:.152219,swapInside:.320423,swapOutside:.340825,wrong:.392201})) {
    near(avg(groups[label]),expected);
  }
  const example = controls.smoothL1Example;
  for (const channel of example.coordinates) {
    const d = Math.abs(channel.prediction - channel.target);
    near(channel.smoothL1,d < 1 ? .5*d*d : d-.5,2e-6);
  }
  const walkthrough = cases.find(c => c.imageId==='astronaut' && c.maskId==='center');
  const donor = walkthrough.wrongByImage.find(d => d.imageId==='coffee');
  near(walkthrough.matched.patchSmoothL1[24],.239268);
  near(donor.swapOutside.patchSmoothL1[24],.329401);
  near(donor.swapInside.patchSmoothL1[24],.327371);
  for (const [name, losses] of Object.entries(groups)) {
    assert.equal(losses.length,4480);
    assert.ok(losses.every(x => x>=0 && x<=.6));
    near(avg(losses),controls.summary.strata.all.meanSmoothL1[name]);
  }
});

test('Reacher actually selects the illustrated plans from the full grid of costs', () => {
  const {cells, scores, atlas} = JSON.parse(asset('motion.json'));
  const png = asset(atlas.path);
  assert.equal(png.readUInt32BE(16),atlas.columns*atlas.tileWidth);
  assert.equal(png.readUInt32BE(20),atlas.rows*atlas.tileHeight);
  const picks = [], misses = [];
  for (let goal=0; goal<49; goal++) {
    const c = cells[goal];
    assert.equal(c.id,goal);assert.equal(c.row*7 + c.col,goal);
    assert.equal(c.frameTiles.length,5);
    assert.equal(c.frameTiles.at(-1),c.tile);
    assert.equal(c.actions.flat().length,25);
    const costs = scores.predictedMSE.map(row => row[goal]);
    const best = costs.indexOf(Math.min(...costs));
    picks.push(best);
    for (const {id, fingertipXY:[x,y]} of cells) {
      near(scores.fingertipDistance[id][goal], Math.hypot(x-c.fingertipXY[0],y-c.fingertipXY[1]));
      assert.equal(scores.oracleMSE[id][goal] === 0,id === goal);
    }
    misses.push(scores.fingertipDistance[best][goal]);
  }
  assert.equal(picks.filter((id,g) => id===g).length,30);
  assert.equal(picks[6],6);assert.equal(picks[19],12);
  assert.equal(misses.filter(d => d>0 && d<.002).length,14);
  assert.equal(misses.filter(d => d>=.025 && d<.066).length,5);
  const {goalId,candidates} = JSON.parse(asset('reacher-check.json'));
  const [chosen,actual] = candidates;
  assert.equal(picks[goalId],chosen.id);
  assert.equal(goalId,actual.id);
  assert.ok(chosen.withTrueHistoryMSE > actual.withTrueHistoryMSE);
  near(scores.predictedMSE[chosen.id][goalId],.364,.0005);
  near(scores.predictedMSE[actual.id][goalId],.546,.0005);
  near(avg(misses)*100,.435,.001);
  near(Math.max(...misses)*100,6.58,.005);
  near(avg(scores.fingertipDistance.flat())*100,12.99,.005);
});
