require('dotenv').config();
var appRoot = require('app-root-path');
var winston = require('winston');
var { redactFormat } = require('./logRedaction');
var level = process.env.LOG_LEVEL || "info";

// Applied per transport so redaction only runs for messages that pass the level filter.
var logFormat = winston.format.combine(redactFormat(), winston.format.simple());

var options = {
  file: {
    level:level ,
    filename: `${appRoot}/logs/app.log`,
    handleExceptions: true,
    json: false,
    maxsize: 5242880, // 5MB
    maxFiles: 5,
    colorize: false,
    format: logFormat
  },
  console: {
    level: level,
    handleExceptions: true,
    json: true,
    colorize: true,
    // timestamp: true,
    format: logFormat
  },
};

let logger = winston.createLogger({    
  transports: [
   new (winston.transports.Console)(options.console),
   new (winston.transports.File)(options.file),
  ],
  exitOnError: false, // do not exit on handled exceptions
});

logger.stream = {
  write: function(message, encoding) {
    logger.info(message);
  },
};


module.exports = logger;
