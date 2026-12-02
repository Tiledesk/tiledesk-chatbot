const assert = require('assert');
const express = require('express');
const bodyParser = require('body-parser');
const { DirWhatsappByAttribute } = require('../tiledeskChatbotPlugs/directives/DirWhatsappByAttribute');

describe('DirWhatsappByAttribute', function () {
  let server, received, status;
  const originalEndpoint = process.env.WHATSAPP_ENDPOINT;

  before(function (done) {
    delete process.env.WHATSAPP_ENDPOINT;
    const app = express();
    app.use(bodyParser.json());
    app.post('/modules/whatsapp/api/tiledesk/broadcast', (req, res) => {
      received = { authorization: req.headers.authorization, body: req.body };
      res.status(status).send({ success: status === 200 });
    });
    server = app.listen(0, '127.0.0.1', done);
  });

  after(function (done) {
    if (originalEndpoint !== undefined) {
      process.env.WHATSAPP_ENDPOINT = originalEndpoint;
    }
    server.close(done);
  });

  function directive(attributeValue) {
    const tdcache = { hget: async () => JSON.stringify(attributeValue) };
    return new DirWhatsappByAttribute({
      requestId: 'support-group-test',
      API_ENDPOINT: 'http://127.0.0.1:' + server.address().port,
      token: 'BOT-TOKEN',
      tdcache: tdcache
    });
  }

  it('sends the bot token to the WhatsApp connector', function (done) {
    status = 200;
    received = null;
    directive({ id_project: 'p1', template: { name: 't' } }).execute({ action: { attributeName: 'wa' } }, () => {
      assert.strictEqual(received.authorization, 'JWT BOT-TOKEN');
      assert.strictEqual(received.body.id_project, 'p1');
      done();
    });
  });

  it('does not leave an unhandled rejection when the connector refuses the call', function (done) {
    status = 403;
    const rejections = [];
    const onRejection = (err) => rejections.push(err);
    process.on('unhandledRejection', onRejection);
    directive({ id_project: 'p1' }).execute({ action: { attributeName: 'wa' } }, () => {
      setTimeout(() => {
        process.removeListener('unhandledRejection', onRejection);
        assert.strictEqual(rejections.length, 0);
        done();
      }, 50);
    });
  });
});
