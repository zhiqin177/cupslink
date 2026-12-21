import {test} from 'node:test'
import assert from 'node:assert/strict'
import {destination,moved,dwell,holdTime} from '../public/gesture.js'
const origin={x:100,y:500}
const edit={left:190,right:302,top:360,bottom:424}
test('语音手势 · 静止长按、右上编辑优先、回滑、模糊区与取消滞回',()=>{
  const at=(x,y,last)=>destination(origin,x,y,edit,last)
  assert.equal(holdTime,350)
  assert.ok(!moved(origin,106,508))
  assert.ok(moved(origin,107,508))
  assert.equal(at(100,500),'normal')
  assert.equal(at(100,444),'cancel')
  assert.equal(at(100,445),'uncertain')
  assert.equal(at(100,462,'cancel'),'cancel')
  assert.equal(at(100,464,'cancel'),'normal')
  assert.equal(at(147,464,'edit'),'normal')
  assert.notEqual(at(148,464,'edit'),'normal')
  assert.equal(at(220,400,'cancel'),'edit')
  assert.equal(destination({x:275,y:500,flip:true},220,400,edit),'edit')
  assert.equal(destination({x:220,y:500},230,400,edit),'cancel')
  assert.equal(at(240,445,'edit'),'uncertain')
  assert.equal(at(99,590),'uncertain')
  assert.ok(dwell('好')>=1200)
  assert.ok(dwell('字'.repeat(70))>dwell('好'))
})
