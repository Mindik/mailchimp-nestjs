import 'reflect-metadata';
import assert from 'node:assert/strict';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  getMailchimpToken,
  InjectMailchimp,
  MAILCHIMP_TOKEN,
  MailchimpModule,
  MailchimpSendError,
  sendMailchimp,
  sendMailchimpTemplate,
  type MailchimpOptions,
  type MailchimpRecipient,
} from '@mindik/mailchimp-nestjs';

// The application owns the client type. No SDK declarations are installed.
interface TransactionalClient {
  users: { ping(): Promise<string | Error> };
  messages: {
    send(body: {
      message: { text: string };
    }): Promise<MailchimpRecipient[] | Error>;
    sendTemplate(body: {
      template_name: string;
      template_content: [];
      message: {
        from_email: string;
        to: { email: string }[];
        global_merge_vars: { name: string; content: string }[];
        attachments: { type: string; name: string; content: string }[];
      };
    }): Promise<MailchimpRecipient[] | Error>;
  };
}

// Only compile these calls. No test should contact the provider.
export function checkMessageType(client: TransactionalClient) {
  // @ts-expect-error The helper must respect the application's message type.
  void sendMailchimp(client, { message: { text: 123 } });
  // @ts-expect-error A broader type argument cannot override the client's contract.
  void sendMailchimp<object>(client, {});
}

@Injectable()
export class EmailService {
  constructor(
    @InjectMailchimp() readonly client: TransactionalClient,
    @InjectMailchimp('billing') readonly billing: TransactionalClient,
  ) {}

  ping() {
    return this.client.users.ping();
  }

  welcome(): Promise<MailchimpRecipient[]> {
    return sendMailchimp(this.client, { message: { text: 'Hello' } });
  }

  // Compile the example against the public declarations without delivering mail.
  async invoice(pdf: Buffer): Promise<MailchimpRecipient[]> {
    return sendMailchimpTemplate(this.billing, {
      template_name: 'invoice',
      template_content: [],
      message: {
        from_email: 'billing@example.org',
        to: [{ email: 'alex@example.test' }],
        global_merge_vars: [{ name: 'NUMBER', content: '123' }],
        attachments: [
          {
            type: 'application/pdf',
            name: 'invoice.pdf',
            content: pdf.toString('base64'),
          },
        ],
      },
    });
  }
}

@Module({
  imports: [
    MailchimpModule.forRootAsync({
      useFactory: (): MailchimpOptions => ({ apiKey: 'consumer-test-key' }),
    }),
    MailchimpModule.forRoot({ apiKey: 'billing-test-key' }, 'billing'),
  ],
  providers: [EmailService],
})
class AppModule {}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: false,
  abortOnError: false,
});

try {
  const { client, billing } = app.get(EmailService);
  assert.equal(client, app.get(MAILCHIMP_TOKEN));
  assert.equal(billing, app.get(getMailchimpToken('billing')));
  assert.notEqual(billing, client);
  assert.equal(typeof client.users.ping, 'function');
  assert.equal('pingPong' in client, false);

  const failure = new Error('test failure');
  await assert.rejects(
    sendMailchimp(
      { messages: { send: async () => failure } },
      { message: { text: 'Hi' } },
    ),
    MailchimpSendError,
  );
} finally {
  await app.close();
}
