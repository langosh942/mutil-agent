const fs = require('fs');
const path = require('path');
const yaml = require('yaml');

function resolveConfigPath(preferredPath) {
  const searchPaths = [];
  if (preferredPath) {
    searchPaths.push(path.resolve(process.cwd(), preferredPath));
  }
  searchPaths.push(path.resolve(process.cwd(), 'config/agents.yaml'));
  searchPaths.push(path.resolve(process.cwd(), 'config/agents.example.yaml'));

  const foundPath = searchPaths.find((candidate) => fs.existsSync(candidate));
  if (!foundPath) {
    throw new Error(
      'Unable to locate an agent configuration file. Expected one of: ' + searchPaths.join(', ')
    );
  }
  return foundPath;
}

function loadConfiguration(customPath) {
  const resolvedPath = resolveConfigPath(customPath);
  const fileContents = fs.readFileSync(resolvedPath, 'utf-8');
  const parsed = yaml.parse(fileContents);

  if (!parsed || typeof parsed !== 'object') {
    throw new Error(`Configuration at ${resolvedPath} is empty or invalid.`);
  }

  return { config: parsed, path: resolvedPath };
}

module.exports = {
  loadConfiguration,
  resolveConfigPath,
};
