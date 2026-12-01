const assert = require('node:assert/strict');
const { generatePhysicsParams, checkStage, generatePhysics2Params, checkPhysics2Stage } = require('../levelEngine');

for (let i = 0; i < 1000; i++) {
  const { public: p, private: secret } = generatePhysicsParams();
  assert.ok([1.62, 3.71, 5, 6].includes(p.gravity.ge));
  assert.ok([6, 8, 10, 12, 15, 18, 20].includes(secret.gravityTarget));
  assert.equal(p.gravity.wt, Math.round(p.gravity.ge * secret.gravityTarget * 10) / 10);
  assert.equal(p.gravity.crates.length, 4);
  assert.equal(new Set(p.gravity.crates).size, 4);
  assert.ok(p.gravity.crates.includes(secret.gravityTarget));
  assert.ok(p.gravity.crates.includes(Math.round(p.gravity.wt / 9.8)));
  assert.equal(Object.hasOwn(p, '_gravityTarget'), false);
  assert.equal(p.force.mass % 10, 0);
  assert.ok(p.force.distance >= 6 && p.force.distance <= 14);
  assert.equal(p.force.distance * 2 % 1, 0);
  assert.ok(p.force.time >= 4 && p.force.time <= 8);
  assert.equal(p.force.time * 2 % 1, 0);
  assert.equal(p.friction.mass % 5, 0);
  assert.ok([0.2, 0.3, 0.4, 0.5, 0.6].includes(p.friction.mu));
  assert.equal(p.friction.g, 9.8);

  const privateParams = { ...p, _gravityTarget: secret.gravityTarget };
  assert.equal(checkStage(privateParams, 'gravity', secret.gravityTarget).result, 'success');
  const earthMass = Math.round(p.gravity.wt / 9.8);
  assert.equal(checkStage(privateParams, 'gravity', earthMass).errorType, 'wrong_g');
  assert.equal(checkStage(privateParams, 'gravity', secret.gravityTarget - 1).errorType, 'too_light');
  assert.equal(checkStage(privateParams, 'gravity', secret.gravityTarget + 1).errorType, 'too_heavy');
  const correctForce = p.force.mass * (2 * p.force.distance / (p.force.time ** 2));
  assert.equal(checkStage(privateParams, 'force', correctForce).result, 'success');
  assert.equal(checkStage(privateParams, 'force', correctForce * 4).result, 'too_high');
  assert.equal(checkStage(privateParams, 'force', correctForce / 4).result, 'too_low');
  assert.equal(checkStage(privateParams, 'friction', p.friction.mu * p.friction.mass * p.friction.g).result, 'success');
  assert.equal(checkStage(privateParams, 'friction', p.friction.mu * p.friction.mass).errorType, 'forgot_g');
  assert.equal(checkStage(privateParams, 'friction', p.friction.mass * 9.8).errorType, 'only_weight');
}

assert.equal(checkStage({ gravity: { wt: 98 }, _gravityTarget: 10 }, 'gravity', 0), null);
assert.equal(checkStage({}, 'unknown', 1), null);

for (let i = 0; i < 200; i++) {
  const { public: p, private: secret } = generatePhysics2Params();
  assert.ok([0.5, 1, 1.5, 2].includes(p.induction.B));
  assert.ok([0.05, 0.1, 0.2].includes(p.induction.A));
  assert.ok([0.1, 0.2, 0.5].includes(p.induction.dt));
  assert.equal(p.induction.emf, Math.round(secret.inductionTurns * p.induction.B * p.induction.A / p.induction.dt * 10) / 10);
  assert.equal(p.induction.coils.length, 5);
  assert.equal(new Set(p.induction.coils).size, 5);
  assert.ok(p.induction.coils.includes(secret.inductionTurns));
  assert.equal(Object.hasOwn(p, '_inductionTurns'), false);
  assert.equal(checkPhysics2Stage({ ...p, _inductionTurns: secret.inductionTurns,
    _transformerTurns: secret.transformerTurns }, 'induction', secret.inductionTurns).result, 'success');

  assert.equal(p.transformer.vp, p.induction.emf);
  assert.equal(checkPhysics2Stage({ ...p, _inductionTurns: secret.inductionTurns,
    _transformerTurns: secret.transformerTurns }, 'transformer', secret.transformerTurns).result, 'success');
  assert.equal(p.lift.g, 9.8);
  const liftParams = { ...p, _inductionTurns: secret.inductionTurns,
    _transformerTurns: secret.transformerTurns };
  const expectedCurrent = p.lift.mass * p.lift.g / (p.lift.B * p.lift.L);
  const result = checkPhysics2Stage(liftParams, 'lift', expectedCurrent);
  assert.equal(result.result, 'success');
  assert.equal(result.weight, Math.round(p.lift.mass * p.lift.g * 10) / 10);
  assert.equal(result.force, Math.round(p.lift.B * expectedCurrent * p.lift.L * 10) / 10);
  assert.equal(checkPhysics2Stage(liftParams, 'unknown', 1), null);
}
console.log('Level engines: 1000 Level 1 and 200 Level 2 randomized parameter/answer cases passed.');
