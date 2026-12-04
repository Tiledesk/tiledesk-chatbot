# Tiledesk native chatbot

# features-2612/set-rating-message-only 03/12/2026
- **fixed** (features-2612/set-rating-message-only): **Set rating** saves the **Rating message** also when the **Rating** is not an integer from 1 to 5 once filled: a variable undefined, null or empty, `0`, `6`, `3.5`, a text, written in the field or held by a variable. The rating is then not set (the one already given is kept) and only the comment is saved (`rating_message`, or `ai_sentiment` with `saveTo: "attributes"`), on the Success exit; Force update off keeps a comment already given. Without a message nothing is saved and the action takes the else exit, with `invalid rating '<value>'` (or `nothing to set` when the rating is empty) in **Assign error to**. Before, an invalid value or a variable that filled to empty took the else exit and saved nothing, not even the message

# features-2612/set-rating-message-only 02/12/2026
- **fixed** (features-2612/set-rating-message-only): **Set rating** can save only the comment: with the **Rating** field left empty and a **Rating message**, it sets `rating_message` (or `ai_sentiment` with `saveTo: "attributes"`) and leaves the rating as it is. Force update off keeps a comment already given. With neither rating nor message the action takes the else exit (`nothing to set`); a rating variable that fills to something outside 1-5 is still an error
# 3.2.7
- **fixed**: **Set rating** can save only the comment: with **Rating** empty and a **Rating message** it sets `rating_message` (or `ai_sentiment` with `saveTo: "attributes"`) and leaves the rating as it is; with neither, the else exit. Needs Design Studio 3.5.0-rc2 or later

# 3.2.6
- **fixed**: **Send WhatsApp** and **WhatsApp by attribute** send the bot token (`Authorization: JWT ...`) to the WhatsApp connector, which from 1.1.0 rejects calls without a token. Deploy this version before the new connector
- **fixed**: when the WhatsApp connector refuses a **WhatsApp by attribute** call (401, 403 or a network error), the error is reported to the flow and no longer crashes tybot with an unhandled rejection
- **fixed**: **Web Request** and **Web Request V2** no longer log the request headers and body, which can hold API keys of external services: debug logs show only method and URL, errors show a summary (message, status, URL without query, response body)
- **fixed**: **Send WhatsApp** logs only the connector URL and an error summary, not the whole request

# 3.2.5
- **added**: new action **Set attributes** (`setattribute-multi`): `assignments` rows shaped like Set attribute V2, run in order with its code; incomplete rows are skipped. `setattribute` and `setattribute-v2` unchanged. Shown in Design Studio from 3.3.8

# 3.2.4
- **added**: new attribute `lastUserAttachments`, the files of the last user message in the same shape on every channel (widget, WhatsApp, Telegram, email): `[{ name, url, type, size }]`, `size` null when unknown. Written only when a message brings files; `attachments`, `lastUserImage*` and `lastUserDocument*` are unchanged. Shown in Design Studio from 3.4.0

# 3.2.3
- **added**: **Web Response** also fills the result slot of the sync conversation webhook (`webhook:result:<request_id>`): the first one wins
- **added**: with executions on, a failed execution marks its result slot `failed`, **Start new** marks the old one `replaced`

# 3.2.2
- **added**: **Capture user reply** has **No input**: no reply within the wait, the flow goes to its node (V3 agents too). Needs Design Studio 3.3.2

# 3.2.1
- **fixed**: **exists** and **does not exist** work in Condition, Condition with multiple exits and reply filters (before, the condition always took the false exit). A variable set to null does not exist; conditions saved as `!isUndefined(x)` keep their meaning
- **fixed**: the **length** operators count the items of a list held as JSON text: `["a","b"]` is 2, no longer 9
- **added**: tests for reply filters, with every operator of the condition menu

# 3.2.0
- **added**: AI Prompt can call MCP servers connected with OAuth. The access is reused until it is about to expire

# 3.1.2
- **fixed**: a filter on a reply, such as "voice mode is on" or "voice mode is off", no longer stops the conversation

