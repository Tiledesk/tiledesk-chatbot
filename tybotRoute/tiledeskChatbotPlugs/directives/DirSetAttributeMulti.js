const { DirSetAttributeV2 } = require('./DirSetAttributeV2');
const winston = require('../../utils/winston');
const { Logger } = require('../../Logger');

/**
 * Set attributes (`setattribute-multi`): several attributes in one action.
 *
 * {
 *   "_tdActionType": "setattribute-multi",
 *   "assignments": [
 *     { "destination": "name",  "operation": { "operands": [...], "operators": [...] } },
 *     { "destination": "total", "operation": { "operands": [...], "operators": [...] } }
 *   ]
 * }
 *
 * Each row has exactly the shape of a Set attribute V2 action and is executed by DirSetAttributeV2,
 * so the two can never drift apart. Rows run IN ORDER and each one reads the attributes again,
 * so a row sees the values written by the rows above it. A row that is not valid is logged and
 * skipped: the other rows still run. Set attribute V1 and V2 are untouched.
 */

/** Safety net only: the Design Studio stops at 20 rows. */
const MAX_ASSIGNMENTS = 100;

class DirSetAttributeMulti {

    constructor(context) {
        if (!context) {
            throw new Error('context object is mandatory.');
        }
        this.context = context;
        this.requestId = context.requestId;
        this.logger = new Logger({ request_id: this.requestId, dev: this.context.supportRequest?.draft, intent_id: this.context.reply?.intent_id || this.context.reply?.attributes?.intent_info?.intent_id });
    }

    execute(directive, callback) {
        winston.verbose("Execute SetAttributeMulti directive");
        const action = directive?.action;
        if (!action) {
            this.logger.error("Incorrect action for ", directive?.name, directive);
            winston.warn("DirSetAttributeMulti Incorrect directive: ", directive);
            callback();
            return;
        }
        this.go(action)
            .catch((err) => winston.error("(DirSetAttributeMulti) error:", err))
            .finally(() => callback());
    }

    /** Runs the rows one after the other. Resolves with the number of rows executed. */
    async go(action) {
        const rows = Array.isArray(action?.assignments) ? action.assignments : [];
        if (rows.length === 0) {
            winston.debug("(DirSetAttributeMulti) no assignments, nothing to do");
            return 0;
        }
        if (rows.length > MAX_ASSIGNMENTS) {
            this.logger.warn(`[Set Attributes] only the first ${MAX_ASSIGNMENTS} of ${rows.length} attributes are set`);
        }
        let executed = 0;
        const v2 = new DirSetAttributeV2(this.context);
        for (const [index, row] of rows.slice(0, MAX_ASSIGNMENTS).entries()) {
            const reason = DirSetAttributeMulti.invalidReason(row);
            if (reason) {
                this.logger.warn(`[Set Attributes] row ${index + 1} skipped: ${reason}`);
                winston.warn(`(DirSetAttributeMulti) row ${index + 1} skipped: ${reason}`);
                continue;
            }
            // A copy: DirSetAttributeV2 fills the operand values in place, and the action
            // belongs to the flow, which may run again.
            const single = {
                _tdActionType: "setattribute-v2",
                destination: row.destination,
                operation: JSON.parse(JSON.stringify(row.operation)),
            };
            await new Promise((resolve) => v2.go(single, resolve));
            executed++;
        }
        this.logger.native(`[Set Attributes] Executed ${executed} of ${rows.length}`);
        return executed;
    }

    /** Why a row cannot run, or null when it can. */
    static invalidReason(row) {
        if (!row || typeof row !== 'object') {
            return "not an object";
        }
        if (typeof row.destination !== 'string' || row.destination.trim() === '') {
            return "no attribute to assign";
        }
        if (!row.operation || !Array.isArray(row.operation.operands) || row.operation.operands.length === 0) {
            return "no value to assign";
        }
        return null;
    }
}

module.exports = { DirSetAttributeMulti, MAX_ASSIGNMENTS };
