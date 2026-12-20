import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogue, series} from '../public/timeline/chart.mjs';

const sample = [
  ['V-JEPA', '2023-12-31T23:59:59Z'],
  ['LeJEPA', '2024-01-01T00:00:00Z'],
  ['Joint-Embedding Predictive Architectures', '2024-02-29'],
  ['JEPA with missing day', '2023'],
  ['Earlier background', '2018-05-04'],
  ['Undated JEPA', null],
  ['A related model', '2024-12-30'],
  ['Last JEPA', '2025-01-01']
];
function index(rows=sample) {
  return {view:'browser-index', coverage:{papers:rows.length}, papers:rows.map(([title,published],i)=>({
    work_id:`c224ea05-9416-4f4a-af67-${String(i).padStart(12,'0')}`,title,published,updated:'2026-03-15'
  }))};
}
const graph = (unit,scope='jepa') => series(catalogue(index()),scope,unit);

test('timeline keeps source precision, excludes undated work, and counts each eligible ID once', () => {
  for (const [scope,n] of [['jepa',6],['all',8]]) {
    for (const unit of ['year','month','week','day']) {
      const {periods,annual,undated,count}=graph(unit,scope);
      assert.equal(count,n);
      assert.equal(annual.length,1);
      assert.equal(undated.length,1);
      const expected=n-(unit==='year'?1:2);
      assert.equal(periods.reduce((sum,p)=>sum+p.total,0),expected);
      assert.equal(new Set(periods.flatMap(p=>p.bins.flatMap(b=>b.items.map(x=>x.id)))).size,expected);
    }
  }
  assert.deepEqual(graph('year').periods[0].bins.map(b=>b.items.length),[2,2,1]);
});

test('Monday weeks cross years, UTC boundaries, empty bins, leap days and unfinished periods', () => {
  const weeks=graph('week','all').periods.flatMap(p=>p.bins);
  assert.ok(weeks.every(b=>new Date(b.t).getUTCDay()===1));
  assert.equal(weeks.find(b=>b.t===Date.UTC(2024,11,30)).items.length,2);
  assert.equal(weeks.find(b=>b.t===Date.UTC(2024,0,1)).items.length,1);
  const {periods}=graph('day');
  assert.equal(periods[0].bins.length,1);
  const feb=periods.find(p=>p.label==='February 2024');
  assert.equal(feb.bins.length,29);
  assert.equal(feb.bins[27].items.length,0);
  assert.equal(feb.bins[28].items.length,1);
  assert.equal(graph('month').periods[1].bins.length,12);
});

test('do not publish misleading counts from invalid dates or duplicate works', () => {
  const mixed=index(); mixed.papers[0].work_id=mixed.papers[1].work_id;
  assert.throws(()=>catalogue(mixed), /Invalid paper/);
  assert.throws(()=>catalogue(index([['JEPA','2023-02-29']])), /Invalid publication date/);
});
