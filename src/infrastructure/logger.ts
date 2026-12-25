import { appendFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

export interface LogEntry {
  ts: string;
  level: 'info' | 'warn' | 'error';
  event: string;
  message?: string;
  meta?: Record<string, unknown>;
}

/** Fail-safe structured JSONL logger that never crashes the HTTP server on I/O issues. */
export class ErrorLogger {
  private readonly logFile: string;

  constructor(
    private readonly logDir: string,
    private readonly sentryDsn: string | null = null
  ) {
    this.logFile = path.join(logDir, 'app.jsonl');
  }

  hasRemoteSink(): boolean {
    return this.sentryDsn !== null;
  }

  info(event: string, meta?: Record<string, unknown>): void {
    void this.write({ ts: new Date().toISOString(), level: 'info', event, ...(meta ? { meta } : {}) });
  }

  warn(event: string, meta?: Record<string, unknown>): void {
    void this.write({ ts: new Date().toISOString(), level: 'warn', event, ...(meta ? { meta } : {}) });
  }

  error(event: string, err: unknown, meta?: Record<string, unknown>): void {
    const message = err instanceof Error ? err.message : String(err);
    void this.write({
      ts: new Date().toISOString(),
      level: 'error',
      event,
      message,
      ...(meta ? { meta } : {})
    });
  }

  private async write(entry: LogEntry): Promise<void> {
    try {
      await mkdir(this.logDir, { recursive: true });
      await appendFile(this.logFile, `${JSON.stringify(entry)}\n`, 'utf8');
    } catch {
      // Never crash the server if log storage is temporarily unavailable.
    }
  }
}
