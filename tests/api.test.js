const request = require('supertest');
const { createApp } = require('../src/app');
const { loadConfiguration } = require('../src/config/loadConfig');
const { TaskEngine } = require('../src/engine/taskEngine');

const TEST_TOKEN = 'test-token';

describe('Multi-agent platform API', () => {
  let app;

  beforeAll(() => {
    process.env.API_TOKEN = TEST_TOKEN;
    const { config } = loadConfiguration();
    const engine = new TaskEngine(config);
    app = createApp(engine);
  });

  test('rejects requests without authorization when token configured', async () => {
    const response = await request(app).get('/v1/agents');
    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ error: 'Unauthorized' });
  });

  test('lists configured agents', async () => {
    const response = await request(app)
      .get('/v1/agents')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .expect(200);

    expect(response.body).toHaveProperty('data');
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.data[0]).toHaveProperty('id');
    expect(response.body.data[0]).toHaveProperty('role');
  });

  test('creates a task and retrieves its status', async () => {
    const submission = await request(app)
      .post('/v1/tasks')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({
        workflow: 'research_write',
        inputs: { topic: 'Electric vehicles', audience: 'Executives' },
      })
      .expect(202);

    expect(submission.body).toHaveProperty('id');
    expect(submission.body.status).toBe('queued');

    const taskId = submission.body.id;

    const statusResponse = await request(app)
      .get(`/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .expect(200);

    expect(statusResponse.body).toHaveProperty('status');
    expect(['queued', 'running', 'completed']).toContain(statusResponse.body.status);

    // Allow the task processor to run before checking final status.
    await new Promise((resolve) => setTimeout(resolve, 20));

    const finalStatusResponse = await request(app)
      .get(`/v1/tasks/${taskId}`)
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .expect(200);

    expect(finalStatusResponse.body.status).toBe('completed');
    expect(finalStatusResponse.body).toHaveProperty('result');
    expect(finalStatusResponse.body.result).toHaveProperty('outputs');
  });

  test('streams task events using server-sent events', async () => {
    const submission = await request(app)
      .post('/v1/tasks')
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .send({
        workflow: 'research_write',
        inputs: { topic: 'SSE Streaming' },
      })
      .expect(202);

    const taskId = submission.body.id;

    const streamResponse = await request(app)
      .get(`/v1/tasks/${taskId}/stream`)
      .set('Authorization', `Bearer ${TEST_TOKEN}`)
      .buffer(true)
      .parse((res, callback) => {
        res.setEncoding('utf8');
        let data = '';
        res.on('data', (chunk) => {
          data += chunk;
        });
        res.on('end', () => {
          callback(null, data);
        });
      })
      .expect(200);

    const body = streamResponse.body;
    expect(typeof body).toBe('string');
    expect(body).toContain('event: task.queued');
    expect(body).toContain('event: task.started');
    expect(body).toContain('event: task.completed');
  });
});
