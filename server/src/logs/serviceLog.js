/**
 * Service log writer — Console-side unified log output.
 *
 * The Console captures each service's stdout/stderr via the process adapter
 * and appends it to the service's configured logFile. This replaces the
 * previous model where each service had to write its own log file (which
 * caused exclusive file locks on Windows via Start-Process -RedirectStandardError).
 *
 * Design:
 * - appendFileSync: open → write → close per call. No persistent handle → no lock.
 * - Multiple services can safely write to the same file (the Console is the
 *   single logical writer; appendFileSync serialises at the OS level).
 * - Parent directories are created on first write (mkdirSync recursive).
 * - All failures are swallowed (logged to console logger) — a log write
 *   failure must never crash the service lifecycle.
 */
import fs from 'node:fs';
import path from 'node:path';
import { resolveServicePaths } from '../services/paths.js';

const dirCreated = new Set();

function ensureDir(dirPath) {
  if (dirCreated.has(dirPath)) return;
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    dirCreated.add(dirPath);
  } catch {
    // race: another process created it first — harmless
  }
}

function formatTimestamp(now = new Date()) {
  const pad = (v) => String(v).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * Resolve the log file path for writing (sync, today's date only — no lookback).
 * @param {object} service
 * @returns {string}
 */
export function resolveLogPathForWrite(service) {
  return resolveServicePaths(service).logPath;
}

/**
 * Append raw text to a service's log file. Creates parent directories if needed.
 * Silently swallows errors (logs to consoleLogger if provided).
 * @param {string} logPath
 * @param {string|Buffer} data
 * @param {object} [options]
 * @param {object} [options.logger]
 */
export function appendToLogFile(logPath, data, { logger } = {}) {
  try {
    ensureDir(path.dirname(logPath));
    fs.appendFileSync(logPath, data);
  } catch (err) {
    logger?.warn?.(`Failed to append to service log ${logPath}: ${err.message}`);
  }
}

/**
 * Write a timestamped marker line (start/stop/exit) to the log file.
 * @param {object} service - service config (needs name + logFile + workDir)
 * @param {string} marker - e.g. "started (pid=123)", "stopped", "exited (code=0)"
 * @param {object} [options]
 * @param {object} [options.logger]
 * @param {Date} [options.now]
 */
export function writeServiceMarker(service, marker, { logger, now } = {}) {
  const logPath = resolveLogPathForWrite(service);
  const line = `[${formatTimestamp(now)}] === [${service.name}] ${marker} ===\n`;
  appendToLogFile(logPath, line, { logger });
}

/**
 * Create a chunk writer for a service. Returns { write(chunk), logPath }.
 * The write function converts Buffer to string and appends to the log file.
 * @param {object} service
 * @param {object} [options]
 * @param {object} [options.logger]
 * @returns {{ write: (chunk: Buffer|string) => void, logPath: string }}
 */
export function createServiceChunkWriter(service, { logger } = {}) {
  const logPath = resolveLogPathForWrite(service);
  return {
    logPath,
    write(chunk) {
      appendToLogFile(logPath, chunk, { logger });
    },
  };
}
