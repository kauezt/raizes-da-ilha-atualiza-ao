import test from 'node:test';
import assert from 'node:assert/strict';
import {
  collectDataUrlEntries,
  computeProportionalDataUrlBudgets,
  estimateFirestoreDocBytes,
  formatSaveErrorMessage,
  setAtPath,
  stripUndefinedDeep,
} from './firestorePayload';

test('stripUndefinedDeep removes nested undefined properties, undefined array entries, and non-finite numbers', () => {
  const input = {
    name: 'Moqueca',
    subtitle: undefined,
    price: Number.NaN,
    ratio: Infinity,
    nested: {
      ok: true,
      bad: undefined,
      items: [1, undefined, { label: 'P', extra: undefined }],
    },
  };

  const cleaned = stripUndefinedDeep(input) as any;
  assert.equal('subtitle' in cleaned, false);
  assert.equal(cleaned.price, 0);
  assert.equal(cleaned.ratio, 0);
  assert.equal('bad' in cleaned.nested, false);
  assert.deepEqual(cleaned.nested.items, [1, { label: 'P' }]);
});

test('computeProportionalDataUrlBudgets returns empty when document fits under maxDocBytes', () => {
  const doc = {
    id: 'settings',
    settings: {
      heroTitle: 'Raízes da Ilha',
      heroImage: 'data:image/jpeg;base64,' + 'A'.repeat(120_000),
    },
  };

  const budgets = computeProportionalDataUrlBudgets(doc, 860_000);
  assert.equal(budgets.length, 0);
});

test('computeProportionalDataUrlBudgets computes scaled budgets for oversized multi-image doc', () => {
  const bigImg = 'data:image/jpeg;base64,' + 'B'.repeat(400_000);
  const doc = {
    id: 'settings',
    settings: {
      heroImage: bigImg,
      aboutImage: bigImg,
      tourImage: bigImg,
    },
  };

  assert.ok(estimateFirestoreDocBytes(doc) > 860_000);
  const budgets = computeProportionalDataUrlBudgets(doc, 860_000);
  assert.equal(budgets.length, 3);

  const shrunk = structuredClone(doc);
  for (const target of budgets) {
    assert.ok(target.maxLength < 300_000);
    setAtPath(shrunk, target.path, 'data:image/jpeg;base64,' + 'C'.repeat(target.maxLength - 23));
  }
  assert.ok(estimateFirestoreDocBytes(shrunk) <= 860_000);
  assert.equal(collectDataUrlEntries(shrunk).length, 3);
});

test('formatSaveErrorMessage translates structured Firestore JSON errors into clear Portuguese messages', () => {
  const permErr = new Error(
    JSON.stringify({
      error: 'Missing or insufficient permissions.',
      operationType: 'write',
      path: 'site_content/settings',
      authInfo: { emailVerified: true },
    })
  );
  const msg = formatSaveErrorMessage(permErr);
  assert.ok(msg.includes('Permissão negada'));
  assert.ok(msg.includes('site_content/settings'));

  const sizeErr = new Error(
    JSON.stringify({
      error: 'INVALID_ARGUMENT: Document exceeds maximum size 1048576',
      operationType: 'write',
      path: 'site_content/settings',
    })
  );
  assert.ok(formatSaveErrorMessage(sizeErr).includes('1 MB'));

  const quotaErr = new Error('Quota exceeded.');
  assert.ok(formatSaveErrorMessage(quotaErr).includes('Quota exceeded'));
});
