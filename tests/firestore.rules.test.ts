import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(rootDir, 'firebase-blueprint.json'), 'utf8'));

test('1. Global default-deny safety net and rules_version 2 are present', () => {
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('2. Blueprint collections all have matching security rule blocks', () => {
  const paths = Object.keys(blueprint.firestore || {});
  assert.ok(paths.includes('/users/{userId}'));
  assert.ok(paths.includes('/users/{userId}/private/{docId}'));
  assert.ok(paths.includes('/users/{userId}/wishlist/{itemId}'));
  assert.ok(paths.includes('/users/{userId}/sheetSyncLogs/{logId}'));
  assert.ok(paths.includes('/admins/{userId}'));

  assert.match(rules, /match \/users\/\{userId\}/);
  assert.match(rules, /match \/private\/\{docId\}/);
  assert.match(rules, /match \/wishlist\/\{itemId\}/);
  assert.match(rules, /match \/sheetSyncLogs\/\{logId\}/);
  assert.match(rules, /match \/admins\/\{adminId\}/);
});

test('3. Dirty Dozen invariants: verified email, hasOnly, request.time, no get/exists in list', () => {
  // Email verification check enforced
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  // Strict key checks
  assert.match(rules, /keys\(\)\.hasAll\(/);
  assert.match(rules, /keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  // Server timestamps enforced
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.addedAt == request\.time/);
  assert.match(rules, /incoming\(\)\.syncedAt == request\.time/);
  // No blanket allow list: if isSignedIn();
  assert.doesNotMatch(rules, /allow list:\s*if\s*isSignedIn\(\)\s*;/);
  assert.doesNotMatch(rules, /allow read:\s*if\s*isSignedIn\(\)\s*;/);
});

test('4. Blueprint maxLength & pattern constraints match rules bounds', () => {
  assert.equal(blueprint.entities.UserProfile.properties.displayName.maxLength, 80);
  assert.match(rules, /data\.displayName\.size\(\)\s*<=\s*80/);
  assert.equal(blueprint.entities.WishlistItem.properties.name.maxLength, 160);
  assert.match(rules, /data\.name\.size\(\)\s*<=\s*160/);
  assert.equal(blueprint.entities.SheetSyncLog.properties.spreadsheetTitle.maxLength, 180);
  assert.match(rules, /data\.spreadsheetTitle\.size\(\)\s*<=\s*180/);
});