# 3.1.1
- **fixed**: voice mode is saved even when it is turned off

# 3.1.0
- **added**: agent execution traceability (off unless `EXECUTIONS_ENABLED=true`): every run of an agent is an execution with its steps, actions, outcomes, exits taken and attribute changes, sent to the executions service over AMQP; attribute values and the trigger input are sealed (encrypted) before they leave tybot
- **added**: pause (after the current action or now), resume from the checkpoint, start new and destroy of a running execution, driven by the executions service through Redis; a user who writes while the execution is paused gets the project's pause notice (configurable, on by default)
- **added**: unhandled errors are marked on the action (`unhandled`), menu clicks resolve the waiting action (`action.resolved`), named branches of AI and multi conditions are recorded by their label
- **fixed**: If open hours called its callback twice; Department hung when no department matched or no bot was set

# 3.0.9
- **updated** AskGPTV2 reranking with hybrid namespace in order to get model from `RERANKING_MODEL` env variable

# 3.0.8
- **fixed**: AskGPTV2 Pinecone reranking (standard namespaces, with `PINECONE_RERANKING` on) sends the reranker model as `name`. The payload used `model`, so the model (`PINECONE_RERANKING_MODEL`, otherwise `RERANKING_MODEL`, otherwise `bge-reranker-v2-m3`) was ignored. Hybrid reranking is unchanged

# 3.0.7
- **fixed**: in V3 agents **Set rating** takes its **Success** and **else** exits. `set_rating` was missing from the V3 connectors catalogue, so the exits drawn in the Design Studio were never read: the rating was saved but the flow stopped after the action. **Get rating** is unchanged

# 3.0.6
- **added**: customHeaders for vllm servers

# 3.0.5
- **added** possibility to block indexing functions

# 3.0.4
- **removed** verbose logs

# 3.0.3
- **fixed**: Docparse Extract derives the right file name when the action has no `filename` and the url carries the file path in the query string, as Tiledesk file urls do (`/api/files?path=uploads/.../4939_001.pdf` now gives `4939_001.pdf` instead of `files`):
  - the first query parameter whose last path segment has an extension (`.pdf`, `.docx`, ...) is used, whatever the parameter name (`path`, `name`, `file`, ...)
  - otherwise the last segment of the url path is used, as before

# 3.0.2
- **updated** node version to 24.x to improve vulnerability

# 3.0.1
- **fixed**: Docparse Extract works for V3 bots (Design Studio V3 3.0.20):
  - the file name is taken from the url after its variables are filled, so `{{variable}}` urls work
  - `confidence` (1-100) is sent as the OCR quality threshold
  - the vision model is sent as `vision_llm`
  - the true/false exits are routed from the bot `connectors` list (ConnectorsV3 `docparse_extract`)
  - after the Redis completion event the job result is re-read with `GET /v1/jobs/{id}`
- **added**: Docparse Extract falls back to the sync `POST /v1/extract` when docsparse has no async jobs (`/v1/jobs/extract` answers 404, as on docsparse 1.2.0): same request in mode `full` without `vision_llm`, 300 s timeout (`DOCPARSE_SYNC_TIMEOUT_MS`), the `text` field goes to the reply variable; success takes the true exit, any error or timeout the false exit with `flowError`. With async jobs available nothing changes
- **added**: human-in-the-loop directives `invite_human` and `remove_human`, with the start-point fallback (a `/start` naming a missing start box falls back to the default start block, and `start_type` is exposed as a flow variable) and the lock-ownership fixes
- **added**: ConnectorsV3 `invite_human` and `remove_human` exits (TRUE_FALSE), so V3 agents route the invited/removed branches from the connectors list
- **added**: a condition can hold several cases, evaluated in order. The first one that matches sends the conversation to its own block and the action stops there; when none matches, the flow leaves through a final *otherwise* exit. It replaces the chain of one-condition blocks, one per branch
- **added**: a case left without a condition is skipped instead of counting as true, and a case that cannot be evaluated does not shadow the sound ones below it — the flow carries on to the next case and the error is recorded
- **kept**: **ends with** stays case-insensitive, as before (production keeps the legacy behaviour); an undefined or null left operand never matches

