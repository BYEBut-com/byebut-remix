'use client';

import { useState } from 'react';
import { Rocket, CheckCircle, Clock, XCircle, Download, Play } from 'lucide-react';
import { authenticatedFetch } from '@/lib/api';

interface WorkflowStep {
  step_id: string;
  step_name: string;
  status: 'Pending' | 'InProgress' | 'Completed' | 'Failed' | 'Skipped';
  started_at?: string;
  completed_at?: string;
  duration_ms?: number;
  output?: any;
  error?: string;
}

interface FullStackExecution {
  execution_id: string;
  goal: string;
  template: string;
  status: 'Pending' | 'Running' | 'Completed' | 'Failed' | 'Cancelled';
  steps: WorkflowStep[];
  started_at: string;
  completed_at?: string;
  final_output?: any;
}

export default function FullStackPanel() {
  const [execution, setExecution] = useState<FullStackExecution | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [goal, setGoal] = useState('');
  const [template, setTemplate] = useState('wellness');
  const [appName, setAppName] = useState('');
  const [description, setDescription] = useState('');

  const startFullStackWorkflow = async () => {
    if (!goal || !appName) {
      alert('Please fill in goal and app name');
      return;
    }

    setIsRunning(true);

    try {
      const response = await authenticatedFetch('/api/v1/autonomous/full-stack-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal,
          template,
          app_name: appName,
          description,
          features: [],
          auto_fix_debt: true,
          run_tests: true,
          generate_tests: true,
        }),
      });

      if (!response.ok) throw new Error('Failed to start workflow');

      const data = await response.json();
      const executionId = data.execution_id;

      // Poll for status
      pollExecutionStatus(executionId);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to start workflow');
      setIsRunning(false);
    }
  };

  const pollExecutionStatus = async (executionId: string) => {
    const interval = setInterval(async () => {
      try {
        const response = await authenticatedFetch(
          `/api/v1/autonomous/full-stack/${encodeURIComponent(executionId)}`
        );
        if (!response.ok) throw new Error('Failed to get status');

        const data: FullStackExecution = await response.json();
        setExecution(data);

        if (data.status === 'Completed' || data.status === 'Failed') {
          clearInterval(interval);
          setIsRunning(false);
        }
      } catch (err) {
        console.error('Polling error:', err);
        clearInterval(interval);
        setIsRunning(false);
      }
    }, 1000);
  };

  const getStepStatusColor = (status: string) => {
    switch (status) {
      case 'Completed':
        return 'bg-green-900 text-green-100 border-green-700';
      case 'InProgress':
        return 'bg-blue-900 text-blue-100 border-blue-700';
      case 'Failed':
        return 'bg-red-900 text-red-100 border-red-700';
      case 'Skipped':
        return 'bg-gray-700 text-gray-300 border-gray-600';
      default:
        return 'bg-gray-800 text-gray-400 border-gray-700';
    }
  };

  const getStepStatusIcon = (status: string) => {
    switch (status) {
      case 'Completed':
        return <CheckCircle size={16} />;
      case 'InProgress':
        return <Clock size={16} className="animate-spin" />;
      case 'Failed':
        return <XCircle size={16} />;
      case 'Skipped':
        return <Clock size={16} />;
      default:
        return <Clock size={16} />;
    }
  };

  return (
    <div className="p-6 bg-gray-900 text-gray-100 min-h-screen">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Rocket className="text-indigo-400" />
            Full Stack Orchestrator
          </h1>
          <p className="text-gray-400 mt-2">
            La generación y ejecución de pruebas aún no están implementadas; el servicio informa el
            estado real sin simular resultados.
          </p>
        </div>

        {/* Input Form */}
        <div className="bg-gray-800 rounded-lg border border-gray-700 p-6 mb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label
                className="block text-sm font-semibold text-gray-300 mb-2"
                htmlFor="fullstack-goal"
              >
                Goal
              </label>
              <input
                id="fullstack-goal"
                name="fullstack-goal"
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="e.g., Create wellness app with analytics"
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"
                disabled={isRunning}
              />
            </div>
            <div>
              <label
                className="block text-sm font-semibold text-gray-300 mb-2"
                htmlFor="fullstack-app-name"
              >
                App Name
              </label>
              <input
                id="fullstack-app-name"
                name="fullstack-app-name"
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                placeholder="My Wellness App"
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"
                disabled={isRunning}
              />
            </div>
            <div>
              <label
                className="block text-sm font-semibold text-gray-300 mb-2"
                htmlFor="fld-template"
              >
                Template
              </label>
              <select
                id="fld-template"
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"
                disabled={isRunning}
              >
                <option value="wellness">Wellness Dashboard</option>
                <option value="parental">Parental Control Hub</option>
                <option value="co2">CO2 Impact Tracker</option>
                <option value="typescript_nextjs">Next.js 14+ App</option>
                <option value="python_django">Django Web App</option>
                <option value="go_gin">Gin Web Framework</option>
              </select>
            </div>
            <div>
              <label
                className="block text-sm font-semibold text-gray-300 mb-2"
                htmlFor="fullstack-description"
              >
                Description
              </label>
              <input
                id="fullstack-description"
                name="fullstack-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief description of the app"
                className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-2 text-gray-100 focus:outline-none focus:border-indigo-500"
                disabled={isRunning}
              />
            </div>
          </div>
          <button
            onClick={startFullStackWorkflow}
            disabled={isRunning}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 text-white px-6 py-3 rounded-lg font-semibold transition flex items-center gap-2"
          >
            {isRunning ? (
              <>
                <Clock size={18} className="animate-spin" />
                Running...
              </>
            ) : (
              <>
                <Play size={18} />
                Verificar disponibilidad
              </>
            )}
          </button>
        </div>

        {/* Execution Status */}
        {execution && (
          <div className="bg-gray-800 rounded-lg border border-gray-700 p-6">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-200">
                  Execution: {execution.execution_id.slice(0, 8)}
                </h2>
                <p className="text-sm text-gray-400 mt-1">{execution.goal}</p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-sm font-semibold ${
                  execution.status === 'Completed'
                    ? 'bg-green-900 text-green-100'
                    : execution.status === 'Running'
                      ? 'bg-blue-900 text-blue-100'
                      : execution.status === 'Failed'
                        ? 'bg-red-900 text-red-100'
                        : 'bg-gray-700 text-gray-300'
                }`}
              >
                {execution.status}
              </span>
            </div>

            {/* Steps */}
            <div className="space-y-3">
              {execution.steps.map((step) => (
                <div
                  key={step.step_id}
                  className="flex items-center gap-4 p-4 bg-gray-900 rounded-lg border border-gray-700"
                >
                  <span
                    className={`inline-flex items-center justify-center w-8 h-8 rounded-full ${getStepStatusColor(step.status)}`}
                  >
                    {getStepStatusIcon(step.status)}
                  </span>
                  <div className="flex-1">
                    <div className="font-semibold text-gray-200">{step.step_name}</div>
                    {step.duration_ms && (
                      <div className="text-sm text-gray-400">{step.duration_ms}ms</div>
                    )}
                  </div>
                  {step.error && <div className="text-sm text-red-400">{step.error}</div>}
                </div>
              ))}
            </div>

            {/* Final Output */}
            {execution.final_output && (
              <div className="mt-6 p-4 bg-green-900 border border-green-700 rounded-lg">
                <h3 className="font-bold text-green-100 mb-3 flex items-center gap-2">
                  <CheckCircle size={20} />
                  Workflow Completed Successfully
                </h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div>
                    <div className="text-green-200">Files Generated</div>
                    <div className="text-2xl font-bold text-green-100">
                      {execution.final_output.files_generated}
                    </div>
                  </div>
                  <div>
                    <div className="text-green-200">Tests Generated</div>
                    <div className="text-2xl font-bold text-green-100">
                      {execution.final_output.tests_generated}
                    </div>
                  </div>
                  <div>
                    <div className="text-green-200">Tests Passed</div>
                    <div className="text-2xl font-bold text-green-100">
                      {execution.final_output.tests_passed}
                    </div>
                  </div>
                  <div>
                    <div className="text-green-200">Debt Score</div>
                    <div className="text-2xl font-bold text-green-100">
                      {execution.final_output.debt_score.toFixed(0)}
                    </div>
                  </div>
                </div>
                <button
                  disabled
                  title="Próximamente"
                  className="mt-4 bg-green-700/50 text-white/70 px-4 py-2 rounded-lg font-semibold transition flex items-center gap-2 cursor-not-allowed"
                >
                  <Download size={16} />
                  Download ZIP
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
