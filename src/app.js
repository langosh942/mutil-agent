const express = require('express');
const { authMiddleware } = require('./middleware/auth');
const { agentsRouter } = require('./routes/agents');
const { tasksRouter } = require('./routes/tasks');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp(engine) {
  if (!engine) {
    throw new Error('A task engine instance is required to create the application.');
  }

  const app = express();

  app.use(express.json({ limit: '1mb' }));
  app.use(authMiddleware);

  app.use('/v1/agents', agentsRouter(engine));
  app.use('/v1/tasks', tasksRouter(engine));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = {
  createApp,
};
