import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const { LEVELS } = createRequire(import.meta.url)('../levels.js');
const source = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const merge = runInNewContext('(' + source.match(/function mergeProgress[\s\S]*?\n *\}/)[0] + ')', { LEVELS });

test('two open tabs can complete different levels in either order', () => {
  const ids = LEVELS.slice(0, 2).map(l => l.id);
  for (const [a,b] of [ids, [...ids].reverse()]) {
    let state = merge(null, {}, a);
    state = merge(state, { lastLevel: 2 });
    state = merge(state, {}, b);
    state = merge(state, { sound: false }, a);
    assert.deepEqual([...state.solved], ids);
    assert.equal(state.lastLevel, 2);
    assert.equal(state.sound, false);
  }
});

test('preferences cannot revive cleared progress', () => {
  assert.deepEqual([...merge(null, { sound: false }).solved], []);
});

test('switching modes keeps each board, its own undo stack and current progress', () => {
  const app = {mode:'levels',levelIndex:0,board:{ln:3},history:[{ln:2}],sound:true};
  const scope = {app, workspaces:new Map(),activeWorkspace:'level-0',clearTimeout,
    setTargetTilt(){},render(){},persistState(){}};
  const resume = runInNewContext('(' + source.match(/function resumeWorkspace[\s\S]*?\n  \}/)[0] + ')', scope);
  assert.equal(resume('sandbox'),false);
  Object.assign(app,{mode:'sandbox',board:{lx:1,ln:2,rn:5},history:[{lx:1,ln:2,rn:0}],sound:false});
  assert.equal(resume('sandbox'),true);
  assert.equal(resume('level-0'),true);
  assert.equal(app.history[0].ln,2);
  assert.equal(app.sound,false);
  assert.equal(resume('sandbox'),true);
  assert.equal(app.board.rn,5);
  assert.equal(app.history.pop().rn,0);
});
