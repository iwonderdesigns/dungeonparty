// Planning fixture checks. Do not import this test-only evaluator into the product.
import {test} from 'bun:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const load=name=>JSON.parse(readFileSync(new URL(name+'.json',import.meta.url),'utf8'));
function fixture(pkg){
  const scenes=new Map(pkg.scenes.map(s=>[s.id,s]));
  assert.equal(pkg.schemaVersion,1);
  assert.equal(scenes.size,pkg.scenes.length);
  const current=scenes.get(pkg.entry);
  assert.ok(current);
  const facts={...pkg.facts}, pack=[];
  function allowed(c){
    if(c.all)return c.all.every(allowed);
    if(c.not)return !allowed(c.not);
    if(c.hasItem){ assert.ok(pkg.items.includes(c.hasItem)); return pack.includes(c.hasItem); }
    assert.ok(Object.hasOwn(facts,c.fact));
    return facts[c.fact]===c.equals;
  }
  function visible(){
    return {read:current.read,actions:current.actions.filter(a=>allowed(a.requires)).map(({id,label})=>({id,label})),
      exits:current.exits.filter(e=>allowed(e.requires)).map(({to,label})=>({to,label}))};
  }
  const action=current.actions[0];
  assert.equal(action.resolution.type,'partyConfirmation');
  function confirm(){
    if(!allowed(action.requires))return false;
    for(const effect of action.effects){
      if(effect.type==='givePartyItem'){
        assert.ok(pkg.items.includes(effect.item));
        pack.push(effect.item);
      }else{
        assert.equal(effect.type,'setFact');
        assert.ok(Object.hasOwn(facts,effect.fact));
        facts[effect.fact]=effect.value;
      }
    }
    return true;
  }
  function checkView(){
    const v=visible();
    assert.ok(!JSON.stringify(v).includes(current.dm.secret));
    assert.equal(v.exits.length,1);
    assert.equal(scenes.get(v.exits[0].to)?.terminal,true);
    return v;
  }
  const before=checkView();
  assert.equal(before.actions.length,1);
  assert.equal(pack.length,0);
  assert.ok(confirm());
  assert.equal(confirm(),false);
  assert.deepEqual(pack,pkg.items);
  const after=checkView();
  assert.equal(after.actions.length,0);
  assert.notEqual(before.exits[0].label,after.exits[0].label);
  assert.deepEqual(Object.values(facts),[true]);
}
for (const name of ['copperbell','midnight-express']){
  test(name+' shares the same condition, effect and view vocabulary',()=>fixture(load(name)));
  test(name+' rejects dangling exit',()=>{
    const pkg=load(name);
    pkg.scenes[0].exits[0].to='missing';
    assert.throws(()=>fixture(pkg),assert.AssertionError);
  });
}
