const { TiledeskClient } = require("@tiledesk/tiledesk-client");
const { TiledeskChatbot } = require("../../engine/TiledeskChatbot");
const { Filler } = require("../Filler");
const { DirIntent } = require("./DirIntent");
const { Logger } = require("../../Logger");
const winston = require('../../utils/winston');
const WriteTap = require('../../executions/WriteTap');

/**
 * Sets the rating (1-5) of the conversation.
 * action.rating: the value, a template that may hold {{variables}}. When it is not an integer from 1 to 5 once filled
 * (left empty, a variable undefined, null or "", 0, a text...) the rating is not set and only the comment is saved
 * (comment-only), on the Success exit
 * action.ratingMessage: optional comment of the rating, a template that may hold {{variables}}; empty is not sent.
 * Required when there is no valid rating: with neither, nothing is saved and the else exit is taken (the reason is
 * the invalid value, or "nothing to set" when the rating is empty)
 * action.forceUpdate: true overwrites a rating already given; otherwise the rating is set only if the conversation has none
 * (comment-only: the comment is set only if the conversation has no comment)
 * action.assignErrorTo: optional variable for the reason of a failure; removed on success
 * action.trueIntent / action.falseIntent: the Success exit (rating saved, or kept because already given)
 * and the else exit (invalid value or request failed), with their optional *IntentAttributes
 * action.requestId: optional id of the conversation to rate, a template that may hold {{variables}};
 * empty means the current conversation. A webhook run (`automation-request-...`) has no conversation,
 * so there it must be given (e.g. {{payload.payload.request_id}} from a request.close subscription).
 * action.saveTo: 'rating' (default, also when missing) sets rating / rating_message of the conversation;
 * 'attributes' saves the value as an AI evaluation in the conversation attributes ai_rating / ai_sentiment.
 */
class DirSetRating {

  static SAVE_TO_RATING = 'rating';
  static SAVE_TO_ATTRIBUTES = 'attributes';
  static AI_RATING_KEY = 'ai_rating';
  static AI_SENTIMENT_KEY = 'ai_sentiment';
  static AUTOMATION_PREFIX = 'automation-request-';
  static NO_CONVERSATION_ERROR = "no conversation: in a webhook set the Request ID of the action";
  static NOTHING_TO_SET_ERROR = "nothing to set: give a rating (1-5) or a rating message";

  constructor(context) {
    if (!context) {
      throw new Error('context object is mandatory');
    }
    this.context = context;
    this.tdcache = this.context.tdcache;
    this.requestId = this.context.requestId;
    this.API_ENDPOINT = this.context.API_ENDPOINT;

    this.intentDir = new DirIntent(context);
    this.logger = new Logger({ request_id: this.requestId, dev: this.context.supportRequest?.draft, intent_id: this.context.reply?.intent_id || this.context.reply?.attributes?.intent_info?.intent_id });
    this.tdClient = new TiledeskClient({ projectId: this.context.projectId, token: this.context.token, APIURL: this.API_ENDPOINT, APIKEY: "___" });
  }

  execute(directive, callback) {
    winston.verbose("Execute SetRating action");
    let action;
    if (directive.action) {
      action = directive.action;
    }
    else {
      this.logger.error("Incorrect action for ", directive.name, directive)
      winston.debug("Incorrect directive: ", directive);
      callback();
      return;
    }
    this.go(action, (stop) => {
      this.logger.native("[Set Rating] Executed");
      callback(stop);
    })
  }

