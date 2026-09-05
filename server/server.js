/**
 * Legacy server.js entry point delegating to server/app.js
 */
module.exports = require('./app');

if (require.main === module) {
  require('./app').startServer();
}