# 3.0.0
- V3 agents (`ds_version`) are routed from the bot `connectors` list: before a block runs, every exit is resolved from the list, and reply buttons are filled (`#id` plus the record params) before the reply is sent. The list adds and replaces destinations and never removes them; an exit or a button with no record keeps what the block JSON carries. The engine loads `connectors` explicitly, because the server does not return it by default. Agents without the V3 label are unchanged
- V3 agents: Iteration runs the "when the list is done" block after the last item or when the list is empty
- Iteration continues from the block exit when the list is empty, missing or unreadable, when "Go to block" is missing, or when an element errors, instead of stopping the conversation. An unfinished loop is not resumed by a later run on a different list
- Fixed block jumps to use the endpoint given at start-up, with the environment as fallback
- Fixed AI Condition vLLM error paths (missing integration, server or key) so they go to the error block instead of crashing

# 2.6.0
- Added voice_mode system-defined flow variable

# 2.4.0
- Updated ReplaceBot to manage return

# 2.3.0
- Added support for Subagent with CallSubagent and ReturnStack actions

# 2.2.0
- Normalized custom headers in AiPrompt action 

# 2.1.15
- Added support for OpenRouter provider
- Added support for Gemini Agent Platform

# 2.1.13
- Added mcp lock and mcp server

# 2.1.12
- Improved api key management from integration

# 2.1.10
- Cleaned up codebase by removing references to deprecated API endpoints for improved maintainability and clarity.

# 2.1.9 
- Enhanced flow attribute retention by implementing cache with time-to-live (TTL) support, ensuring more reliable state persistence.

# 2.1.6
- Improved DirAiPrompt: better vLLM integration handling, flow-variable server URL resolution, and reasoning support
- Improved DirAiCondition: added vLLM integration support, Filler for model processing with request variables, and clearer error handling/logging

# 2.1.5
- Added action DirDataTables

# 2.1.4
- added: JSON Condition V2 runtime — new `jsoncondition2` type routed to `DirJSONConditionV2` (evaluates the `when` expression via `TiledeskWhenExpression`, no eval/vm2); V1 `jsoncondition` dispatch left unchanged (`DirJSONCondition`) for full backward-compatibility

# 2.1.3
- Fixed bug on analytics integration

# 2.1.2
- Fixed bug on AiPrompt action with vllm models

# 2.1.1
- Improved support for multiple vLLM servers

# 2.1.0
- Added support to analytics

# 2.0.47
- Updated addUnansweredQuestion method in KbService to accept a data object instead of separate parameters.
- Introduced addAnsweredQuestion method in KbService for handling answered questions.
- Modified DirAskGPTV2 to construct data objects for both unanswered and answered questions, improving clarity and consistency.
- Updated tests in conversation-askgptv2_test.js to assert additional properties in the request body.

# 2.0.46
- Added support for reranking using Pinecone with standard namespaces.
- Improved management of system contexts for LLM models.

# 2.0.45
- Added supporto to tags on DirAskGPTV2 and DirAddKbContent

# 2.0.44
- Added support for mcp tools list in DirAiPrompt

# 2.0.43
- Added Iteration action

# 2.0.42
- Updated AskGPTV2 with embeddings support

# 2.0.41
- Updated DirReply in order to fill actions metadata

# 2.0.38
- Improved AskGPTV2 action to support skip_unanswered option and use reranking only with hybrid namespaces

# 2.0.34
- Improved AskGPTV2 action with support for multi LLMs

# 2.0.33
- Added default context for general LLMs in AskKBV2

# 2.0.32
- Improved AiPrompt to support MCP Servers

# 2.0.31
- Added AiCondition action
- Improved AiPrompt action to support openai models
- Added contexts for gpt-5 in AskKB action
- Added new attributes parameter for email
- Fixed bug: action-model not filled in dirAiPrompt

