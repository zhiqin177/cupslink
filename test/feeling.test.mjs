import {test} from 'node:test'
import assert from 'node:assert/strict'
import {study,summary,label,ratio} from '../scripts/feeling-counts.mjs'
test('独立评测 · 无分母、未知标签、本人跳过及匿名分组',()=>{
  const s=study()
  assert.equal(label('<|NEUTRAL|>'),'NEUTRAL')
  for(const tag of [undefined,'<|EMO_UNKNOWN|>','<|NOISE|>',''])assert.equal(label(tag),null)
  assert.equal(summary(s.people.A).错判率,'无分母')
  s.add('A',null,'HAPPY')
  s.add('A','SAD',null)
  s.add('A','ANGRY','SAD')
  s.add('A','NEUTRAL','HAPPY')
  s.add('A','HAPPY','HAPPY')
  s.add('A','NEUTRAL','NEUTRAL')
  assert.deepEqual(summary(s.people.A),{可标注:5,已判:4,错判率:'2/4 (50.0%)',未判断:1,覆盖率:'4/5 (80.0%)',本人跳过:1,平静误判率:'1/2 (50.0%)',非平静误判率:'1/2 (50.0%)',非平静未判:1})
  assert.equal(s.people.B.judged,0)
  assert.throws(()=>s.add('C','HAPPY','SAD'))
  for(let i=0;i<50;i++)s.add('B','HAPPY',i<10?'ANGRY':'HAPPY')
  assert.equal(summary(s.people.B).错判率,'10/50 (20.0%)')
  assert.equal(ratio(11,50),'11/50 (22.0%)')
  assert.equal(ratio(0,0),'无分母')
})
