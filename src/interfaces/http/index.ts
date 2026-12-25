import path from 'node:path';
import { loadConfig } from '../../infrastructure/config.js';
import { ErrorLogger } from '../../infrastructure/logger.js';
import { createHttpServer } from './server.js';

const config = loadConfig();
const logger = new ErrorLogger(config.logDir, config.sentryDsn);

process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', err);
  console.error('[uncaughtException]', err);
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

server.on('error', (err: NodeJS.ErrnoException) => {
  logger.error('server_listen_error', err);
  if (err.code === 'EADDRINUSE') {
    console.error(
      `[Radar Salut CAT] Port ${config.port} is already in use at http://${config.host}:${config.port}. ` +
        `Check the active process with: lsof -nP -iTCP:${config.port} -sTCP:LISTEN`
    );
  } else {
    console.error('[Radar Salut CAT] Failed to start server:', err.message);
  }
  process.exit(1);
});

server.listen(config.port, config.host, () => {
  const url = `http://${config.host}:${config.port}`;
  logger.info('server_started', { url, mode: config.offlineFixtures ? 'fixtures' : 'live' });
  console.log(`Radar Salut CAT listening at ${url}`);
});
