const formatEntry = (level, message, meta) => {
  const timestamp = new Date().toISOString();
  const base = `[${timestamp}] [${level.toUpperCase()}] ${message}`;

  if (meta !== undefined && meta !== null) {
    return `${base} ${JSON.stringify(meta)}`;
  }

  return base;
};

export const logger = {
  info(message, meta) {
    console.log(formatEntry('info', message, meta));
  },
  warn(message, meta) {
    console.warn(formatEntry('warn', message, meta));
  },
  error(message, meta) {
    console.error(formatEntry('error', message, meta));
  },
  debug(message, meta) {
    if (process.env.NODE_ENV === 'development') {
      console.debug(formatEntry('debug', message, meta));
    }
  },
};
