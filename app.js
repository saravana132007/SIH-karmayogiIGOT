/**
 * Root Entry Point Wrapper
 * Delegates directly to server/app.js per project specifications.
 */
const { startServer } = require('./server/app');

if (require.main === module) {
  startServer();
}

module.exports = require('./server/app');
