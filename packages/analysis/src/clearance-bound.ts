import type { ClearanceCheckResult } from "./clearance.js";

/**
 * Assess whether the computed conservative estimate exceeds the desired
 * clearance. The estimate covers tessellated surface distance and keeps
 * measured interference and sampled proximity separate from this assessment.
 */
export function assessClearanceBound(result: ClearanceCheckResult) {
  if (result.state === "indeterminate") {
    return {
      outcome: "engine-indeterminate",
      lowerEstimateMillimetres: null,
    } as const;
  }
  // Distance to the opposite surface is 1-Lipschitz. A sample within the
  // spacing bound of a minimizing point can overstate its distance by at
  // most that spacing, for the represented triangle meshes in exact
  // arithmetic. The engine values themselves are computed in floating point.
  const spacing = result.uncertainty.parameters["maxSampleSpacingMillimetres"];
  const lowerEstimateMillimetres =
    typeof spacing === "number" &&
    Number.isFinite(spacing) &&
    spacing >= 0 &&
    Number.isFinite(result.minimumDistanceMillimetres) &&
    result.minimumDistanceMillimetres >= 0
      ? Math.max(0, result.minimumDistanceMillimetres - spacing)
      : null;
  if (result.state !== "clear") {
    return { outcome: "violation-observed", lowerEstimateMillimetres } as const;
  }
  const supportsClearance =
    lowerEstimateMillimetres !== null &&
    lowerEstimateMillimetres > result.desiredClearanceMillimetres;
  return {
    outcome: supportsClearance ? "supported" : "insufficient-evidence",
    lowerEstimateMillimetres,
  } as const;
}
