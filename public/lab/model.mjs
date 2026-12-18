// An exact population of transitions, small enough to differentiate by hand.
// A station and a lamp are each encoded as -1 or +1.
export const initial = {a: 1, b: 0.5, v: -1};
export const steps = 150;
export const rate = 0.06;

export function trip({a, b, v}, [s, l], [nextS, nextL]) {
  const context = a * s + b * l;
  const prediction = v * context;
  const target = a * nextS + b * nextL;
  const error = prediction - target;
  // The encoder is shared. Each weight gets gradients from BOTH of its uses.
  return {context, prediction, target, loss: error ** 2,
    da: 2 * error * (v * s - nextS), db: 2 * error * (v * l - nextL), dv: 2 * error * context};
}

export function objective(model, penalty, alternating) {
  const {a, b} = model;
  const variance = a * a + b * b;
  let prediction = 0, da = 0, db = 0, dv = 0;
  for (const s of [-1, 1]) for (const l of [-1, 1]) {
    for (const nextS of [-s, s]) for (const nextL of [-l, l]) {
      const pStation = nextS === s ? 0.1 : 0.9;
      const pLamp = alternating ? Number(nextL === -l) : 0.5;
      const prob = 0.25 * pStation * pLamp;
      const t = trip(model, [s, l], [nextS, nextL]);
      prediction += prob * t.loss;
      da += prob * t.da;
      db += prob * t.db;
      dv += prob * t.dv;
    }
  }
  const regularizer = penalty * (variance - 1) ** 2;
  da += 4 * penalty * (variance - 1) * a;
  db += 4 * penalty * (variance - 1) * b;
  return {prediction, variance, regularizer, total: prediction + regularizer, da, db, dv};
}

export function train(penalty, alternating) {
  const history = [];
  let model = initial;
  for (let i = 0; i <= steps; i++) {
    const result = objective(model, penalty, alternating);
    history.push({...model, ...result});
    const {da, db, dv} = result;
    model = {a: model.a - rate * da, b: model.b - rate * db, v: model.v - rate * dv};
  }
  return history;
}
