import test from 'node:test';
import assert from 'node:assert/strict';
import { ANALYSES_OPTIONS, analysisOptionLabel } from '../src/domain/analysisOptions.js';

test('stable saved analysis values receive current web wording', () => {
  assert.deepEqual(ANALYSES_OPTIONS.map(analysisOptionLabel), ['All of the above', 'MRI Lesion Detection (MELD, DeepFCD, Texture Analysis)', 'PET + MRI Fusion (Cortex Fusion)', 'Volumetric Analysis (Cortex Metrix)', 'PET Asymmetry Index (NAM – PET)']);
  assert.equal(ANALYSES_OPTIONS[1], 'Lesion Deduction (MELD, Deep FCD, SWANe)');
  assert.equal(analysisOptionLabel('Legacy SWANe analysis'), 'Legacy Texture Analysis analysis');
  assert.equal(analysisOptionLabel(null), '');
  assert.equal(analysisOptionLabel('Legacy analysis'), 'Legacy analysis');
});
