require('dotenv').config();

const { loadConfiguration } = require('./config/loadConfig');
const { TaskEngine } = require('./engine/taskEngine');
const { createApp } = require('./app');

function start() {
  const configPath = process.env.AGENT_CONFIG_PATH;
  const { config, path } = loadConfiguration(configPath);
  const engine = new TaskEngine(config);
  const app = createApp(engine);

  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    // eslint-disable-next-line no-console
    console.log(`Multi-agent API listening on port ${port} (config: ${path})`);
  });
}

if (require.main === module) {
  start();
}

module.exports = {
  start,
};
