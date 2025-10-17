const { Router } = require('express');
const { validateRequest } = require('../middleware/validation');
const {
  createTaskSchema,
  taskIdSchema,
  taskSummarySchema,
  taskSchema,
  taskEventSchema,
} = require('../schemas/taskSchemas');

const tasksRouter = (engine) => {
  const router = Router();

  router.post(
    '/',
    validateRequest({ body: createTaskSchema }),
    (req, res, next) => {
      try {
        const task = taskSummarySchema.parse(engine.submitTask(req.body));
        res.status(202).json(task);
      } catch (error) {
        next(error);
      }
    }
  );

  router.get(
    '/:taskId',
    validateRequest({ params: taskIdSchema }),
    (req, res) => {
      const task = engine.getTask(req.params.taskId);
      if (!task) {
        return res.status(404).json({ error: 'Not Found', message: 'Task not found' });
      }
      const parsed = taskSchema.parse(task);
      return res.json(parsed);
    }
  );

  router.get(
    '/:taskId/stream',
    validateRequest({ params: taskIdSchema }),
    (req, res) => {
      const task = engine.getTask(req.params.taskId);
      if (!task) {
        return res.status(404).json({ error: 'Not Found', message: 'Task not found' });
      }

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders();
      }

      const sendEvent = (event) => {
        const parsedEvent = taskEventSchema.parse(event);
        res.write(`event: ${parsedEvent.type}\n`);
        res.write(`data: ${JSON.stringify({ ...parsedEvent.data, timestamp: parsedEvent.timestamp })}\n\n`);
      };

      task.history.forEach((event) => {
        sendEvent(event);
      });

      if (task.status === 'completed' || task.status === 'failed') {
        return res.end();
      }

      const unsubscribe = engine.subscribe(req.params.taskId, (event) => {
        sendEvent(event);
        if (event.type === 'task.completed' || event.type === 'task.failed') {
          unsubscribe();
          res.end();
        }
      });

      req.on('close', () => {
        unsubscribe();
      });

      return undefined;
    }
  );

  return router;
};

module.exports = {
  tasksRouter,
};
