// Display labels mirror the shared web contract; persisted analysis values stay unchanged.

export const ANALYSES_OPTIONS = [
  "Integrated Full Report",
  "Lesion Deduction (MELD, Deep FCD, SWANe)",
  "Cortex Fusion (PET+MRI Fusion)",
  "Cortex Metrix (Volumetric Analysis)",
  "NAM – PET (PET Asymmetric Index)",
];

const ANALYSIS_LABELS = {
  [ANALYSES_OPTIONS[0]]: "All of the above",
  [ANALYSES_OPTIONS[1]]: "MRI Lesion Detection (MELD, DeepFCD, Texture Analysis)",
  [ANALYSES_OPTIONS[2]]: "PET + MRI Fusion (Cortex Fusion)",
  [ANALYSES_OPTIONS[3]]: "Volumetric Analysis (Cortex Metrix)",
  [ANALYSES_OPTIONS[4]]: "PET Asymmetry Index (NAM – PET)",
};
export function analysisOptionLabel(value) {
  return ANALYSIS_LABELS[value] || String(value || "").replace(/\bSWAN[ei]?\b/gi, "Texture Analysis");
}

