const { Router } = require('express');

const agentsRouter = (engine) => {
  const router = Router();

  router.get('/', (req, res) => {
    const agents = engine.listAgents();
    res.json({ data: agents });
  });

  router.get('/workflows', (req, res) => {
    const workflows = engine.listWorkflows();
    res.json({ data: workflows });
  });

  return router;
};

module.exports = {
  agentsRouter,
};