  async go(action, callback) {
    winston.debug("(DirSetRating) Action: ", action);
    if (!this.tdcache) {
      winston.error("(DirSetRating) Error: tdcache is mandatory");
      callback();
      return;
    }

    const requestVariables = await TiledeskChatbot.allParametersStatic(this.tdcache, this.requestId);
    const filler = new Filler();
    const targetRequestId = DirSetRating.targetRequestId(this.requestId, action, filler, requestVariables);
    if (!targetRequestId) {
      this.logger.error("[Set Rating] No conversation to rate: in a webhook set the Request ID of the action");
      await this.fail(action, DirSetRating.NO_CONVERSATION_ERROR, callback);
      return;
    }

    const ratingMessage = DirSetRating.fillMessage(action.ratingMessage, filler, requestVariables);
    // filled first, then checked: a value that is not an integer from 1 to 5 (empty field, a variable undefined,
    // null or "", 0, a text...) counts as an empty rating, so the message alone is saved when there is one
    const filled = DirSetRating.isBlank(action.rating) ? '' : filler.fill(String(action.rating), requestVariables);
    const rating = DirSetRating.isBlank(filled) ? null : DirSetRating.parseRating(filled);
    if (rating === null) {
      const invalid = !DirSetRating.isBlank(filled);
      if (!ratingMessage) {
        const reason = invalid ? "invalid rating '" + filled + "', it must be an integer from 1 to 5" : DirSetRating.NOTHING_TO_SET_ERROR;
        this.logger.error("[Set Rating] Nothing saved: " + reason);
        winston.debug("(DirSetRating) nothing saved: " + reason);
        await this.fail(action, reason, callback);
        return;
      }
      if (invalid) {
        this.logger.native("[Set Rating] Rating '" + filled + "' is not an integer from 1 to 5: only the rating message is saved");
      }
      await this.saveMessageOnly(action, targetRequestId, ratingMessage, callback);
      return;
    }

    if (action.saveTo === DirSetRating.SAVE_TO_ATTRIBUTES) {
      await this.saveToAttributes(action, targetRequestId, rating, ratingMessage, callback);
      return;
    }

    const properties = { rating: rating };
    if (ratingMessage) {
      properties.rating_message = ratingMessage;
    }

    try {
      if (action.forceUpdate !== true) {
        const request = await this.tdClient.getRequestById(targetRequestId);
        if (request && request.rating !== undefined && request.rating !== null) {
          this.logger.native("[Set Rating] The conversation already has a rating, not updated:", request.rating);
          await this.succeed(action, callback);
          return;
        }
      }
      await this.tdClient.updateRequestProperties(targetRequestId, properties);
      this.logger.native("[Set Rating] Rating set to", rating, "on", targetRequestId);
    }
    catch (err) {
      this.logger.error("[Set Rating] Error setting the rating:", err?.message);
      winston.error("(DirSetRating) Error setting the rating: " + err?.message);
      await this.fail(action, err?.message || String(err), callback);
      return;
    }
    await this.succeed(action, callback);
  }

  /**
   * saveTo 'attributes': the evaluation goes to the conversation attributes ai_rating / ai_sentiment
   * (PATCH /requests/:id/attributes, which merges the keys), so the rating the user gives in the widget
   * and the AI evaluation never overwrite each other, and no satisfaction analytics event is emitted.
   * Force update off keeps an ai_rating already saved.
   */
  async saveToAttributes(action, targetRequestId, rating, ratingMessage, callback) {
    const attributes = { [DirSetRating.AI_RATING_KEY]: rating };
    if (ratingMessage) {
      attributes[DirSetRating.AI_SENTIMENT_KEY] = ratingMessage;
    }
    try {
      if (action.forceUpdate !== true) {
        const request = await this.tdClient.getRequestById(targetRequestId);
        const current = request?.attributes?.[DirSetRating.AI_RATING_KEY];
        if (current !== undefined && current !== null) {
          this.logger.native("[Set Rating] The conversation already has an AI rating, not updated:", current);
          await this.succeed(action, callback);
          return;
        }
      }
      await this.updateRequestAttributes(targetRequestId, attributes);
      this.logger.native("[Set Rating] AI rating set to", rating, "on", targetRequestId);
    }
    catch (err) {
      this.logger.error("[Set Rating] Error setting the AI rating:", err?.message);
      winston.error("(DirSetRating) Error setting the AI rating: " + err?.message);
      await this.fail(action, err?.message || String(err), callback);
      return;
    }
    await this.succeed(action, callback);
  }

