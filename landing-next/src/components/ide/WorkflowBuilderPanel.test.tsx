import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import WorkflowBuilderPanel from './WorkflowBuilderPanel';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WorkflowBuilderPanel', () => {
  it('requires explicit confirmation before submitting and polls the real workflow task', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ accepted: true, task_id: 'workflow-1' }), { status: 202 })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'completed',
            response: { success: true, task_id: 'workflow-1' },
          }),
          { status: 200 }
        )
      );
    vi.stubGlobal('fetch', fetchMock);
    render(<WorkflowBuilderPanel />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), {
      target: { value: 'Review' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Fases \(JSON/ }), {
      target: {
        value: '[{"name":"Inspect","steps":[{"agent_name":"DiffReviewAgent","task_type":"review"}]}]',
      },
    });
    const submit = screen.getByRole('button', { name: 'Ejecutar workflow' });
    expect(submit).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(submit);

    expect(await screen.findByText(/"status": "completed"/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toContain('/api/v1/subagents/workflow');
    expect(JSON.parse(String(options?.body))).toEqual({
      name: 'Review',
      phases: [{ name: 'Inspect', steps: [{ agent_name: 'DiffReviewAgent', task_type: 'review' }] }],
      background: true,
    });
    expect(fetchMock.mock.calls[1][0]).toContain('/api/v1/subagents/tasks/workflow-1');
  });

  it('rejects invalid phase JSON without calling the workflow endpoint', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<WorkflowBuilderPanel />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), {
      target: { value: 'Review' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Fases \(JSON/ }), {
      target: { value: '{invalid' },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar workflow' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Las fases deben ser JSON válido.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects dependencies that the workflow endpoint would silently ignore', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<WorkflowBuilderPanel />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Nombre' }), {
      target: { value: 'Review' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: /Fases \(JSON/ }), {
      target: {
        value:
          '[{"name":"Inspect","steps":[{"agent_name":"RepoInspectorAgent","task_type":"repo_inspect"}]},{"name":"Review","steps":[{"task_type":"review","depends_on":["missing"]}]}]',
      },
    });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar workflow' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'depends_on de "Review" debe referir a una fase anterior existente.'
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
