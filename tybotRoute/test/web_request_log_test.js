const assert = require('assert');
const util = require('util');
const express = require('express');
const winston = require('../utils/winston');
const { DirWebRequest } = require('../tiledeskChatbotPlugs/directives/DirWebRequest');

describe('DirWebRequest logs', function () {
  let server, logged, originals;
  const SECRET_HEADER = 'custom-header-secret-value';
  const SECRET_BODY = 'body-secret-value';

  before(function (done) {
    const app = express();
    app.post('/fail', (req, res) => res.status(500).send({ error: 'failed' }));
    server = app.listen(0, '127.0.0.1', done);
  });

  after(function (done) {
    server.close(done);
  });

  beforeEach(function () {
    logged = [];
    originals = {};
    ['error', 'warn', 'debug', 'verbose'].forEach((level) => {
      originals[level] = winston[level];
      winston[level] = (...args) => logged.push(args.map((a) => typeof a === 'string' ? a : util.inspect(a, { depth: 8 })).join(' '));
    });
  });

  afterEach(function () {
    Object.keys(originals).forEach((level) => winston[level] = originals[level]);
  });

  it('does not log the request headers and body when the request fails', function (done) {
    const directive = new DirWebRequest({ requestId: 'support-group-test' });
    const action = {
      url: 'http://127.0.0.1:' + server.address().port + '/fail',
      method: 'POST',
      headersString: { 'X-Custom-Key': SECRET_HEADER },
      jsonBody: JSON.stringify({ secret_field: SECRET_BODY })
    };
    directive.go(action, () => {
      const text = logged.join('\n');
      assert.ok(text.includes('/fail'), text);
      assert.ok(!text.includes(SECRET_HEADER), 'header logged');
      assert.ok(!text.includes(SECRET_BODY), 'body logged');
      done();
    });
  });
});
