// Aggregates the four analyze_design aspects into one weighted health score.
// Pure so it can be unit-tested without a live plugin.

// Bump on any change to how the score is computed, so a reader comparing two
// runs can tell a changed file from a changed formula. 1 was the formula
// before it carried a version; 2 left out categories with nothing in scope; 3
// leaves out those with fewer than MIN_SAMPLE things to measure.
export const HEALTH_SCORING_VERSION = 3;

// One item moves a category of n by 100/n points; under 5 a single node is a
// whole grade, so the category is not scored on so little.
export const MIN_SAMPLE = 5;

// Why a category with n things to measure is left out, or null to score it
function tooFew(n: number, none: string, one: string, many: string): string | null {
  if (n === 0) return none;
  if (n < MIN_SAMPLE) return `only ${n} ${n === 1 ? one : many} in scope; a score needs at least ${MIN_SAMPLE}`;
  return null;
}

export interface HealthInputs {
  // null = that aspect's analysis was unavailable (excluded, weights renormalize)
  color: { tokenCoverage: number; unboundCount: number; totalProperties: number } | null;
  layout: { autoLayoutCoverage: number; issueCount: number; totalFrames: number } | null;
  components: { totalInstances: number; detachedCount: number } | null;
  accessibility: { issueCount: number; checkedNodes: number } | null;
}

export interface CategoryScore {
  category: "color" | "layout" | "components" | "accessibility";
  score: number; // 0-100
  weight: number;
  note: string;
}

export interface HealthScore {
  scoringVersion: number;
  // 0-100 weighted over the scored categories; null when none had anything to measure
  score: number | null;
  grade: "A" | "B" | "C" | "D" | null;
  categories: CategoryScore[];
  // Categories with nothing in scope to measure. They are left out rather than
  // given full marks: not scored is not a pass.
  notScored: Array<{ category: CategoryScore["category"]; reason: string }>;
}

const WEIGHTS = { color: 0.3, layout: 0.25, components: 0.2, accessibility: 0.25 };

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

export function computeHealthScore(inputs: HealthInputs): HealthScore {
  const categories: CategoryScore[] = [];
  const notScored: HealthScore["notScored"] = [];

  const colorShort = inputs.color && tooFew(inputs.color.totalProperties, "no fills or strokes in scope", "fill or stroke", "fills or strokes");
  if (colorShort) {
    notScored.push({ category: "color", reason: colorShort });
  } else if (inputs.color) {
    categories.push({
      category: "color",
      score: clamp(inputs.color.tokenCoverage * 100),
      weight: WEIGHTS.color,
      note: `${Math.round(inputs.color.tokenCoverage * 100)}% of color properties bound to tokens (${inputs.color.unboundCount} unbound)`,
    });
  }
  const layoutShort = inputs.layout && tooFew(inputs.layout.totalFrames, "no frames in scope", "frame", "frames");
  if (layoutShort) {
    notScored.push({ category: "layout", reason: layoutShort });
  } else if (inputs.layout) {
    // Coverage sets the baseline; each concrete issue costs a little on top
    categories.push({
      category: "layout",
      score: clamp(inputs.layout.autoLayoutCoverage * 100 - inputs.layout.issueCount * 3),
      weight: WEIGHTS.layout,
      note: `${Math.round(inputs.layout.autoLayoutCoverage * 100)}% auto-layout coverage, ${inputs.layout.issueCount} issue(s)`,
    });
  }
  const componentsShort = inputs.components && tooFew(inputs.components.totalInstances, "no instances in scope", "instance", "instances");
  if (componentsShort) {
    notScored.push({ category: "components", reason: componentsShort });
  } else if (inputs.components) {
    const { totalInstances, detachedCount } = inputs.components;
    categories.push({
      category: "components",
      score: clamp((1 - detachedCount / totalInstances) * 100),
      weight: WEIGHTS.components,
      note: `${detachedCount}/${totalInstances} instances look detached`,
    });
  }
  const accessibilityShort =
    inputs.accessibility &&
    tooFew(inputs.accessibility.checkedNodes, "no text or targets in scope", "text layer or target", "text layers or targets");
  if (accessibilityShort) {
    notScored.push({ category: "accessibility", reason: accessibilityShort });
  } else if (inputs.accessibility) {
    categories.push({
      category: "accessibility",
      score: clamp(100 - inputs.accessibility.issueCount * 8),
      weight: WEIGHTS.accessibility,
      note: `${inputs.accessibility.issueCount} issue(s) found`,
    });
  }

  const totalWeight = categories.reduce((s, c) => s + c.weight, 0);
  const score =
    totalWeight > 0
      ? clamp(categories.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight)
      : null;

  const grade = score === null ? null : score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : "D";
  return { scoringVersion: HEALTH_SCORING_VERSION, score, grade, categories, notScored };
}
