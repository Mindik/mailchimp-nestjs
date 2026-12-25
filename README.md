# Mailchimp Transactional for NestJS

[![npm](https://img.shields.io/npm/v/@mindik/mailchimp-nestjs.svg)](https://www.npmjs.com/package/@mindik/mailchimp-nestjs)
[![CI](https://github.com/Mindik/mailchimp-nestjs/actions/workflows/ci.yml/badge.svg)](https://github.com/Mindik/mailchimp-nestjs/actions/workflows/ci.yml)
[![License](https://img.shields.io/npm/l/@mindik/mailchimp-nestjs.svg)](LICENSE)

Inject the official [Mailchimp Transactional (Mandrill) client](https://github.com/mailchimp/mailchimp-transactional-node) into NestJS services. The module creates one client per registration and supports synchronous and asynchronous configuration.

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
import { InjectMailchimp } from '@mindik/mailchimp-nestjs';

interface RecipientStatus {
  email: string;
  status: string;
  reject_reason?: string | null;
}

interface EmailClient {
  messages: {
    send(body: {
      message: {
        from_email: string;
        to: { email: string }[];
        subject: string;
        text: string;
      };
    }): Promise<RecipientStatus[] | Error>;
  };
}

@Injectable()
export class EmailService {
  constructor(@InjectMailchimp() private readonly client: EmailClient) {}

  async sendWelcome(email: string) {
    const result = await this.client.messages.send({
      message: {
        from_email: 'hello@example.com',
        to: [{ email }],
        subject: 'Welcome!',
        text: 'Thanks for joining us.',
      },
    });

    if (result instanceof Error) {
      throw new Error('Mailchimp request failed');
    }

    return result.map(({ email, status, reject_reason }) => ({
      email,
      status,
      reject_reason,
    }));
  }
}
```

The SDK can **resolve** a request with an Axios error. Check the result before using it. A successful request can still contain rejected recipients, so inspect each status. The SDK adds the API key to the request body. Avoid logging that object or the raw error.

`@InjectMailchimp()` is shorthand for `@Inject(MAILCHIMP_TOKEN)`. Both resolve the same SDK client.

## Optional SDK types

For broader coverage, you can install the community declarations in your application.

```sh
npm install -D @types/mailchimp__mailchimp_transactional
```

Replace the two local interfaces with the type-only import below and use `ApiClient` in the constructor. The community declarations are versioned separately and may omit newer SDK methods or describe legacy endpoints.

```ts
import type { ApiClient } from '@mailchimp/mailchimp_transactional';
```

With `ApiClient`, you can add methods like these to `EmailService` to [check connectivity](https://mailchimp.com/developer/transactional/api/users/ping/) and [send a template](https://mailchimp.com/developer/transactional/api/messages/send-template).

```ts
async isConnected() {
  return (await this.client.users.ping()) === 'PONG!';
}

async sendTemplate(email: string) {
  const result = await this.client.messages.sendTemplate({
    template_name: 'welcome',
    template_content: [],
    message: {
      from_email: 'hello@example.com',
      to: [{ email }],
      global_merge_vars: [{ name: 'FIRSTNAME', content: 'Alex' }],
    },
  });

  if (result instanceof Error) {
    throw new Error('Mailchimp request failed');
  }

  return result;
}
```

The examples assume the SDK's default JSON format. If you change `outputFormat` or call `setDefaultOutputFormat()`, parse and validate the alternative response format separately.

## Configuration

Registration is global by default. To limit access to modules importing the registration, set `isGlobal: false` on `forRoot` or `forRootAsync`. If you use multiple accounts, register each client locally in its own module. SDK 1.4.1 shares its HTTP timeout across clients, so calling `setDefaultTimeoutMs()` on one client also affects the others.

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

### Releasing to npm

1. Enable 2FA on your npm account. Configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) for `@mindik/mailchimp-nestjs` with GitHub Actions, repository `Mindik/mailchimp-nestjs` and workflow `publish.yml`. Leave **Environment name** blank and both **Allow npm publish** and **Allow npm dist-tag** unchecked.
2. Merge the version and changelog changes into `main`. As the repository owner, publish a stable GitHub Release from `main` with a tag matching `package.json`, such as `v2.0.0`.
3. Check the [release workflow](https://github.com/Mindik/mailchimp-nestjs/actions/workflows/publish.yml). It runs CI and stages the tested tarball on npm for review. Prereleases are skipped.
4. Open [Staged Packages](https://docs.npmjs.com/staged-publishing/#review-a-staged-package) in your npm account settings. Match the package name, version and SHA-1 checksum against the workflow summary, then click **Approve** and confirm with 2FA. The version becomes public only after approval.

## License

[MIT](LICENSE)
