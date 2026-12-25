# Mailchimp Transactional for NestJS

[![npm](https://img.shields.io/npm/v/@mindik/mailchimp-nestjs.svg)](https://www.npmjs.com/package/@mindik/mailchimp-nestjs)
[![CI](https://github.com/Mindik/mailchimp-nestjs/actions/workflows/ci.yml/badge.svg)](https://github.com/Mindik/mailchimp-nestjs/actions/workflows/ci.yml)
[![License](https://img.shields.io/npm/l/@mindik/mailchimp-nestjs.svg)](LICENSE)

Inject the official [Mailchimp Transactional (Mandrill) client](https://github.com/mailchimp/mailchimp-transactional-node) into NestJS services. Use [named clients](#named-clients) for multiple accounts and [send a template with a PDF](#send-a-template-with-a-pdf) while keeping credentials out of errors.

## Installation

Use v2 with **NestJS 12** and Node.js **22.12+** on the 22.x line or **24+**. Use Nest 12.0.1 or later in the 12.x line to avoid a peer dependency conflict in `@nestjs/core@12.0.0`.

```sh
npm install @mindik/mailchimp-nestjs
```

The package ships as ESM. For the TypeScript examples below, set `"type": "module"` in `package.json` and use these settings in `tsconfig.json`.

```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "types": ["node"],
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true
  }
}
```

The package installs the SDK and provides types for NestJS configuration. Your application chooses the type of the injected client. The quick start uses a small local interface. [Community SDK types](#optional-sdk-types) are also available.

## Quick start

Set `MAILCHIMP_API_KEY` to a [Transactional API key](https://mailchimp.com/developer/transactional/docs/fundamentals/) in the environment. Keep it outside source control. Register the module once in your application.

```ts
// app.module.ts
import { Module } from '@nestjs/common';
import { MailchimpModule } from '@mindik/mailchimp-nestjs';
import { EmailService } from './email.service.js';

@Module({
  imports: [
    MailchimpModule.forRoot({
      apiKey: process.env.MAILCHIMP_API_KEY ?? '',
    }),
  ],
  providers: [EmailService],
})
export class AppModule {}
```

Define just the method your service calls. Replace `hello@example.com` with an address on your verified domain.

```ts
// email.service.ts
import { Injectable } from '@nestjs/common';
import {
  InjectMailchimp,
  sendMailchimp,
  type MailchimpRecipient,
} from '@mindik/mailchimp-nestjs';

interface EmailClient {
  messages: {
    send(body: {
      message: {
        from_email: string;
        to: { email: string }[];
        subject: string;
        text: string;
      };
    }): Promise<MailchimpRecipient[] | Error>;
  };
}

@Injectable()
export class EmailService {
  constructor(@InjectMailchimp() private readonly client: EmailClient) {}

  sendWelcome(email: string) {
    return sendMailchimp(this.client, {
      message: {
        from_email: 'hello@example.com',
        to: [{ email }],
        subject: 'Welcome!',
        text: 'Thanks for joining us.',
      },
    });
  }
}
```

### Handling send results

`sendMailchimp` and `sendMailchimpTemplate` request JSON for each send, even if a different format is configured. They copy the request before the SDK adds its API key. The SDK can resolve with an Axios error. Both helpers turn this, a thrown error or an unexpected response into a `MailchimpSendError` with an optional HTTP failure status (`error.status`). The original error and request stay out of the exception.

Check [each recipient's status](https://mailchimp.com/developer/transactional/api/messages/send/). One request can return `sent`, `queued` or `scheduled` for some recipients and `rejected` or `invalid` for others. A refusal is a result with an optional `reject_reason`. Retrying the whole batch can send duplicates. Avoid logging addresses or the raw SDK client.

## Named clients

Keep the default registration for `@InjectMailchimp()` and add a second entry to the module's `imports` for billing.

```ts
MailchimpModule.forRootAsync(
  {
    useFactory: () => ({ apiKey: process.env.BILLING_MAILCHIMP_API_KEY ?? '' }),
  },
  'billing',
);
```

Use `@InjectMailchimp('billing')` or `@Inject(getMailchimpToken('billing'))`. Both inject the original SDK client. A named registration only provides its own token. `getMailchimpToken()` returns the existing `MAILCHIMP_TOKEN`.

Choose a unique, case-sensitive name without leading or trailing whitespace. Pass it as the second argument to `forRoot` or `forRootAsync`, for example `MailchimpModule.forRoot({ apiKey }, 'billing')`. Nest needs the name before it calls an async factory. SDK 1.4.1 shares the HTTP timeout across clients, so `setDefaultTimeoutMs()` affects every account.

## Send a template with a PDF

Create a [Transactional template](https://mailchimp.com/developer/transactional/api/messages/send-template/) named `invoice` with the merge tag `*|NUMBER|*`. Use the billing client above, set a verified sender and pass the PDF as a Node.js `Buffer`. Register `InvoiceService` in your module's `providers`.

```ts
import { Injectable } from '@nestjs/common';
import {
  InjectMailchimp,
  sendMailchimpTemplate,
} from '@mindik/mailchimp-nestjs';

function invoice(email: string, number: string, pdf: Buffer) {
  return {
    template_name: 'invoice',
    template_content: [],
    message: {
      from_email: 'billing@example.org',
      to: [{ email }],
      global_merge_vars: [{ name: 'NUMBER', content: number }],
      attachments: [
        {
          type: 'application/pdf',
          name: 'invoice.pdf',
          content: pdf.toString('base64'),
        },
      ],
    },
  };
}

interface TemplateClient {
  messages: {
    sendTemplate(body: ReturnType<typeof invoice>): Promise<object>;
  };
}

@Injectable()
export class InvoiceService {
  constructor(
    @InjectMailchimp('billing') private readonly client: TemplateClient,
  ) {}

  send(email: string, number: string, pdf: Buffer) {
    return sendMailchimpTemplate(this.client, invoice(email, number, pdf));
  }
}
```

## Optional SDK types

For broader coverage, you can install the community declarations in your application.

```sh
npm install -D @types/mailchimp__mailchimp_transactional
```

Replace `EmailClient` in the quick start with the type-only import below and use `ApiClient` in the constructor. The community declarations are versioned separately and may omit newer SDK methods or describe legacy endpoints.

```ts
import type { ApiClient } from '@mailchimp/mailchimp_transactional';
```

With `ApiClient`, you can also call SDK methods directly, for example to [check connectivity](https://mailchimp.com/developer/transactional/api/users/ping/).

```ts
async isConnected() {
  return (await this.client.users.ping()) === 'PONG!';
}
```

Direct SDK calls keep their original behavior. If you change `outputFormat` or call `setDefaultOutputFormat()` to request another format, use the SDK directly and validate the response before using it.

## Configuration

Registration is global by default. To limit access to modules importing the registration, set `isGlobal: false` on `forRoot` or `forRootAsync`.

Missing, blank or non-string keys fail at startup. The module makes no network requests during initialization. Use `client.users.ping()` to verify the key with Mailchimp.

`forRoot` accepts `MailchimpModuleOptions`. For `forRootAsync`, use `MailchimpModuleAsyncOptions` and choose exactly one of `useFactory`, `useClass` or `useExisting`. Only `useFactory` accepts `inject`. Place `isGlobal` on the registration itself. Factories return `MailchimpOptions` or a promise of it.

### With @nestjs/config

If you use [Nest configuration](https://docs.nestjs.com/techniques/configuration), inject `ConfigService` into a factory.

```ts
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MailchimpModule } from '@mindik/mailchimp-nestjs';
import { EmailService } from './email.service.js';

@Module({
  imports: [
    MailchimpModule.forRootAsync({
      isGlobal: false,
      imports: [ConfigModule.forRoot()],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        apiKey: config.getOrThrow<string>('MAILCHIMP_API_KEY'),
      }),
    }),
  ],
  providers: [EmailService],
  exports: [EmailService],
})
export class EmailModule {}
```

### With a configuration class

Use `useClass` to create a new options provider. Add `configuredMailchimp` to your module's `imports`.

```ts
import { Inject, Injectable } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  MailchimpModule,
  type MailchimpOptions,
  type MailchimpOptionsFactory,
} from '@mindik/mailchimp-nestjs';

@Injectable()
class MailchimpConfig implements MailchimpOptionsFactory {
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  createMailchimpOptions(): MailchimpOptions {
    return { apiKey: this.config.getOrThrow<string>('MAILCHIMP_API_KEY') };
  }
}

export const configuredMailchimp = MailchimpModule.forRootAsync({
  imports: [ConfigModule.forRoot()],
  useClass: MailchimpConfig,
});
```

To reuse an existing provider, import the module that exports it and use `useExisting`.

```ts
MailchimpModule.forRootAsync({
  imports: [SettingsModule],
  useExisting: MailchimpConfig,
});
```

## Migrating from v1

Version 1.2.4 targets NestJS 8–10. Upgrade to NestJS 12, use a [supported Node.js version](#installation) and switch to ESM. Import the module, configuration types, decorator and token from `@mindik/mailchimp-nestjs`. Deep imports are no longer available.

| v1                                          | v2                                                                                   |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `forRoot(key)`                              | `forRoot({ apiKey: key })`                                                           |
| `useFactory: () => key`                     | `useFactory: () => ({ apiKey: key })`                                                |
| `createMailchimpOptions()` returns a string | Return `{ apiKey }` or a promise of it                                               |
| `MailchimpService.instance()`               | Inject the client with `@InjectMailchimp()`                                          |
| `client.pingPong()`                         | `client.users.ping()`                                                                |
| `MailchimpOptions` as a string              | `MailchimpOptions` is the factory result. Use `MailchimpModuleOptions` for `forRoot` |
| `MailchimpAsyncOptions`                     | `MailchimpModuleAsyncOptions` with one strategy. Use `inject` only with `useFactory` |
| `MAILCHIMP_OPTIONS`                         | Removed. Read the API key from your application configuration                        |
| `connectionFactory`                         | Removed. Inject the SDK client with `@Inject(MAILCHIMP_TOKEN)`                       |

Check that your API key is a non-blank string before startup. Type the injected client in your application as shown in the [quick start](#quick-start).

The SDK dependency changed from `^1.0.59` to `~1.4.1`. If your lockfile still uses an older SDK, check for these removed methods.

| SDK 1.0.59                                               | SDK 1.4.1                                                |
| -------------------------------------------------------- | -------------------------------------------------------- |
| `whitelists.add`, `whitelists.list`, `whitelists.delete` | `allowlists.add`, `allowlists.list`, `allowlists.delete` |
| `urls.list`, `urls.search`, `urls.timeSeries`            | No direct replacement                                    |

## Development

Use Node.js 26 for development. If you use nvm, run `nvm use` in the project directory.

```sh
npm ci
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:consumer
```

The consumer test builds and packs the library, installs the tarball into a temporary project, compiles it with strict TypeScript and starts a Nest application context. It requires npm registry access. Tests use placeholder keys and never send email.

The library builds with `@types/node` 22. The test app installs the major version of `@types/node` that matches its Node.js runtime. NestJS and TypeScript default to the versions in `package-lock.json`.

To reproduce the compatibility check, run this command on Node.js 22.12.0. The overrides apply only to the test app.

```sh
NEST_CONSUMER_VERSION=12.0.1 TYPESCRIPT_CONSUMER_VERSION=6.0.3 npm run test:consumer
```

## License

[MIT](LICENSE)
