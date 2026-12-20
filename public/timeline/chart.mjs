const day = 86400000;
const title = /jepa|joint[\s\-‐‑–]+embedding[\s\-‐‑–]+predictive[\s\-‐‑–]+architecture/i;
const format = options => new Intl.DateTimeFormat('en-GB', {timeZone:'UTC', ...options});
const month = format({month:'short'}), longMonth = format({month:'long', year:'numeric'});
const short = format({day:'numeric', month:'short'}), date = format({day:'numeric', month:'short', year:'numeric'});
const iso = time => new Date(time).toISOString().slice(0,10);
const monday = time => time - (new Date(time).getUTCDay()+6)%7 * day;
const year = time => new Date(time).getUTCFullYear();
const firstOfMonth = (time, delta=0) => Date.UTC(year(time),new Date(time).getUTCMonth()+delta,1);
const weekLabel = (a,b) => `${year(a)===year(b) ? short.format(a) : date.format(a)} – ${date.format(b)}`;

export function catalogue(index) {
  if (index.view !== 'browser-index' || !index.papers.length || index.papers.length !== index.coverage.papers) throw Error('Invalid catalogue');
  const ids = new Set();
  const papers = index.papers.map(({work_id:id, title:name, published}) => {
    if (!/^[\da-f-]{36}$/.test(id) || ids.has(id) || !name) throw Error('Invalid paper');
    ids.add(id);
    const stamp = published || '';
    if (/^\d{4}$/.test(stamp)) return {id,name,yearOnly:stamp};
    if (!stamp) return {id,name};
    const time = Date.parse(stamp);
    if (!Number.isFinite(time) || iso(time) !== stamp.slice(0,10)) throw Error('Invalid publication date');
    return {id,name,time:Date.parse(iso(time))};
  });
  papers.sort((a,b)=>(b.time ?? -Infinity)-(a.time ?? -Infinity) || a.name.localeCompare(b.name));
  return {papers,last:papers[0].time};
}

// A year without a day is never placed in January. Weekly pages contain 13
// consecutive Mondays, including across New Year, anchored by the latest date.
export function series({papers,last}, scope, unit) {
  const selected = scope==='all' ? papers : papers.filter(p=>title.test(p.name));
  const byPeriod = new Map(), undated = [], annual = [];
  for (const p of selected) {
    if (p.yearOnly) annual.push(p);
    else if (p.time==null) { undated.push(p); continue; }
    if (p.yearOnly && unit!=='year') continue;
    let key;
    if (unit==='year') key=Date.UTC(p.yearOnly ? Number(p.yearOnly) : year(p.time),0,1);
    if (unit==='month') key=firstOfMonth(p.time);
    if (unit==='week') key=monday(p.time);
    if (unit==='day') key=p.time;
    if (!byPeriod.has(key)) byPeriod.set(key,[]);
    byPeriod.get(key).push(p);
  }
  const periods=[];
  function page(label,start,stop,next) {
    const bins=[];
    for (let t=start;t<stop && t<=last;t=next(t)) {
      const end=Math.min(next(t)-day,last);
      let label, tick;
      if (unit==='year') label=tick=String(year(t));
      if (unit==='month') { label=longMonth.format(t); tick=month.format(t); }
      if (unit==='week') { label=weekLabel(t,end); tick=short.format(t); }
      if (unit==='day') { label=date.format(t); tick=String(new Date(t).getUTCDate()); }
      bins.push({t,end,label,tick,items:byPeriod.get(t)||[]});
    }
    periods.push({label,bins,total:bins.reduce((n,b)=>n+b.items.length,0)});
  }
  const first=Math.min(...byPeriod.keys(),last);
  if (unit==='year') page(`${year(first)}–${year(last)}`,Date.UTC(year(first),0,1),last+day,t=>Date.UTC(year(t)+1,0,1));
  if (unit==='month') for (let y=year(last);y>=year(first);y--) page(String(y),Date.UTC(y,0,1),Date.UTC(y+1,0,1),t=>firstOfMonth(t,1));
  if (unit==='week') for (let t=monday(last);t>=first;t-=91*day) page(weekLabel(t-84*day,Math.min(last,t+6*day)),t-84*day,t+7*day,x=>x+7*day);
  if (unit==='day') for (let t=firstOfMonth(last);t>=firstOfMonth(first);t=firstOfMonth(t,-1)) page(longMonth.format(t),t,firstOfMonth(t,1),x=>x+day);
  return {periods,undated,annual,count:selected.length};
}

const $ = id => document.getElementById(id);
const count = n => `${n.toLocaleString('en-US')} paper${n===1?'':'s'}`;
function row(p) {
  const li=document.createElement('li'), a=document.createElement('a');
  a.href=`/papers/${p.id}/`; a.textContent=p.name;
  li.append(a);
  if (p.time!=null || p.yearOnly) li.append(' · '+(p.yearOnly || date.format(p.time)));
  return li;
}

