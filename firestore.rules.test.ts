import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const blueprint = JSON.parse(fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'));
const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

test('Every Firestore path in firebase-blueprint.json has a matching match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.length >= 6, 'Expected at least 6 collections in blueprint');
  for (const fullPath of paths) {
    const collection = fullPath.split('/')[1];
    assert.ok(
      rules.includes(`match /${collection}/{`),
      `Missing match block in firestore.rules for collection: ${collection}`
    );
  }
});

test('Global Safety Net default-deny, verified email enforcement, and Red Team invariants exist', () => {
  assert.ok(rules.includes("rules_version = '2';"));
  assert.ok(rules.includes('match /{document=**} {\n      allow read, write: if false;\n    }'));
  assert.ok(rules.includes('request.auth.token.email_verified == true'));
  assert.ok(rules.includes("request.auth.token.email == 'kauezt1@gmail.com'"));
  assert.ok(rules.includes('function isValidId(id)'));
  assert.ok(rules.includes('incoming().createdAt == request.time'));
  assert.ok(rules.includes('incoming().updatedAt == request.time'));
  assert.ok(rules.includes('incoming().createdAt == existing().createdAt'));
  assert.ok(rules.includes("existing().status != 'completed'"));
});

test('Dirty Dozen constraints: allow list never calls get() or exists(), and no blanket open reads exist', () => {
  const listLines = rules
    .split('\n')
    .filter((line) => line.trim().startsWith('allow list:'));
  assert.ok(listLines.length >= 5);
  for (const line of listLines) {
    assert.equal(line.includes('exists('), false, `allow list must not call exists(): ${line}`);
    assert.equal(line.includes('get('), false, `allow list must not call get(): ${line}`);
    assert.equal(line.includes('isAdmin('), false, `allow list must not call isAdmin() with exists(): ${line}`);
  }
  assert.equal(/allow\s+read\s*:\s*if\s+true\s*;/.test(rules), false);
  assert.equal(/allow\s+write\s*:\s*if\s+true\s*;/.test(rules), false);
  assert.ok(rules.includes('function isValidRestaurantProfile('));
  assert.ok(rules.includes('match /restaurants/{restaurantId}'));
  assert.equal(rules.includes("'adminEmails'"), false, 'Public restaurants rule must never allow adminEmails PII field');
  assert.equal(rules.includes('exists(/databases/$(database)/documents/admins/'), false, 'isAdmin must not allow secondary /admins document escalation');
});

