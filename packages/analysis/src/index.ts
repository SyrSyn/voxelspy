export {
  ANALYSIS_LIMITS,
  AXIS_ALIGNED_BOX_METHOD,
  SAMPLE_SPACING_EDGE_FACTOR,
  SURFACE_DISTANCE_METHOD,
  WorkBudgetExceeded,
  WorkBudgetInternalError,
  analyzeModelPair,
  supportedAnalysisMethods,
} from "./analyze.js";
export type {
  AnalysisInput,
  AnalysisMethodCapability,
  AnalysisResourceLimits,
  Bounds,
} from "./analyze.js";
// `NumericRangeExceededError` is implemented in `spatial-index.ts` (shared by
// every entry point that queries a `TriangleSpatialIndex`) but is part of
// this package's public contract, not an internal detail: `analyzeModelPair`
// and `checkClearance` catch it and report it as their own
// `numeric-range-exceeded` indeterminate outcome, while every other entry
// point that can also encounter it (`measureOnModel`, `assessPrintability`,
// `estimateAlignment`, `simplifyModel`) has no indeterminate result variant
// to report it through and so lets it propagate unchanged -- exported here
// so a caller of those functions can name and catch it.
export { NumericRangeExceededError } from "./spatial-index.js";
export { summarizeModelComparison, summarizeModelGeometry } from "./summary.js";
export type {
  CompactAnalysisSummary,
  DeltaDirection,
  ModelBoundsSummary,
  ModelComparisonPresentationSummary,
  ModelPresentationDeltas,
  ModelPresentationSummary,
  ModelVolumeSummary,
  NumericDelta,
  TopologyExampleLocation,
  TopologySummary,
  VolumeDelta,
  VolumeUnavailableReason,
} from "./summary.js";
export {
  DEFAULT_MAX_MESH_BREAKDOWN_ENTRIES,
  DEFAULT_MAX_TOPOLOGY_EXAMPLES,
  InspectionResourceLimitError,
  MAX_MESH_BREAKDOWN_ENTRIES,
  MAX_TOPOLOGY_EXAMPLES,
  inspectModel,
} from "./inspect.js";
export type {
  InspectOptions,
  InspectionResult,
  MeshBreakdown,
  MeshBreakdownEntry,
  TopologyFinding,
  TopologyFindingKind,
  WatertightnessReason,
  WatertightnessVerdict,
} from "./inspect.js";
export {
  DEFAULT_MAX_BOUNDARY_LOOPS,
  DEFAULT_MAX_BOUNDARY_LOOP_POINTS,
  DEFAULT_MAX_ISSUE_ITEMS,
  MAX_BOUNDARY_LOOPS,
  MAX_BOUNDARY_LOOP_POINTS,
  MAX_ISSUE_ITEMS,
  diagnoseMeshHealth,
} from "./diagnose.js";
export type {
  BoundaryLoop,
  BoundaryLoopSet,
  DegenerateTriangleSet,
  EdgeSegmentSet,
  MeshHealthDiagnosis,
  MeshHealthOptions,
} from "./diagnose.js";
export type {
  TopologyDegenerateTriangle,
  TopologyEdgeSegment,
} from "./summary.js";
export { assessClearanceBound } from "./clearance-bound.js";
export {
  CLEARANCE_METHOD_ID,
  CLEARANCE_METHOD_VERSION,
  DEFAULT_MAX_INTERFERING_TRIANGLE_PAIRS,
  DEFAULT_MAX_TIGHT_REGIONS,
  MAX_INTERFERING_TRIANGLE_PAIRS,
  MAX_TIGHT_REGIONS,
  checkClearance,
} from "./clearance.js";
export type {
  CheckClearanceInput,
  CheckClearanceOptions,
  ClearanceCheckComplete,
  ClearanceCheckIndeterminate,
  ClearanceCheckResult,
  ClearanceInterference,
  ClearanceInterferenceVolume,
  ClearancePart,
  ClearancePlacement,
  ClearanceState,
  ClearanceTightRegion,
  ClearanceTightRegionSet,
  ClearanceTrianglePair,
  ClearanceWarning,
  ClosestPointPair,
} from "./clearance.js";
export {
  AlignmentGeometryError,
  AlignmentInputError,
  AlignmentResourceLimitError,
  DEFAULT_ICP_CONVERGENCE_TOLERANCE_MILLIMETRES,
  DEFAULT_MAX_ICP_ITERATIONS,
  MAX_CORRESPONDENCES,
  MAX_ICP_CONVERGENCE_TOLERANCE_MILLIMETRES,
  MAX_ICP_ITERATIONS,
  MIN_CORRESPONDENCES,
  POOR_FIT_RESIDUAL_RATIO,
  estimateAlignment,
} from "./alignment.js";
export type {
  AlignmentEstimate,
  AlignmentEvidence,
  AlignmentResidualStats,
  AlignmentTargetPlacement,
  AlignmentWarning,
  CorrespondencePoint,
  CorrespondencePointsInput,
  EstimateAlignmentInput,
  EstimateAlignmentOptions,
  IterativeClosestPointInput,
} from "./alignment.js";
export {
  DEFAULT_SNAP_TOLERANCE_MILLIMETRES,
  MAX_SNAP_TOLERANCE_MILLIMETRES,
  MeasurementInputError,
  MeasurementResourceLimitError,
  measureOnModel,
} from "./measure.js";
export type {
  BoundingExtentQuery,
  BoundingExtentResult,
  MeasureOptions,
  MeasurementQuery,
  MeasurementResult,
  PointToPointQuery,
  PointToPointResult,
  PointToSurfaceQuery,
  PointToSurfaceResult,
  SnapClassification,
  SnapPointInput,
  SnapPointOutcome,
  SnapPointQuery,
  SnapPointResult,
} from "./measure.js";
export {
  DEFAULT_MAX_SECTION_LOOP_POINTS,
  DEFAULT_MAX_SECTION_LOOPS,
  MAX_SECTION_LOOP_POINTS,
  MAX_SECTION_LOOPS,
  SectionInputError,
  SectionResourceLimitError,
  sectionModel,
} from "./section.js";
export type {
  SectionLoop,
  SectionLoopArea,
  SectionLoopSet,
  SectionOptions,
  SectionPlane,
  SectionResult,
  SectionWarning,
} from "./section.js";
export {
  DEFAULT_MAX_ISLAND_COMPONENTS,
  DEFAULT_MAX_OVERHANG_REGIONS,
  DEFAULT_MAX_WALL_THICKNESS_FINDINGS,
  DEFAULT_MAX_WALL_THICKNESS_SAMPLE_TRIANGLES,
  DEFAULT_OVERHANG_THRESHOLD_DEGREES_FROM_VERTICAL,
  DEFAULT_THIN_WALL_THRESHOLD_MILLIMETRES,
  MAX_ISLAND_COMPONENTS,
  MAX_OVERHANG_REGIONS,
  MAX_PLAUSIBLE_MODEL_DIMENSION_MILLIMETRES,
  MAX_THIN_WALL_THRESHOLD_MILLIMETRES,
  MAX_WALL_THICKNESS_FINDINGS,
  MAX_WALL_THICKNESS_SAMPLE_TRIANGLES,
  MIN_PLAUSIBLE_MODEL_DIMENSION_MILLIMETRES,
  PRINTABILITY_DISCLAIMER,
  PRINTABILITY_METHOD_ID,
  PRINTABILITY_METHOD_VERSION,
  PrintabilityInputError,
  PrintabilityResourceLimitError,
  assessPrintability,
} from "./printability.js";
export {
  TriangleLocatorInputError,
  TriangleLocatorResourceLimitError,
  flattenedTriangleLocator,
  resolveFlattenedTriangle,
} from "./triangle-locator.js";
export type {
  FlattenedTriangleLocation,
  FlattenedTriangleLocator,
  FlattenedTriangleLocatorOptions,
} from "./triangle-locator.js";
// `FlatGeometry` is `FlattenedTriangleLocator.geometry`'s own type, and
// `PlacedMeshId`/`PlacedInstanceId` are `FlattenedTriangleLocation.meshId`/
// `.instanceId`'s types -- all three are referenced by that already-public
// shape, so they must be independently nameable, not just structurally
// reachable through it. `flattenModel`, `collectPlacedInstances`, and every
// other `geometry.js` export stay unexported: this package's traversal-order
// contract deliberately requires resolving a reported `triangleIndex`
// through `flattenedTriangleLocator`/`resolveFlattenedTriangle`, never by a
// consumer re-deriving the flatten/placement walk itself (see
// `flattenModel`'s doc comment).
export type {
  FlatGeometry,
  PlacedInstanceId,
  PlacedMeshId,
} from "./geometry.js";
export type {
  AssessPrintabilityOptions,
  BuildVolumeCheck,
  BuildVolumeOptions,
  BuildVolumeOrientationFit,
  IslandCheck,
  IslandComponent,
  IslandOptions,
  IslandVolumeUnavailableReason,
  OverhangCheck,
  OverhangOptions,
  OverhangRegion,
  PrintabilityAssessment,
  PrintabilityWarning,
  ScaleObservation,
  WallThicknessCheck,
  WallThicknessFinding,
  WallThicknessOptions,
} from "./printability.js";
export {
  CERTIFICATION_DISCLAIMER,
  CERTIFICATION_METHOD_ID,
  CERTIFICATION_METHOD_VERSION,
  MAX_SIMPLIFY_INPUT_TRIANGLES,
  SIMPLIFY_METHOD_ID,
  SIMPLIFY_METHOD_VERSION,
  SimplifyInputError,
  SimplifyResourceLimitError,
  simplifyModel,
} from "./simplify.js";
export type {
  DirectionalDeviation,
  SimplificationCertification,
  SimplificationParameters,
  SimplificationResult,
  SimplifyGeometryCounts,
  SimplifyOptions,
  SimplifyReduction,
  SimplifyTarget,
  SimplifyWarning,
} from "./simplify.js";
export {
  SELF_INTERSECTION_LIMITS,
  checkSelfIntersections,
} from "./self-intersection.js";
export type {
  SelfIntersectionOptions,
  SelfIntersectionPair,
  SelfIntersectionResult,
} from "./self-intersection.js";
