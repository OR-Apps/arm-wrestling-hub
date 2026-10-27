// Dependency-free checks of selected reference modules; does not run the Jest suite.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const reference = path.join(root, 'example-project-tsm-manager-hub-main/tsm-manager-hub-main');
const crypto = require(path.join(reference, 'server/services/storeCrypto.js'));
const { createStore } = require(path.join(reference, 'server/services/stores.js'));
const { localOnly } = require(path.join(reference, 'server/middleware/localOnly.js'));
const temp = fs.mkdtempSync(path.join(__dirname, 'reference-check-'));
assert.ok(path.resolve(temp).startsWith(path.resolve(__dirname) + path.sep));
async function main() {
  const observations = {};
  try {
    const key = crypto.newKey();
    const envelope = JSON.parse(crypto.encryptValue({ value: 'sample' }, key, 'one'));
    assert.deepEqual(crypto.decryptEnvelope(envelope, key, 'one'), { value: 'sample' });
    assert.throws(() => crypto.decryptEnvelope(envelope, key, 'two'));
    const tampered = { ...envelope, tag: Buffer.alloc(16).toString('base64') };
    assert.throws(() => crypto.decryptEnvelope(tampered, key, 'one'));
    observations.encryption_roundtrip_name_binding_and_tamper_rejection = 'passed';
    const store = createStore('sample', { n: 0 }, { dataDir: temp, key });
    await Promise.all(Array.from({ length: 100 }, () => store.update(value => ({ n: value.n + 1 }))));
    assert.equal(store.read().n, 100);
    observations.one_instance_serializes_100_updates = 'passed';
    const noKey = createStore('sample', {}, { dataDir: temp });
    assert.throws(() => noKey.write({ n: 0 }));
    observations.keyless_encryption_downgrade_rejected = 'passed';
    const guard = localOnly({ ports: [3101], origins: ['http://localhost:3101'] });
    function check(method, headers, contentType = 'application/json') {
      let result = 'next';
      const req = { method, headers, is: value => value === contentType };
      const res = { status(code) { result = code; return this; }, json() { return this; } };
      guard(req, res, () => {});
      return result;
    }
    assert.equal(check('GET', { host: 'foreign.invalid' }), 403);
    assert.equal(check('POST', { host: 'localhost:3101', origin: 'https://foreign.invalid' }), 403);
    assert.equal(check('POST', { host: 'localhost:3101' }, 'application/x-www-form-urlencoded'), 415);
    assert.equal(check('POST', { host: 'localhost:3101', origin: 'http://localhost:3101' }), 'next');
    observations.local_host_origin_and_json_guards = 'passed';
    observations.current_node = process.version;
    observations.required_reference_node = '>=24; full build/tests not run on this Node 21 environment';
    fs.writeFileSync(path.join(__dirname, 'reference-results.json'), JSON.stringify(observations, null, 2) + '\n');
    console.log(JSON.stringify(observations, null, 2));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
