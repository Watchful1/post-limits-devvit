// `npm run build` doesn't read devvit.json: a misspelled key fails only at
// upload, and an endpoint no route serves is accepted everywhere and never
// fires. These tests check both.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import Ajv from 'ajv';

import { SETTINGS } from '../server/limits';

const root = fileURLToPath(new URL('../../', import.meta.url));
const readJson = (path: string) =>
  JSON.parse(readFileSync(`${root}${path}`, 'utf8'));

interface Config {
  triggers: Record<string, string>;
  scheduler: { tasks: Record<string, { endpoint: string; cron?: string }> };
  settings: {
    subreddit: Record<string, { type: string; validationEndpoint?: string }>;
  };
}
const config = readJson('devvit.json') as Config;

test('devvit.json matches the schema Devvit ships', () => {
  const schema = readJson(
    'node_modules/@devvit/shared-types/schemas/config-file.v1.json'
  );
  // ajv 6 doesn't know draft 2020-12; the parts this app uses validate without it.
  delete schema.$schema;
  const ajv = new Ajv({
    allErrors: true,
    validateSchema: false,
    unknownFormats: 'ignore',
    logger: false,
  });
  ajv.addSchema({}, 'https://developers.reddit.com/schema/products.json');
  const validate = ajv.compile(schema);
  assert.ok(validate(config), JSON.stringify(validate.errors, null, 2));
});

/** Asserts a route file registers `endpoint`, given where index.ts mounts it. */
function assertServed(
  endpoint: string,
  mount: string,
  file: string,
  router: string
): void {
  assert.ok(
    endpoint.startsWith(`${mount}/`),
    `${endpoint} is not under ${mount}`
  );
  const source = readFileSync(`${root}src/routes/${file}`, 'utf8');
  const path = endpoint.slice(mount.length);
  assert.ok(
    source.includes(`${router}.post('${path}'`),
    `${endpoint} is not served by src/routes/${file}`
  );
}

test('every trigger, task and settings endpoint is served', () => {
  for (const endpoint of Object.values(config.triggers)) {
    assertServed(endpoint, '/internal/triggers', 'triggers.ts', 'triggers');
  }
  for (const { endpoint } of Object.values(config.scheduler.tasks)) {
    assertServed(endpoint, '/internal/scheduler', 'scheduler.ts', 'scheduler');
  }
  for (const { validationEndpoint } of Object.values(
    config.settings.subreddit
  )) {
    if (validationEndpoint !== undefined)
      assertServed(
        validationEndpoint,
        '/internal/settings',
        'settings.ts',
        'settings'
      );
  }
});

test('every limit is checked when the settings are saved', () => {
  for (const [name, setting] of Object.entries(config.settings.subreddit)) {
    if (setting.type !== 'number') continue;
    assert.equal(
      setting.validationEndpoint,
      '/internal/settings/validate-limit',
      name
    );
  }
});

test('the check is scheduled every minute', () => {
  assert.equal(config.scheduler.tasks['check-posts']?.cron, '* * * * *');
});

test('the settings read in code are exactly the settings declared', () => {
  assert.deepEqual(
    Object.keys(config.settings.subreddit).sort(),
    Object.values(SETTINGS).sort()
  );
});