function start(data) {
  const buttons=[...$('units').querySelectorAll('button')];
  let unit,scope,periods,period,active;
  function select(index, focus=false) {
    const bin=period.bins[index]; active=bin;
    const bars=[...$('bars').children];
    bars.forEach((b,i)=>{ b.setAttribute('aria-pressed',String(i===index)); b.tabIndex=i===index?0:-1; });
    if (focus) bars[index].focus({preventScroll:true});
    $('selection').textContent=`${bin.label} · ${count(bin.items.length)}`;
    $('papers').replaceChildren();
    function more() {
      const n=$('papers').childElementCount;
      $('papers').append(...bin.items.slice(n,n+15).map(row));
      $('more').hidden=$('papers').childElementCount>=bin.items.length;
    }
    $('more').onclick=more; more();
    const params=new URLSearchParams({scope,by:unit,date:iso(bin.t)});
    history.replaceState(null,'','?'+params);
  }
  function draw(i,anchor) {
    period=periods[i];
    $('period').selectedIndex=i;
    $('prev').disabled=i===periods.length-1;
    $('next').disabled=i===0;
    $('total').textContent=count(period.total);
    const bins=period.bins;
    const peak=Math.max(1,...bins.map(b=>b.items.length));
    const step=[1,2,3,4,5,8,10,15,20,25,30,40,50,75,100,150,200,250,500,1000,2500,5000].find(n=>n*4>=peak) || Math.ceil(peak/4);
    $('grid').replaceChildren();
    for (let j=4;j>=0;j--) {
      const line=document.createElement('span');line.textContent=String(j*step);$('grid').append(line);
    }
    $('bars').className=unit;
    $('bars').classList.toggle('dense',bins.length>16);
    $('bars').replaceChildren(...bins.map((bin,j)=>{
      const b=document.createElement('button'); const n=bin.items.length;
      b.title=`${bin.label}: ${count(n)}`; b.setAttribute('aria-label',b.title);
      const block=document.createElement('span'), value=document.createElement('b'), tick=document.createElement('span');
      block.className='column';value.textContent=String(n);tick.className='tick';tick.textContent=bin.tick;
      block.style.height=`${100*n/(4*step)}%`; block.classList.toggle('empty',n===0); block.append(value); b.append(block,tick);
      b.onclick=()=>select(j);
      b.onkeydown=e=>{
        const to={ArrowLeft:j-1,ArrowRight:j+1,Home:0,End:bins.length-1}[e.key];
        if (to!=null) { e.preventDefault();select(Math.max(0,Math.min(to,bins.length-1)),true); }
      };
      return b;
    }));
    let j=bins.findIndex(b=>anchor>=b.t && anchor<=b.end);
    if (j<0) j=bins.findLastIndex(b=>b.items.length);
    select(j<0 ? bins.length-1 : j);
  }
  function display(nextUnit,anchor) {
    unit=nextUnit;scope=$('scope').value;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.value===unit)));
    const s=series(data,scope,unit);periods=s.periods;
    const precise=s.count-s.annual.length-s.undated.length;
    $('period').replaceChildren(...periods.map((p,i)=>new Option(p.label,String(i))));
    $('coverage').textContent=`${(unit==='year'?s.count-s.undated.length:precise).toLocaleString('en-US')} of ${s.count.toLocaleString('en-US')} have dates at this scale`;
    $('precision').textContent=`${count(precise)} with a full date, ${s.annual.length} with a year only and ${s.undated.length} without a date. Year-only entries count only in the annual view.`;
    $('missing').replaceChildren();
    for (const [label,items] of [['Year only',s.annual],['Undated',s.undated]]) {
      if (!items.length) continue;
      const list=document.createElement('ul'),heading=document.createElement('b');
      heading.textContent=label;list.append(...items.map(row));$('missing').append(heading,list);
    }
    const i=periods.findIndex(({bins})=>anchor>=bins[0].t && anchor<=bins.at(-1).end);
    draw(i<0?0:i,anchor);
  }
  buttons.forEach(b=>b.onclick=()=>{if (b.value!==unit) display(b.value,active.end);});
  $('scope').onchange=()=>display(unit,active.t);
  $('period').onchange=()=>draw($('period').selectedIndex);
  $('prev').onclick=()=>draw($('period').selectedIndex+1);
  $('next').onclick=()=>draw($('period').selectedIndex-1);
  $('coverage').onclick=e=>{e.preventDefault();$('dates').open=true;$('dates').scrollIntoView();};
  $('cutoff').textContent=`Catalogue through ${date.format(data.last)}.`;
  const query=new URLSearchParams(location.search);
  $('scope').value=query.get('scope')==='all'?'all':'jepa';
  display(buttons.find(b=>b.value===query.get('by'))?.value || 'month',Date.parse(query.get('date')));
  $('status').hidden=true;$('timeline').hidden=false;
}

if (typeof document!=='undefined') {
  fetch('/catalog-index.json').then(response=>{
    if (!response.ok) throw Error(`Index: HTTP ${response.status}`);
    return response.json();
  }).then(index=>start(catalogue(index))).catch(error=>{
    $('status').textContent='The catalogue is unavailable. Reload to try again.';
    console.error(error);
  });
}
