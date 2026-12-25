import path from 'node:path';
import { loadConfig } from '../../infrastructure/config.js';
import { ErrorLogger } from '../../infrastructure/logger.js';
import { createHttpServer } from './server.js';

const config = loadConfig();
const logger = new ErrorLogger(config.logDir, config.sentryDsn);

process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', err);
  process.exit(1);
});

process.on('unhandledRejection', (reason) => {
  logger.error('unhandled_rejection', reason);
});

const server = createHttpServer({
  config,
  logger,
  publicDir: path.resolve(process.cwd(), 'public')
});

server.listen(config.port, config.host, () => {
  const url = `http://${config.host}:${config.port}`;
  logger.info('server_started', { url, mode: config.offlineFixtures ? 'fixtures' : 'live' });
  console.log(`Radar Salut CAT listening at ${url}`);
});
