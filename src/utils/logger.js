function formatTime() {
  return new Date().toISOString();
}

function log(level, scope, message, meta) {
  const prefix = `[${formatTime()}] [${level}] [${scope}] ${message}`;
  if (meta !== undefined) {
    const fn = level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.log;
    fn(prefix, meta);
  } else {
    const fn = level === 'ERROR' ? console.error : level === 'WARN' ? console.warn : console.log;
    fn(prefix);
  }
}

export const logger = {
  info: (scope, message, meta) => log('INFO', scope, message, meta),
  warn: (scope, message, meta) => log('WARN', scope, message, meta),
  error: (scope, message, meta) => log('ERROR', scope, message, meta),
  debug: (scope, message, meta) => log('DEBUG', scope, message, meta),
};
