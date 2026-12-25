import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  getMailchimpToken,
  MailchimpModule,
  MailchimpSendError,
  sendMailchimp,
  sendMailchimpTemplate,
} from '../src/index.js';

const email = 'alex@example.test';
const message = { from_email: 'hello@example.test', to: [{ email }] };

// Keep the real SDK's request mutation and error handling. Replace only HTTP.
async function prepareClient() {
  const app = await Test.createTestingModule({
    imports: [MailchimpModule.forRoot({ apiKey: 'secret-key' }, 'billing')],
  }).compile();
  onTestFinished(() => app.close());

  const adapter =
    vi.fn<(request: { url: string; data: string }) => Promise<object>>();
  const client = app.get<{
    requestConfig: { adapter: typeof adapter };
    setDefaultOutputFormat(format: string): void;
    messages: {
      send(body: { message: typeof message }): Promise<object>;
      sendTemplate(body: object): Promise<object>;
    };
  }>(getMailchimpToken('billing'));
  client.requestConfig.adapter = adapter;
  return { client, adapter };
}

describe('Mailchimp sending', () => {
  it('sends a template and attachment once, keeps mixed outcomes and leaves the input untouched', async () => {
    const { client, adapter } = await prepareClient();
    const rows = [
      { email, status: 'sent', _id: 'abc' },
      { email: 'b@example.test', status: 'queued', queued_reason: 'async' },
      { email: 'c@example.test', status: 'scheduled' },
      {
        email: 'd@example.test',
        status: 'rejected',
        reject_reason: 'hard-bounce',
      },
      { email: 'bad', status: 'invalid' },
    ];
    adapter.mockResolvedValue({ data: rows });
    const body = Object.freeze({
      template_name: 'invoice',
      template_content: [],
      message: {
        ...message,
        to: rows.map(({ email }) => ({ email })),
        global_merge_vars: [{ name: 'NUMBER', content: '123' }],
        attachments: [
          { type: 'text/plain', name: 'hello.txt', content: 'SGk=' },
        ],
      },
    });

    await expect(sendMailchimpTemplate(client, body)).resolves.toEqual(rows);
    expect(adapter).toHaveBeenCalledOnce();
    const [request] = adapter.mock.calls[0];
    expect(request.url).toMatch(/messages\/send-template\.json$/);
    expect(JSON.parse(request.data)).toEqual({ ...body, key: 'secret-key' });
    expect(body).not.toHaveProperty('key');
  });

  it('requests JSON even when the SDK or the caller prefers another format', async () => {
    const { client, adapter } = await prepareClient();
    client.setDefaultOutputFormat('xml');
    adapter.mockResolvedValue({
      data: [{ email, status: 'sent', extra: 'private' }],
    });
    const body = Object.freeze({ message, outputFormat: 'yaml' });

    await expect(sendMailchimp(client, body)).resolves.toEqual([
      { email, status: 'sent' },
    ]);
    expect(adapter.mock.calls[0][0].url).toMatch(/messages\/send\.json$/);
    expect(body.outputFormat).toBe('yaml');

    await client.messages.send({ message });
    expect(adapter.mock.calls[1][0].url).toMatch(/messages\/send\.xml$/);
  });

  it('turns the resolved SDK error into a safe exception without retaining the request', async () => {
    const { client, adapter } = await prepareClient();
    adapter.mockRejectedValue(
      Object.assign(new Error('secret-key'), {
        response: { status: 429, data: 'secret-key' },
        config: { data: 'secret-key' },
      }),
    );
    const body = { message };
    const failure = await sendMailchimp(client, body).catch(
      (error: Error) => error,
    );

    expect(failure).toBeInstanceOf(MailchimpSendError);
    expect(failure).toMatchObject({ status: 429 });
    expect(failure).not.toHaveProperty('cause');
    expect(String(failure) + JSON.stringify(failure)).not.toContain(
      'secret-key',
    );
    expect(body).not.toHaveProperty('key');
    expect(adapter).toHaveBeenCalledOnce();
  });

  it('sanitizes thrown errors as well as resolved errors', async () => {
    const client = {
      messages: {
        sendTemplate: () => {
          throw new Error('secret-key');
        },
      },
    };
    await expect(sendMailchimpTemplate(client, { message })).rejects.toThrow(
      new MailchimpSendError(),
    );
  });

  it('discards a failure whose status getter throws', async () => {
    const failure = {
      get status() {
        throw new Error('secret-key');
      },
    };
    const client = { messages: { send: async () => failure } };
    await expect(sendMailchimp(client, { message })).rejects.toThrow(
      new MailchimpSendError(),
    );
  });

  it.each([
    null,
    'not JSON',
    [],
    [{ email, status: 'unknown' }],
    [{ status: 'sent' }],
  ])(
    'does not report malformed response %# as a successful send',
    async (data) => {
      const { client, adapter } = await prepareClient();
      adapter.mockResolvedValue({ data });
      await expect(sendMailchimp(client, { message })).rejects.toBeInstanceOf(
        MailchimpSendError,
      );
    },
  );
});