# 2.0.27
- bug-fixed: not all chatbot variable are updated with leadUpdate action

# 2.0.26
- added: check and skip private message from internal-notes

# 2.0.25
- updated: AskGPTV2 action to add unanswered questions

# 2.0.23
- update: setDefaultEngine method on DirAskGPTV2
- added: json gallery

# 2.0.22
- hotfix: wrong pinecone index name

# 2.0.21
- added: support for standard/hybrid search and indexing

# 2.0.20
- minor fixes to webhook endpoint

# 2.0.19
- updated: multi-worker to 0.3.2
- updated: DirIntent to propagate draft field

# 2.0.18
- added: hybrid search support in AskGPTV2
- added: chunks_only option in AskGPTV2
- removed: hard-coded chat_url

# 2.0.16
- added: BASE_URL env var

# 2.0.15
- added kb_chunks attribute in AskGptV2 action

# 2.0.12
- added flow logs
- added log action
- added dev webhook management

# 2.0.11
(missing)

# 2.0.10
- added: missing default contexts for gpt-4.1 models causing error with an user defined context

# 2.0.9-rc1
- removed: speech-to-text management

# 2.0.8

# 2.0.8-rc2
- added: check on preloaded_request_id in /block

# 2.0.8-rc1
- removed: TILEBOT_LOG var 

# 1.3.0
- added: AI_ENDPOINT env var
- added: ability to get 'none' as bodytype in webresponse

# 1.2.2
- bug-fixed: minor log fix

# 1.2.1
- bug-fixed: wrong key for web_response

# 1.2.0
- added: DirWebResposne
- added: management of webhook
- changed: refactoring of DIrWebRequestv2
- bug-fixed: erro while parsing webrequestv2 body

# 1.1.4
- bug-fixed: slit is undefined in TiledeskChatbotUtils

# 1.1.3
- bug-fixed: text is undefined in responseText while transcript message

# 1.1.2
- bug-fixed: minor improvement

# 1.0.27-rc1
- changed: context for gpt-40 and gpt-40-mini

# 1.0.26
- Restored old default context for AskKB Action
- Deleted message "Intent not found".

# 1.0.25
- bug-fixed: context for gpt-40 and gpt-40-mini

# 1.0.24
- changed: AiPrompt action to improves errors management

# 1.0.23

# 1.0.23-rc3
- changed: context for gpt-40 and gpt-40-mini

# 1.0.23-rc2
- bug-fixed: botid null or undefined while calling /ext/:boid

# 1.0.22
- bug-fixed: namespace is undefined and "engine" property if noIntent is not specified

# 1.0.21
- bug-fixed: namespace is undefined and "engine" property cannot be evaluated in DirAskGPTV2

# 1.0.20
- bug-fixed: message.attributes["flowAttributes"]

# 1.0.20-rc1
bug-fixed: message.attributes["flowAttributes"] added only if value size is <= 1kb

# 1.0.19
- bug-fixed: minor bug fixed

# 1.0.18
- added: TILEBOT_ENDPOINT env variable to startApp method

# 1.0.17
- removed userFlowAttributes from message.attributes (fix message too long issue)

# 1.0.16
 - removed: message.attributes["flowAttributes"] from reply

# 1.0.15
- changed: env var TILEBOT_ENDPOINT replaced with TILEBOT_ENDPOINT

# 1.0.14
- bug-fixed: action.isInfo added in DirMessage to fix test

# 1.0.13
 - bug-fixed: message.attributes.payload is not populated on first message
 - bug-fixed: message.attributes.payload was overwritten by message.request.attributes.payload
 
# 1.0.12
- changed: repo links

# 1.0.11
- bug-fixed: block hidden message for non-dev conversation

# 1.0.10
- added: replace-bot-v3 action

# 1.0.2
- bug-fixed: default engine for DirAskGPTV2
- bug-fixed: block only hidden message

# 1.0.1
- first deploy of Chatbot Plugs

### 0.1.1 updated MarckbotPlugs.js & DirectivesPlug.js
