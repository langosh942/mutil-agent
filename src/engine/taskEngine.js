const { EventEmitter } = require('events');
const { customAlphabet } = require('nanoid');

class TaskEngine {
  constructor(config) {
    this.config = config || {};
    this.tasks = new Map();
    this.taskEmitters = new Map();
    this.idGenerator = customAlphabet('abcdefghijklmnopqrstuvwxyz0123456789', 12);
  }

  listAgents() {
    const agents = Array.isArray(this.config.agents) ? this.config.agents : [];
    return agents.map((agent) => ({
      id: agent.id,
      role: agent.role,
      instructions: agent.instructions,
      tools: agent.tools || [],
      handoff: agent.handoff || null,
    }));
  }

  listWorkflows() {
    const workflows = this.config.workflows || {};
    return Object.entries(workflows).map(([id, workflow]) => ({
      id,
      summary: workflow.summary || null,
      entrypoint: workflow.entrypoint || null,
      participants: workflow.participants || [],
    }));
  }

  submitTask(payload) {
    const { workflow, inputs = {} } = payload || {};
    if (!workflow || typeof workflow !== 'string') {
      const error = new Error('`workflow` is required to submit a task.');
      error.status = 400;
      throw error;
    }
    const workflowConfig = this._getWorkflow(workflow);
    if (!workflowConfig) {
      const error = new Error(`Workflow '${workflow}' is not defined in the configuration.`);
      error.status = 404;
      throw error;
    }

    const id = `task_${this.idGenerator()}`;
    const timestamp = new Date().toISOString();
    const task = {
      id,
      workflow,
      inputs,
      status: 'queued',
      result: null,
      createdAt: timestamp,
      updatedAt: timestamp,
      history: [],
    };

    this.tasks.set(id, task);

    const emitter = new EventEmitter();
    this.taskEmitters.set(id, emitter);
    this._recordEvent(task, emitter, 'task.queued', { status: 'queued' });

    setTimeout(() => this._processTask(id), 0);

    return this._serializeSummary(task);
  }

  _processTask(taskId) {
    const task = this.tasks.get(taskId);
    if (!task) {
      return;
    }
    const emitter = this.taskEmitters.get(taskId);
    if (!emitter) {
      return;
    }

    const workflowConfig = this._getWorkflow(task.workflow);
    const participants = Array.isArray(workflowConfig?.participants)
      ? workflowConfig.participants
      : [];

    this._recordEvent(task, emitter, 'task.started', { status: 'running' });

    const outputs = {};
    participants.forEach((agentId, index) => {
      const agentConfig = this._getAgent(agentId);
      this._recordEvent(task, emitter, 'agent.started', {
        agent_id: agentId,
        role: agentConfig?.role || null,
        index,
      });

      const outputText = this._generateAgentOutput(agentConfig, task);
      outputs[agentId] = {
        agent_id: agentId,
        role: agentConfig?.role || null,
        output: outputText,
      };

      this._recordEvent(task, emitter, 'agent.completed', {
        agent_id: agentId,
        role: agentConfig?.role || null,
        output: outputText,
      });
    });

    const result = {
      workflow: {
        id: task.workflow,
        summary: workflowConfig?.summary || null,
      },
      outputs,
    };

    task.result = result;
    this._recordEvent(task, emitter, 'task.completed', {
      status: 'completed',
      result,
    });

    emitter.emit('end');
    this.taskEmitters.delete(taskId);
  }

  _recordEvent(task, emitter, type, data) {
    const timestamp = new Date().toISOString();
    const event = { type, data, timestamp };
    task.history.push(event);
    task.updatedAt = timestamp;

    if (type === 'task.started') {
      task.status = 'running';
    } else if (type === 'task.completed') {
      task.status = 'completed';
    } else if (type === 'task.failed') {
      task.status = 'failed';
    } else if (type === 'task.queued') {
      task.status = 'queued';
    }

    if (emitter) {
      emitter.emit('event', event);
    }

    return event;
  }

  _generateAgentOutput(agentConfig, task) {
    const workflow = this._getWorkflow(task.workflow);
    const workflowLabel = workflow?.summary || task.workflow;
    const agentLabel = agentConfig?.role || agentConfig?.id || 'agent';

    const inputs = task.inputs || {};
    const formattedInputs = Object.keys(inputs).length
      ? Object.entries(inputs)
          .map(([key, value]) => {
            if (value === undefined || value === null) {
              return `${key}: (empty)`;
            }
            return `${key}: ${typeof value === 'string' ? value : JSON.stringify(value)}`;
          })
          .join('; ')
      : 'no inputs provided';

    return `${agentLabel} completed step ${workflowLabel} with ${formattedInputs}.`;
  }

  getTask(taskId) {
    const task = this.tasks.get(taskId);
    if (!task) {
      return null;
    }
    return this._serializeTask(task);
  }

  _serializeTask(task) {
    return {
      id: task.id,
      workflow: task.workflow,
      status: task.status,
      inputs: task.inputs,
      result: task.result,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      history: task.history.map((event) => ({ ...event })),
    };
  }

  _serializeSummary(task) {
    return {
      id: task.id,
      workflow: task.workflow,
      status: task.status,
      created_at: task.createdAt,
      updated_at: task.updatedAt,
      links: {
        status: `/v1/tasks/${task.id}`,
        stream: `/v1/tasks/${task.id}/stream`,
      },
    };
  }

  subscribe(taskId, listener) {
    const emitter = this.taskEmitters.get(taskId);
    if (!emitter) {
      return () => {};
    }
    const handler = (event) => listener(event);
    emitter.on('event', handler);
    return () => emitter.off('event', handler);
  }

  _getWorkflow(id) {
    const workflows = this.config.workflows || {};
    return workflows[id];
  }

  _getAgent(id) {
    const agents = Array.isArray(this.config.agents) ? this.config.agents : [];
    return agents.find((agent) => agent.id === id);
  }
}

module.exports = {
  TaskEngine,
};
