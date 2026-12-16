import 'reflect-metadata';
import assert from 'node:assert/strict';
import { Injectable, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  InjectMailchimp,
  MAILCHIMP_TOKEN,
  MailchimpModule,
  type MailchimpOptions,
} from '@mindik/mailchimp-nestjs';

// The application owns the client type. No SDK declarations are installed.
interface TransactionalClient {
  users: { ping(): Promise<string | Error> };
}

@Injectable()
export class EmailService {
  constructor(@InjectMailchimp() readonly client: TransactionalClient) {}

  ping() {
    return this.client.users.ping();
  }
}

@Module({
  imports: [
    MailchimpModule.forRootAsync({
      useFactory: (): MailchimpOptions => ({ apiKey: 'consumer-test-key' }),
    }),
  ],
  providers: [EmailService],
})
class AppModule {}

const app = await NestFactory.createApplicationContext(AppModule, {
  logger: false,
  abortOnError: false,
});

try {
  const { client } = app.get(EmailService);
  assert.equal(client, app.get(MAILCHIMP_TOKEN));
  assert.equal(typeof client.users.ping, 'function');
  assert.equal('pingPong' in client, false);
} finally {
  await app.close();
}
