const assert = require('assert');
const { DirSetAttributeMulti, MAX_ASSIGNMENTS } = require('../tiledeskChatbotPlugs/directives/DirSetAttributeMulti');
const { DirectivesChatbotPlug } = require('../tiledeskChatbotPlugs/DirectivesChatbotPlug');
const { Directives } = require('../tiledeskChatbotPlugs/directives/Directives');

// --- Test doubles (no Redis, no network) --------------------------------------
// The real TiledeskChatbot.allParametersStatic / addParameterStatic run on top of this cache,
// so every row really reads the attributes written by the rows above it.

function makeTdCache(vars) {
  const params = {};
  for (const k of Object.keys(vars || {})) params[k] = JSON.stringify(vars[k]);
  const hsets = [];
  return {
    hgetall: async () => ({ ...params }),
    hset: async (key, field, value) => { hsets.push(field); params[field] = value; },
    _params: params,
    _hsets: hsets,
  };
}

function makeContext(vars) {
  return { requestId: 'req-multi-1', tdcache: makeTdCache(vars), chatbot: {}, supportRequest: {}, reply: {} };
}

/** The attributes as the flow sees them after the action. */
function attributesOf(context) {
  const out = {};
  for (const [k, v] of Object.entries(context.tdcache._params)) out[k] = JSON.parse(v);
  return out;
}

function run(context, action) {
  const d = new DirSetAttributeMulti(context);
  return new Promise((resolve) => {
    let calls = 0;
    d.execute({ name: 'setattribute-multi', action }, () => { calls++; });
    setTimeout(() => resolve({ calls }), 50);
  });
}

const val = (value, extra) => ({ value, isVariable: false, ...(extra || {}) });
const attr = (name, extra) => ({ value: name, isVariable: true, ...(extra || {}) });
const row = (destination, operands, operators) => ({ destination, operation: { operands, ...(operators ? { operators } : {}) } });
const multi = (assignments) => ({ _tdActionType: 'setattribute-multi', _tdActionId: 'm1', assignments });

// --- Tests --------------------------------------------------------------------

