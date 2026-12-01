const GRAVITIES = [1.62, 3.71, 5, 6];
const TARGET_MASSES = [6, 8, 10, 12, 15, 18, 20];
const PLAUSIBLE_MASSES = [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 18, 20, 22, 25];
const randStep = (min, max, step) => min + step * Math.floor(Math.random() * ((max - min) / step + 1));
const round1 = n => Math.round(n * 10) / 10;
const choose = list => list[Math.floor(Math.random() * list.length)];
const shuffle = list => {
  const values = [...list];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
};

const LEVEL2_B = [0.5, 1.0, 1.5, 2.0];
const LEVEL2_A = [0.05, 0.1, 0.2];
const LEVEL2_DT = [0.1, 0.2, 0.5];
const LEVEL2_TURNS = [50, 100, 150, 200, 250, 300];
const LEVEL2_MASS = [20, 30, 40, 50];
const LEVEL2_LIFT_B = [1, 2, 4];
const LEVEL2_LENGTH = [2, 5, 10];
const roundTo = (n, places = 1) => Math.round(n * (10 ** places)) / (10 ** places);

function generatePhysics2Params() {
  for (;;) {
    const B = choose(LEVEL2_B);
    const A = choose(LEVEL2_A);
    const dt = choose(LEVEL2_DT);
    const targetTurns = choose(LEVEL2_TURNS);
    const emf = roundTo(targetTurns * B * A / dt);
    const coils = [
      targetTurns,
      Math.round(emf * dt / B),
      Math.round(emf / (B * A)),
      Math.round(emf / (dt * B * A)),
      Math.round(targetTurns / 2),
    ];
    if (new Set(coils).size !== 5 || coils.some(n => !Number.isInteger(n) || n <= 0)) continue;

    const vp = emf;
    const np = choose([20, 40, 50, 100]);
    const ratio = choose([0.5, 2, 3, 4, 5]);
    const ns = np * ratio;
    const mass = choose(LEVEL2_MASS);
    const liftB = choose(LEVEL2_LIFT_B);
    const L = choose(LEVEL2_LENGTH);
    return {
      public: {
        induction: { B, A, dt, emf, coils: shuffle(coils) },
        transformer: { vp, np, vs: roundTo(vp * ratio) },
        lift: { mass, B: liftB, L, g: 9.8 },
      },
      private: { inductionTurns: targetTurns, transformerTurns: ns },
    };
  }
}

function checkPhysics2Stage(params, stage, answer) {
  if (!Number.isFinite(answer) || answer <= 0 || answer >= 100000) return null;
  if (stage === 'induction') {
    const { B, A, dt, emf } = params.induction;
    const target = params._inductionTurns;
    let errorType = answer < target ? 'too_low' : 'too_high';
    if (Math.abs(answer - emf * dt / B) < 0.5) errorType = 'forgot_area';
    else if (Math.abs(answer - emf / (B * A)) < 0.5) errorType = 'forgot_dt';
    else if (Math.abs(answer - emf / (dt * B * A)) < 0.5) errorType = 'inverted_dt';
    return { result: answer === target ? 'success' : 'incorrect', errorType: answer === target ? 'correct' : errorType };
  }
  if (stage === 'transformer') {
    const { vp, np, vs } = params.transformer;
    const target = params._transformerTurns;
    let errorType = answer < target ? 'too_low' : 'too_high';
    if (Math.abs(answer - np * vp / vs) < 0.5) errorType = 'inverted_ratio';
    else if (Math.abs(answer - (np + vs - vp)) < 0.5) errorType = 'added_difference';
    const success = Math.abs(answer - target) < 0.5;
    return { result: success ? 'success' : 'incorrect', errorType: success ? 'correct' : errorType };
  }
  if (stage === 'lift') {
    const { mass, B, L, g } = params.lift;
    const force = B * answer * L;
    const weight = mass * g;
    const success = Math.abs(force - weight) <= weight * 0.03;
    let errorType = force < weight ? 'too_low' : 'too_high';
    if (Math.abs(answer - mass / (B * L)) <= Math.max(0.01, (weight / (B * L)) * 0.03)) errorType = 'forgot_g';
    else if (Math.abs(answer - mass * g / B) <= Math.max(0.01, (weight / B) * 0.03)) errorType = 'forgot_L';
    return { result: success ? 'success' : 'incorrect', errorType: success ? 'correct' : errorType, force: roundTo(force), weight: roundTo(weight) };
  }
  return null;
}

function generatePhysicsParams() {
  const ge = choose(GRAVITIES);
  const targetMass = choose(TARGET_MASSES);
  const wt = round1(ge * targetMass);
  const earthDistractor = Math.round(wt / 9.8);
  const pool = PLAUSIBLE_MASSES.filter(m => m !== targetMass && m !== earthDistractor);
  return {
    public: {
      gravity: { ge, wt, crates: shuffle([targetMass, earthDistractor, ...shuffle(pool).slice(0, 2)]) },
      force: { mass: randStep(40, 200, 10), distance: randStep(6, 10, 0.5), time: randStep(4, 8, 0.5) },
      friction: { mass: randStep(10, 50, 5), mu: choose([0.2, 0.3, 0.4, 0.5, 0.6]), g: 9.8 },
    },
    private: { gravityTarget: targetMass },
  };
}

function checkStage(params, stage, answer) {
  if (!Number.isFinite(answer) || answer <= 0 || answer >= 100000) return null;
  if (stage === 'gravity') {
    const target = params._gravityTarget;
    const earthDistractor = Math.round(params.gravity.wt / 9.8);
    const errorType = answer === earthDistractor ? 'wrong_g' : answer < target ? 'too_light' : 'too_heavy';
    return { result: answer === target ? 'success' : 'incorrect', errorType: answer === target ? 'correct' : errorType };
  }
  if (stage === 'force') {
    const { mass, distance, time } = params.force;
    const accel = answer / mass;
    const tArrive = Math.sqrt((2 * distance) / accel);
    const diff = tArrive - time;
    const result = Math.abs(diff) <= 0.4 ? 'success' : diff < 0 ? 'too_high' : 'too_low';
    return { result, errorType: result === 'success' ? 'correct' : result, accel, tArrive };
  }
  if (stage === 'friction') {
    const { mass, mu, g } = params.friction;
    const expected = mu * mass * g;
    let errorType = answer < expected ? 'too_low' : 'too_high';
    if (Math.abs(answer - mu * mass) <= Math.max(1, expected * 0.03)) errorType = 'forgot_g';
    else if (Math.abs(answer - mass * g) <= Math.max(1, expected * 0.03)) errorType = 'only_weight';
    const success = Math.abs(answer - expected) <= expected * 0.03;
    return { result: success ? 'success' : 'incorrect', errorType: success ? 'correct' : errorType };
  }
  return null;
}

module.exports = { generatePhysicsParams, checkStage, generatePhysics2Params, checkPhysics2Stage };
