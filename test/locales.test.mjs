import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const locales = readdirSync(new URL('_locales/', root)).filter((name) => !name.startsWith('.'));

test('every language has a short summary the store accepts, and a listing', () => {
  assert.ok(locales.includes(json('manifest.json').default_locale));
  for (const locale of locales) {
    const { message } = json(`_locales/${locale}/messages.json`).extDescription;
    assert.ok(message.length > 0 && message.length <= 132, `${locale}: ${message.length} characters`);
    if (locale !== 'en') assert.ok(existsSync(new URL(`store/listing/${locale}.txt`, root)), locale);
  }
});
