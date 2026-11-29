import { describe, expect, test } from "bun:test";
import { HEALTH_SCORING_VERSION, computeHealthScore } from "./health.js";

describe("computeHealthScore", () => {
  test("perfect inputs score 100 / grade A", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 1, unboundCount: 0, totalProperties: 20 },
      layout: { autoLayoutCoverage: 1, issueCount: 0, totalFrames: 6 },
      components: { totalInstances: 10, detachedCount: 0 },
      accessibility: { issueCount: 0, checkedNodes: 12 },
    });
    expect(h.score).toBe(100);
    expect(h.grade).toBe("A");
    expect(h.categories.length).toBe(4);
  });

  test("weights blend category scores", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 0.5, unboundCount: 12, totalProperties: 24 }, // 50 * 0.30
      layout: { autoLayoutCoverage: 1, issueCount: 0, totalFrames: 6 }, // 100 * 0.25
      components: { totalInstances: 8, detachedCount: 2 }, // 75 * 0.20
      accessibility: { issueCount: 5, checkedNodes: 12 }, // 60 * 0.25
    });
    // 15 + 25 + 15 + 15 = 70
    expect(h.score).toBe(70);
    expect(h.grade).toBe("C");
  });

  test("missing aspects are excluded and weights renormalize", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 1, unboundCount: 0, totalProperties: 20 },
      layout: null,
      components: null,
      accessibility: { issueCount: 0, checkedNodes: 12 },
    });
    expect(h.score).toBe(100);
    expect(h.categories.length).toBe(2);
  });

  test("scores clamp at 0", () => {
    const h = computeHealthScore({
      color: null,
      layout: { autoLayoutCoverage: 0, issueCount: 50, totalFrames: 8 },
      components: null,
      accessibility: { issueCount: 99, checkedNodes: 12 },
    });
    const byCat = Object.fromEntries(h.categories.map((c) => [c.category, c.score]));
    expect(byCat.layout).toBe(0);
    expect(byCat.accessibility).toBe(0);
    expect(h.grade).toBe("D");
  });

  test("a category with nothing in scope is not scored, not given full marks", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 1, unboundCount: 0, totalProperties: 0 },
      layout: { autoLayoutCoverage: 1, issueCount: 0, totalFrames: 0 },
      components: { totalInstances: 0, detachedCount: 0 },
      accessibility: { issueCount: 5, checkedNodes: 12 }, // 60
    });
    expect(h.categories.map((c) => c.category)).toEqual(["accessibility"]);
    expect(h.notScored).toEqual([
      { category: "color", reason: "no fills or strokes in scope" },
      { category: "layout", reason: "no frames in scope" },
      { category: "components", reason: "no instances in scope" },
    ]);
    expect(h.score).toBe(60);
  });

  test("accessibility with no text or targets in scope is not scored", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 0.5, unboundCount: 4, totalProperties: 8 },
      layout: null,
      components: null,
      accessibility: { issueCount: 0, checkedNodes: 0 },
    });
    expect(h.categories.map((c) => c.category)).toEqual(["color"]);
    expect(h.notScored).toEqual([{ category: "accessibility", reason: "no text or targets in scope" }]);
    expect(h.score).toBe(50);
  });

  // One item moves a category of n by 100/n points: under 5, a single node is
  // a whole grade, so the category is left out rather than scored on noise
  test("a category with fewer than 5 things to measure is not scored either", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 0.5, unboundCount: 2, totalProperties: 4 },
      layout: { autoLayoutCoverage: 1, issueCount: 0, totalFrames: 5 },
      components: { totalInstances: 1, detachedCount: 1 },
      accessibility: { issueCount: 0, checkedNodes: 3 },
    });
    expect(h.categories.map((c) => c.category)).toEqual(["layout"]);
    expect(h.notScored).toEqual([
      { category: "color", reason: "only 4 fills or strokes in scope; a score needs at least 5" },
      { category: "components", reason: "only 1 instance in scope; a score needs at least 5" },
      { category: "accessibility", reason: "only 3 text layers or targets in scope; a score needs at least 5" },
    ]);
    expect(h.score).toBe(100);
  });

  test("with nothing scored there is no score and no grade", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 1, unboundCount: 0, totalProperties: 0 },
      layout: null,
      components: { totalInstances: 0, detachedCount: 0 },
      accessibility: null,
    });
    expect(h.score).toBeNull();
    expect(h.grade).toBeNull();
  });

  // The formula is a contract: a score is only comparable to another of the
  // same version. Changing what this case yields means bumping the version.
  test("the scoring formula is pinned to its version", () => {
    const h = computeHealthScore({
      color: { tokenCoverage: 0.42, unboundCount: 29, totalProperties: 50 },
      layout: { autoLayoutCoverage: 0.7, issueCount: 4, totalFrames: 10 },
      components: { totalInstances: 9, detachedCount: 2 },
      accessibility: { issueCount: 3, checkedNodes: 12 },
    });
    expect({ version: h.scoringVersion, score: h.score, grade: h.grade }).toEqual({
      version: HEALTH_SCORING_VERSION,
      score: 62,
      grade: "C",
    });
    expect(HEALTH_SCORING_VERSION).toBe(3);
  });
});
