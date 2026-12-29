import test from "node:test";
import assert from "node:assert/strict";
import { evaluateLens, append, verify } from "../lib/ledger.ts";

test("three outcomes and boundary", () => {
  const base = {amount:500, threshold:500, blocked:false, evidence:true};
  assert.equal(evaluateLens(base).value, 1);
  assert.equal(evaluateLens({...base, amount:501}).value, 0);
  assert.equal(evaluateLens({...base, blocked:true}).value, -1);
  assert.equal(evaluateLens({...base, evidence:false}).value, 0);
  assert.equal(evaluateLens({...base, amount:NaN}).value, 0);
});
test("hash chain detects modified events", async () => {
  const events=[];
  await append(events,"Request","Test","input","output");
  await append(events,"Decision","Test","input","output");
  assert.equal(await verify(events),true);
  events[0].output="changed";
  assert.equal(await verify(events),false);
});
