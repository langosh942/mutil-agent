const { z } = require('zod');

const createTaskSchema = z.object({
  workflow: z.string().min(1, '`workflow` is required'),
  inputs: z.record(z.any()).default({}),
});

const taskIdSchema = z.object({
  taskId: z.string().min(1, '`taskId` is required'),
});

const taskEventSchema = z.object({
  type: z.string(),
  data: z.any(),
  timestamp: z.string(),
});

const taskSummarySchema = z.object({
  id: z.string(),
  workflow: z.string(),
  status: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
  links: z.object({
    status: z.string(),
    stream: z.string(),
  }),
});

const taskSchema = z.object({
  id: z.string(),
  workflow: z.string(),
  status: z.string(),
  inputs: z.record(z.any()),
  result: z.any().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  history: z.array(taskEventSchema),
});

module.exports = {
  createTaskSchema,
  taskIdSchema,
  taskSummarySchema,
  taskSchema,
  taskEventSchema,
};
