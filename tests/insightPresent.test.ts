import { test } from "node:test";
import assert from "node:assert/strict";
import {
  agreementLabel,
  resultLabel,
  riskLabel,
  statusLabel,
  toneOf,
} from "../src/lib/insightPresent.ts";

test("a post with no result has no tone", () => {
  assert.equal(toneOf(undefined), null);
  assert.equal(toneOf(""), null);
  assert.equal(toneOf("unknown"), null);
  assert.equal(toneOf("Negative"), "negative");
});

test("result labels say what is known", () => {
  assert.equal(resultLabel("positive", "done"), "Mostly positive");
  assert.equal(resultLabel("negative", "done"), "Mostly negative");
  assert.equal(resultLabel("neutral", "done"), "Mostly neutral");
  assert.equal(resultLabel("mixed", "done"), "Mixed reactions");
  assert.equal(resultLabel(undefined, "done"), "No result yet");
  assert.equal(resultLabel(undefined, "scraping"), "Being analysed");
  assert.equal(resultLabel(undefined, "failed"), "Failed");
  // A tracked post keeps showing its last result while the next round runs.
  assert.equal(resultLabel("positive", "scraping"), "Mostly positive");
});

test("risk is given in words with the number", () => {
  assert.equal(riskLabel("1/5"), "Risk: low (1 of 5)");
  assert.equal(riskLabel("2/5"), "Risk: low (2 of 5)");
  assert.equal(riskLabel("3/5"), "Risk: medium (3 of 5)");
  assert.equal(riskLabel(4), "Risk: high (4 of 5)");
  assert.equal(riskLabel("5"), "Risk: high (5 of 5)");
  assert.equal(riskLabel(null), "Risk: not known");
  assert.equal(riskLabel("n/a"), "Risk: not known");
  assert.equal(riskLabel("9/5"), "Risk: not known");
});

test("status is plain", () => {
  assert.equal(statusLabel("queued"), "Queued");
  assert.equal(statusLabel("analyzing"), "Being analysed");
  assert.equal(statusLabel("stopped"), "Stopped");
  assert.equal(statusLabel("scraping"), "Being analysed");
  assert.equal(statusLabel("done"), "Ready");
  assert.equal(statusLabel("failed"), "Failed");
});

test("comment and reaction agreement is a sentence", () => {
  assert.equal(agreementLabel("fully_aligned"), "Comments and reactions agree");
  assert.equal(agreementLabel("partially_aligned"), "Comments and reactions partly agree");
  assert.equal(agreementLabel("misaligned"), "Comments and reactions disagree");
  assert.equal(agreementLabel("not aligned"), "Comments and reactions disagree");
  assert.equal(agreementLabel("conflicting"), "Comments and reactions disagree");
  // Unrecognised values are shown as written rather than guessed.
  assert.equal(agreementLabel("too_little_data"), "Too little data");
});
