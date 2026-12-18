import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const asset = path => readFileSync(new URL('../public/lab/' + path, import.meta.url));
const near = (a,b,eps=1e-6) => assert.ok(Math.abs(a-b) < eps, `${a} vs ${b}`);
const avg = a => a.reduce((x,y) => x+y,0)/a.length;

test('each prediction and target use the same positions and a consistent teacher color map', () => {
  const data = JSON.parse(asset('ijepa.json'));
  const features = JSON.parse(asset('features.json'));
  const m = data.masks.find(m => m.id === features.mask);
  assert.deepEqual([m.row,m.col,m.height,m.width],[5,5,7,7]);
  for (const {id} of data.images) {
    const {teacherMap,target,predicted,a,b,variance} = features.images[id];
    assert.equal(teacherMap.length,256);
    assert.deepEqual(target,m.targetIndices.map(i => teacherMap[i]));
    assert.ok(variance >= .30 && variance <= .38);
    for (const rows of [a,b,predicted]) assert.equal(rows.length,49);
    for (const rgb of [...predicted,...teacherMap]) {
      assert.equal(rgb.length,3);
      assert.ok(rgb.every(x => Number.isInteger(x) && x>=0 && x<=255));
    }
    for (const row of [...a,...b]) {
      assert.equal(row.length,16);
      assert.ok(row.every(Number.isFinite));
    }
    const measured = data.cases.find(c => c.imageId === id && c.maskId === m.id);
    for (const [i,row] of a.entries()) {
      const lowerBound = row.reduce((sum,v,j) => {
        const d = Math.max(0,Math.abs(v-b[i][j])-.0001); // rounded coordinates
        return sum + (d < 1 ? .5*d*d : d-.5);
      },0)/1280;
      assert.ok(lowerBound <= measured.matched.patchSmoothL1[i] + 1e-6);
    }
    if (id === 'chelsea') {
      const outside = measured.wrongByImage.find(d => d.imageId === 'coffee').swapOutside;
      near(measured.matched.meanSmoothL1,.075097);
      near(outside.meanSmoothL1,.392489);
      assert.ok(outside.meanSmoothL1 > 5*measured.matched.meanSmoothL1);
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

test('CEM replays use the same initial sample, actual fingertip endpoints and goal images as Reacher', () => {
  const runs = JSON.parse(asset('cem.json'));
  const {cells} = JSON.parse(asset('motion.json'));
  const paths = runs[0].rounds[0].paths.map(String).sort();
  assert.deepEqual(runs.map(r => r.goal), [5,0,3,19]);
  for (const {goal,target,rounds} of runs) {
    assert.equal(rounds.length,5);
    assert.deepEqual(rounds[0].paths.map(String).sort(), paths);
    cells[goal].fingertipXY.forEach((v,i) => near(1000*v,target[i+2],.051));
    for (const {paths,best,miss,mse} of rounds) {
      assert.equal(paths.length,64);
      assert.equal(best.length,26);
      assert.ok(mse > 0);
      const [,,x,y] = best.at(-1);
      near(Math.hypot(x-target[2],y-target[3]),miss,.2);
      near(paths[0].at(-1)[0],x,.56);
      near(paths[0].at(-1)[1],y,.56);
      for (const [a,b,c,d] of best) {
        near(Math.hypot(a,b),120,.08);
        near(Math.hypot(a-c,b-d),120,.15);
      }
    }
  }
  const [high,low,right,nearby] = runs.map(run => run.rounds);
  assert.ok(high.at(-1).miss < 10 && low.at(-1).miss > 420);
  const distances = low[1].paths.map(path => Math.hypot(path.at(-1)[0]-runs[1].target[2],path.at(-1)[1]-runs[1].target[3]));
  near(distances.at(-1),70,1);
  assert.equal(distances.indexOf(Math.min(...distances)),63);
  assert.ok(right[1].miss > right[0].miss);
  for (let i=2;i<5;i++) {
    assert.ok(nearby[i].miss > nearby[i-1].miss);
    assert.ok(nearby[i].mse < nearby[i-1].mse);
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