describe('DirSetAttributeMulti (setattribute-multi)', function () {

  describe('registration', function () {
    it('is a new directive: setattribute and setattribute-v2 keep their own', function () {
      assert.strictEqual(Directives.SET_ATTRIBUTE_MULTI, 'setattribute-multi');
      assert.strictEqual(Directives.SET_ATTRIBUTE, 'setattribute');
      assert.strictEqual(Directives.SET_ATTRIBUTE_V2, 'setattribute-v2');
    });

    it('the plug maps setattribute-multi to DirSetAttributeMulti', function () {
      const source = require('fs').readFileSync(require.resolve('../tiledeskChatbotPlugs/DirectivesChatbotPlug'), 'utf8');
      assert.ok(/\[Directives\.SET_ATTRIBUTE_MULTI\]:\s*DirSetAttributeMulti/.test(source));
      assert.ok(DirectivesChatbotPlug);
    });
  });

  describe('setting several attributes', function () {
    it('sets every row, constants and attributes', async function () {
      const context = makeContext({ first: 'Mario' });
      const { calls } = await run(context, multi([
        row('name', [attr('first')]),
        row('city', [val('Roma')]),
        row('count', [val('3'), val('4')], ['addAsNumber']),
      ]));
      assert.strictEqual(calls, 1);
      const a = attributesOf(context);
      assert.strictEqual(a.name, 'Mario');
      assert.strictEqual(a.city, 'Roma');
      assert.strictEqual(a.count, 7);
    });

    it('runs the rows in order: a row sees the values set above it', async function () {
      const context = makeContext({});
      await run(context, multi([
        row('a', [val('5')]),
        row('b', [attr('a'), val('1')], ['addAsNumber']),
        row('c', [attr('b'), val('2')], ['multiplyAsNumber']),
      ]));
      const a = attributesOf(context);
      assert.strictEqual(a.b, 6);
      assert.strictEqual(a.c, 12);
      assert.deepStrictEqual(context.tdcache._hsets, ['a', 'b', 'c']);
    });

    it('the same attribute twice: the last row wins', async function () {
      const context = makeContext({});
      await run(context, multi([row('x', [val('1')]), row('x', [val('2')])]));
      assert.strictEqual(attributesOf(context).x, '2');
    });

    it('fills {{templates}} in the values', async function () {
      const context = makeContext({ first: 'Mario', last: 'Rossi' });
      await run(context, multi([row('full', [val('{{first}} {{last}}')])]));
      assert.strictEqual(attributesOf(context).full, 'Mario Rossi');
    });

    it('applies functions and string concatenation like Set attribute V2', async function () {
      const context = makeContext({ city: 'roma', n: 2.6 });
      await run(context, multi([
        row('upper', [attr('city', { function: 'upperCaseAsString' })]),
        row('rounded', [attr('n', { function: 'roundAsNumber' })]),
        row('label', [attr('city'), val('-'), attr('n')], ['addAsString', 'addAsString']),
      ]));
      const a = attributesOf(context);
      assert.strictEqual(a.upper, 'ROMA');
      assert.strictEqual(a.rounded, 3);
      assert.strictEqual(a.label, 'roma-2.6');
    });

    it('supports a dynamic destination, like V2', async function () {
      const context = makeContext({ field: 'email' });
      await run(context, multi([row('{{field}}', [val('a@b.it')])]));
      assert.strictEqual(attributesOf(context).email, 'a@b.it');
    });
  });

  describe('rows that cannot run', function () {
    it('skips a row without attribute and still runs the others', async function () {
      const context = makeContext({});
      await run(context, multi([
        row('a', [val('1')]),
        row('', [val('lost')]),
        row('   ', [val('lost')]),
        row('b', [val('2')]),
      ]));
      assert.deepStrictEqual(context.tdcache._hsets, ['a', 'b']);
    });

    it('skips a row without value, null rows and rows that are not objects', async function () {
      const context = makeContext({});
      await run(context, multi([
        null,
        'oops',
        { destination: 'x' },
        { destination: 'y', operation: { operands: [] } },
        row('ok', [val('1')]),
      ]));
      assert.deepStrictEqual(context.tdcache._hsets, ['ok']);
    });

    it('a row invalid for V2 (operators that do not match) is skipped by V2, the next row runs', async function () {
      const context = makeContext({});
      await run(context, multi([
        row('bad', [val('1'), val('2')], []),
        row('good', [val('3')]),
      ]));
      assert.deepStrictEqual(context.tdcache._hsets, ['good']);
    });

    it('no assignments, empty assignments or no action: callback once, nothing written', async function () {
      for (const action of [multi(undefined), multi([]), multi('x')]) {
        const context = makeContext({});
        const { calls } = await run(context, action);
        assert.strictEqual(calls, 1);
        assert.deepStrictEqual(context.tdcache._hsets, []);
      }
      const context = makeContext({});
      let calls = 0;
      new DirSetAttributeMulti(context).execute({ name: 'setattribute-multi' }, () => { calls++; });
      await new Promise((r) => setTimeout(r, 20));
      assert.strictEqual(calls, 1);
    });

    it('stops at the safety limit', async function () {
      const context = makeContext({});
      const rows = Array.from({ length: MAX_ASSIGNMENTS + 5 }, (_, i) => row('a' + i, [val(String(i))]));
      const executed = await new DirSetAttributeMulti(context).go(multi(rows));
      assert.strictEqual(executed, MAX_ASSIGNMENTS);
      assert.strictEqual(context.tdcache._hsets.length, MAX_ASSIGNMENTS);
    });
  });

  describe('the flow definition is not changed', function () {
    it('does not overwrite the operand values of the action', async function () {
      const context = makeContext({ first: 'Mario' });
      const action = multi([row('full', [val('{{first}}!')])]);
      const before = JSON.stringify(action);
      await run(context, action);
      assert.strictEqual(attributesOf(context).full, 'Mario!');
      assert.strictEqual(JSON.stringify(action), before);
    });
  });

  describe('invalidReason', function () {
    it('explains why a row cannot run, null when it can', function () {
      assert.strictEqual(DirSetAttributeMulti.invalidReason(row('a', [val('1')])), null);
      assert.strictEqual(DirSetAttributeMulti.invalidReason(null), 'not an object');
      assert.strictEqual(DirSetAttributeMulti.invalidReason(row('', [val('1')])), 'no attribute to assign');
      assert.strictEqual(DirSetAttributeMulti.invalidReason({ destination: 'a' }), 'no value to assign');
    });
  });
});
