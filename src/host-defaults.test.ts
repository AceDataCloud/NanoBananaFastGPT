import { afterEach, expect, test, vi } from 'vitest';
import plugin from '../index.ts';

afterEach(() => vi.unstubAllGlobals());

const context = { secrets: { apiKey: 'fixture-key' } } as never;

function mockAcceptedTask() {
  const fetch = vi.fn().mockResolvedValue(Response.json({ task_id: 'fixture-task', status: 'pending' }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

test('host generation applies the declared defaults once', async () => {
  const fetch = mockAcceptedTask();
  const result = await plugin.getToolHandler('generate')!.handler({ prompt: '  A blue sphere  ' } as never, context);
  expect(result).toMatchObject({ taskId: 'fixture-task', status: 'pending' });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][0]).toBe('https://api.acedata.cloud/nano-banana/images');
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    prompt: 'A blue sphere', model: 'nano-banana-2-lite', resolution: '1K', aspect_ratio: '1:1',
    count: 1, action: 'generate', async: true
  });
});

test('host edit applies defaults and retains the reference image', async () => {
  const fetch = mockAcceptedTask();
  await plugin.getToolHandler('editImage')!.handler({
    prompt: 'Make it blue', imageUrl: 'https://example.com/image.png'
  } as never, context);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    prompt: 'Make it blue', model: 'nano-banana-2-lite', resolution: '1K', aspect_ratio: '1:1',
    count: 1, image_urls: ['https://example.com/image.png'], action: 'edit', async: true
  });
});

test.each(['generate', 'editImage'])('host preserves explicit options for %s', async (toolId) => {
  const fetch = mockAcceptedTask();
  const input = {
    prompt: 'A landscape', model: 'nano-banana-pro', resolution: '2K', aspect_ratio: '16:9', count: 2,
    ...(toolId === 'editImage' ? { imageUrl: 'https://example.com/image.png' } : {})
  };
  await plugin.getToolHandler(toolId)!.handler(input as never, context);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({
    model: 'nano-banana-pro', resolution: '2K', aspect_ratio: '16:9', count: 2,
    action: toolId === 'editImage' ? 'edit' : 'generate'
  });
});

test.each([
  ['generate', { prompt: ' ' }],
  ['generate', { prompt: 'Image', count: 5 }],
  ['editImage', { prompt: 'Edit', imageUrl: 'http://example.com/image.png' }],
  ['retrieveTask', { taskId: ' ' }],
  ['retrieveTasks', { taskIds: Array.from({ length: 21 }, (_, i) => `task-${i}`) }]
])('host rejects invalid %s input before sending', async (toolId, input) => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(plugin.getToolHandler(toolId as string)!.handler(input as never, context)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});

test('host trims an existing task ID before retrieval', async () => {
  const fetch = mockAcceptedTask();
  await plugin.getToolHandler('retrieveTask')!.handler({ taskId: '  task-1  ' } as never, context);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ action: 'retrieve', id: 'task-1' });
});
