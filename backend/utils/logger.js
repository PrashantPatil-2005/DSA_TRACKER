const logger = {
  info: (message, data = null) => {
    const timestamp = new Date().toISOString();
    if (data !== null) {
      console.log(`[${timestamp}] INFO ${message}`, data);
      return;
    }
    console.log(`[${timestamp}] INFO ${message}`);
  },

  warn: (message, data = null) => {
    const timestamp = new Date().toISOString();
    if (data !== null) {
      console.warn(`[${timestamp}] WARN ${message}`, data);
      return;
    }
    console.warn(`[${timestamp}] WARN ${message}`);
  },

  error: (message, error = null) => {
    const timestamp = new Date().toISOString();
    if (error !== null) {
      console.error(`[${timestamp}] ERROR ${message}`, error);
      return;
    }
    console.error(`[${timestamp}] ERROR ${message}`);
  },

  success: (message) => {
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] SUCCESS ${message}`);
  },

  query: (sql, params = []) => {
    if (process.env.NODE_ENV === 'development') {
      const timestamp = new Date().toISOString();
      console.log(`[${timestamp}] QUERY ${sql}`);
      if (params.length > 0) {
        console.log(`PARAMS ${JSON.stringify(params)}`);
      }
    }
  },
};

module.exports = logger;