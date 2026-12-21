// Standalone author preview. Only a trusted server may call the production resolver.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const catalog = read(new URL('./catalog.json', import.meta.url));
function check(ok, reason) {
  if (!ok) throw new Error(reason);
}
function entries(obj) {
  check(obj && typeof obj === 'object' && !Array.isArray(obj), 'Expected an object');
  return Object.entries(obj);
}
export function resolve(input) {
  for (const [key] of entries(input))
    check(['campaign','preset','adventure','session'].includes(key), 'Unknown field '+key);
  check(input.campaign === 'copperbell', 'Only Copperbell is modeled');
  const values = {}, source = {};
  const defaults = Object.fromEntries(entries(catalog).map(([k,s])=>[k,s.default]));
  for (const layer of ['defaults','preset','adventure','session']) {
    for (const [k,v] of entries(layer==='defaults' ? defaults : input[layer])) {
      check(Object.hasOwn(catalog,k), 'Unknown rule '+k);
      const s=catalog[k];
      if (layer==='preset') check(s.scope==='global','Preset cannot change '+k);
      if (layer==='adventure') check(s.scope===input.campaign,'Campaign cannot change '+k);
      const valid = s.type==='boolean' ? typeof v==='boolean' :
        s.type==='integer' ? Number.isInteger(v) && v>=s.min && v<=s.max :
        s.type==='enum' && s.choices.includes(v);
      check(valid,'Invalid value for '+k);
      values[k]=v;
      source[k]=layer;
    }
    check(values['inspiration.start']<=values['inspiration.cap'],'Starting pool exceeds cap');
    check(values['bridge.target']+values['bridge.setbacks']-1<=8,'Bridge may exhaust its eight jobs');
  }
  return Object.freeze({values:Object.freeze(values),source:Object.freeze(source)});
}
// Independent, equal-DC attempts, no help or equipment. Part 4 comparison only.
export function early(v,bonus=5) {
  const p=Math.min(1,Math.max(0,(21+bonus-v['bridge.dc'])/20));
  function chance(s,f) {
    if (s===v['bridge.target']) return 1;
    if (f===v['bridge.setbacks']) return 0;
    return p*chance(s+1,f)+(1-p)*chance(s,f+1);
  }
  return chance(0,0);
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const input=read(process.argv[2] || new URL('./trial.json',import.meta.url));
  const base=resolve({campaign:input.campaign,preset:{},adventure:{},session:{}});
  const {values,source}=resolve(input);
  for (const [key,value] of entries(values))
    if(value!==base.values[key]) console.log(catalog[key].label,base.values[key],'->',value,'('+source[key]+')');
  const pct=v=>(early(v)*100).toFixed(1)+'%';
  console.log('Early arrival (+5, default DC throughout, no aids):',pct(base.values),'->',pct(values));
  if(values['mill.beltStop']==='encounter') console.warn('Warning: the wedge loses its advantage over the lever.');
}