  /**
   * Comment-only (the action has no rating): the comment goes to rating_message, or with saveTo
   * 'attributes' to ai_sentiment, and the rating already there is never touched. Force update off
   * keeps a comment already saved, so the user's own comment is not overwritten.
   */
  async saveMessageOnly(action, targetRequestId, ratingMessage, callback) {
    const toAttributes = action.saveTo === DirSetRating.SAVE_TO_ATTRIBUTES;
    try {
      if (action.forceUpdate !== true) {
        const request = await this.tdClient.getRequestById(targetRequestId);
        const current = toAttributes ? request?.attributes?.[DirSetRating.AI_SENTIMENT_KEY] : request?.rating_message;
        if (current !== undefined && current !== null && current !== '') {
          this.logger.native("[Set Rating] The conversation already has a rating message, not updated");
          await this.succeed(action, callback);
          return;
        }
      }
      if (toAttributes) {
        await this.updateRequestAttributes(targetRequestId, { [DirSetRating.AI_SENTIMENT_KEY]: ratingMessage });
      }
      else {
        await this.tdClient.updateRequestProperties(targetRequestId, { rating_message: ratingMessage });
      }
      this.logger.native("[Set Rating] Rating message set on", targetRequestId);
    }
    catch (err) {
      this.logger.error("[Set Rating] Error setting the rating message:", err?.message);
      winston.error("(DirSetRating) Error setting the rating message: " + err?.message);
      await this.fail(action, err?.message || String(err), callback);
      return;
    }
    await this.succeed(action, callback);
  }

  /** The client method works with a callback only */
  updateRequestAttributes(requestId, attributes) {
    return new Promise((resolve, reject) => {
      this.tdClient.updateRequestAttributes(requestId, attributes, (err, result) => {
        if (err) {
          reject(err);
        }
        else {
          resolve(result);
        }
      });
    });
  }

  /**
   * The conversation the action works on: the filled action.requestId when given, otherwise the current one.
   * Null when there is none: a webhook run without a Request ID, a Request ID that fills to
   * empty (no fallback to the current conversation, it would rate the wrong one), or a webhook run id.
   */
  static targetRequestId(requestId, action, filler, requestVariables) {
    const template = action?.requestId;
    const hasTemplate = typeof template === 'string' ? template.trim() !== '' : (template !== undefined && template !== null);
    const id = hasTemplate ? DirSetRating.fillMessage(template, filler, requestVariables) : requestId;
    if (!id || id.startsWith(DirSetRating.AUTOMATION_PREFIX)) {
      return null;
    }
    return id;
  }

  /** True when the action field is missing or holds only spaces (not filled: a {{variable}} is not blank) */
  static isBlank(value) {
    return value === undefined || value === null || String(value).trim() === '';
  }

  /** The rating as an integer from 1 to 5, or null */
  static parseRating(value) {
    if (value === undefined || value === null) {
      return null;
    }
    const s = String(value).trim();
    if (!/^[1-5]$/.test(s)) {
      return null;
    }
    return Number(s);
  }

  /** The filled comment, trimmed, or null when there is nothing to send */
  static fillMessage(template, filler, requestVariables) {
    if (template === undefined || template === null) {
      return null;
    }
    const filled = filler.fill(String(template), requestVariables);
    if (filled === undefined || filled === null) {
      return null;
    }
    const s = String(filled).trim();
    return s === '' ? null : s;
  }

  /** Success exit: an older error left in assignErrorTo is removed */
  async succeed(action, callback) {
    if (action.assignErrorTo) {
      await TiledeskChatbot.deleteParameterStatic(this.tdcache, this.requestId, action.assignErrorTo);
    }
    this.goToExit(action.trueIntent, action.trueIntentAttributes, "true", callback);
  }

  /** else exit: the reason goes to flowError and to assignErrorTo */
  async fail(action, reason, callback) {
    await TiledeskChatbot.addParameterStatic(this.tdcache, this.requestId, "flowError", "Set rating Error: " + reason);
    if (action.assignErrorTo) {
      await TiledeskChatbot.addParameterStatic(this.tdcache, this.requestId, action.assignErrorTo, reason);
    }
    this.goToExit(action.falseIntent, action.falseIntentAttributes, "false", callback);
  }

  /** Moves to the exit's block and stops the current one; without a connected exit the flow goes on */
  goToExit(intent, intentAttributes, label, callback) {
    // execution tracing: the exit taken, so two exits on the same block are told apart (no-op when off)
    WriteTap.noteExit(label === "true" ? 'trueIntent' : 'falseIntent');
    if (!intent) {
      winston.debug("(DirSetRating) No " + label + " intent specified");
      callback();
      return;
    }
    this.logger.native("[Set Rating] executing " + label + " condition");
    const intentDirective = DirIntent.intentDirectiveFor(intent, intentAttributes);
    // as Web Request V2 and Data Tables: the move is not awaited, the current block stops at once
    this.intentDir.execute(intentDirective, () => {});
    callback(true);
  }
}

module.exports = { DirSetRating };
