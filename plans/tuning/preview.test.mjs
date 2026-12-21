import {test} from 'node:test';
import assert from 'node:assert/strict';
import {early,resolve} from './preview.mjs';
const sample=()=>({campaign:'copperbell',preset:{},adventure:{},session:{}});
test('Part 4 baseline and four-progress trial',()=>{
  const i=sample();
  assert.equal(early(resolve(i).values).toFixed(6),'0.647069');
  i.session['bridge.target']=4;
  assert.equal(early(resolve(i).values).toFixed(5),'0.74431');
});
test('overrides, false values and snapshot isolation',()=>{
  const i=sample();
  i.preset={'wizard.startHp':9,'fighter.powerAdvantage':false};
  i.adventure={'bridge.dc':13};
  i.session={'bridge.dc':11,'wizard.startHp':8};
  const snap=resolve(i);
  i.session['wizard.startHp']=12;
  assert.equal(snap.values['wizard.startHp'],8);
  assert.equal(snap.values['bridge.dc'],11);
  assert.equal(snap.source['bridge.dc'],'session');
  assert.equal(snap.values['fighter.powerAdvantage'],false);
  assert.throws(()=>{snap.values['bridge.dc']=7});
  assert.equal(resolve(sample()).values['wizard.startHp'],7);
});
for (const [why,layer,change] of [
  ['scope','adventure',{'potion.healing':15}],['unknown','session',{'admin':true}],
  ['fraction','session',{'bridge.dc':9.5}],['range','session',{'potion.healing':0}],
  ['boolean','preset',{'fighter.powerAdvantage':'false'}],['enum','session',{'mill.beltStop':'forever'}],
  ['pool','preset',{'inspiration.start':6}],['jobs','adventure',{'bridge.target':8}],
  ['scope preset','preset',{'bridge.dc':10}]
]) test('reject '+why,()=>assert.throws(()=>resolve({...sample(),[layer]:change})));
