const TERMINAL_STATUSES = new Set([
  'completed',
  'complete',
  'done',
  'success',
  'failed',
  'error',
  'cancelled',
]);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function errorText(error) {
  return String(error?.cause?.code || error?.message || error);
}

async function readJson(response) {
  const text = await response.text();
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { error: `HTTP ${response.status} devolvió JSON inválido` };
  }
}

async function pollTask({
  base,
  headers,
  taskId,
  timeoutMs,
  requestTimeoutMs,
  fetchImpl,
  sleep,
}) {
  const deadline = Date.now() + timeoutMs;
  let transportFailures = 0;
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    try {
      const response = await fetchImpl(
        `${base}/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`,
        {
          headers,
          signal: AbortSignal.timeout(Math.min(requestTimeoutMs, remaining)),
        },
      );
      const parsed = await readJson(response);
      if (parsed.error) {
        return { http: response.status, ok: false, body: { error: parsed.error } };
      }
      const task = parsed.data;
      if (!response.ok) {
        return {
          http: response.status,
          ok: false,
          body: { error: task.error || `poll HTTP ${response.status}`, task_id: taskId },
        };
      }

      const status = String(task.status || task.task?.status || task.state || '').toLowerCase();
      if (status === 'pending_approval' || task.approval_id || task.approval?.id) {
        return {
          http: response.status,
          ok: false,
          body: { error: 'la tarea requiere aprobación explícita', task_id: taskId },
        };
      }
      if (TERMINAL_STATUSES.has(status)) {
        const body = task.result || task.response || task;
        const failed = ['failed', 'error', 'cancelled'].includes(status) || body.success === false;
        return { http: response.status, ok: !failed, body, status };
      }
      transportFailures = 0;
    } catch (error) {
      transportFailures += 1;
      if (transportFailures >= 3 || Date.now() >= deadline) {
        return {
          http: 0,
          ok: false,
          body: {
            error: `falló el polling de ${taskId} tras ${transportFailures} errores de transporte: ${errorText(error)}`,
            task_id: taskId,
          },
        };
      }
      await sleep(Math.min(250 * transportFailures, Math.max(1, deadline - Date.now())));
      continue;
    }

    await sleep(Math.min(1000, Math.max(1, deadline - Date.now())));
  }

  return { http: 0, ok: false, body: { error: `timeout esperando tarea ${taskId}`, task_id: taskId } };
}

export async function submitAndPollTask({
  base,
  headers,
  agentName,
  taskType,
  parameters,
  taskId,
  timeoutMs = 900_000,
  requestTimeoutMs = 45_000,
  pollRequestTimeoutMs = 45_000,
  fetchImpl = fetch,
  sleep = delay,
}) {
  const taskUrl = `${base}/api/v1/subagents/tasks/${encodeURIComponent(taskId)}`;

  const recover = async (reason) => {
    try {
      const recovered = await fetchImpl(taskUrl, {
        headers,
        signal: AbortSignal.timeout(Math.min(pollRequestTimeoutMs, requestTimeoutMs)),
      });
      if (!recovered.ok) {
        return {
          http: recovered.status,
          ok: false,
          body: {
            error: `${reason}; task lookup HTTP ${recovered.status}`,
            task_id: taskId,
            dispatch_ambiguous: true,
          },
        };
      }

      const parsed = await readJson(recovered);
      if (parsed.error) {
        return {
          http: recovered.status,
          ok: false,
          body: { error: `${reason}; ${parsed.error}`, task_id: taskId, dispatch_ambiguous: true },
        };
      }
      return pollTask({
        base,
        headers,
        taskId: parsed.data.task_id || taskId,
        timeoutMs,
        requestTimeoutMs: pollRequestTimeoutMs,
        fetchImpl,
        sleep,
      });
    } catch (error) {
      return {
        http: 0,
        ok: false,
        body: {
          error: `${reason}; no se pudo consultar ${taskId}: ${errorText(error)}`,
          task_id: taskId,
          dispatch_ambiguous: true,
        },
      };
    }
  };

  const maxSubmitRetries = 2;
  let response;
  for (let attempt = 0; attempt <= maxSubmitRetries; attempt += 1) {
    try {
      response = await fetchImpl(`${base}/api/v1/subagents/execute`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          agent_name: agentName,
          task_type: taskType,
          parameters,
          task_id: taskId,
          background: true,
        }),
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      if (attempt < maxSubmitRetries) {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      return recover(`submit ambiguo (${errorText(error)})`);
    }

    if (response.status >= 500) {
      if (attempt < maxSubmitRetries) {
        await response.text().catch(() => {});
        await sleep(2000 * (attempt + 1));
        continue;
      }
      return recover(`submit respondió HTTP ${response.status}`);
    }
    break;
  }

  let parsed;
  try {
    parsed = await readJson(response);
  } catch (error) {
    return recover(`no se pudo leer la respuesta de submit (${errorText(error)})`);
  }
  if (parsed.error) {
    if (response.ok) return recover(`submit devolvió una respuesta inválida (${parsed.error})`);
    return {
      http: response.status,
      ok: false,
      body: { error: parsed.error, task_id: taskId },
    };
  }
  const body = parsed.data;
  if (!response.ok) {
    return {
      http: response.status,
      ok: false,
      body: { ...body, dispatch_ambiguous: response.status >= 500 },
    };
  }
  if (body.error_code === 'PENDING_APPROVAL' || body.approval_id || body.approval?.id) {
    return {
      http: response.status,
      ok: false,
      body: { error: 'la tarea requiere aprobación explícita', task_id: taskId },
    };
  }

  const acceptedTaskId = body.task_id || taskId;
  return pollTask({
    base,
    headers,
    taskId: acceptedTaskId,
    timeoutMs,
    requestTimeoutMs: pollRequestTimeoutMs,
    fetchImpl,
    sleep,
  });
}
