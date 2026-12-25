import {
  ConfigurableModuleBuilder,
  type DynamicModule,
  Module,
} from '@nestjs/common';
import mailchimp from '@mailchimp/mailchimp_transactional';
import { getMailchimpToken } from './mailchimp.constants.js';
import type {
  MailchimpModuleAsyncOptions,
  MailchimpModuleOptions,
  MailchimpOptions,
} from './mailchimp.options.js';

// Nest's deep-hash mode cannot distinguish keys captured by identical factories.
const { ConfigurableModuleClass, MODULE_OPTIONS_TOKEN } =
  new ConfigurableModuleBuilder<MailchimpOptions>({ alwaysTransient: true })
    .setFactoryMethodName('createMailchimpOptions')
    .build();

function createClient(options: MailchimpOptions) {
  const apiKey = options?.apiKey;
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    throw new Error('MailchimpModule: API key is required.');
  }

  if (options.isGlobal !== undefined) {
    throw new Error(
      'MailchimpModule: set isGlobal on forRootAsync, outside the factory.',
    );
  }

  return mailchimp(apiKey);
}

@Module({})
export class MailchimpModule {
  static forRoot(
    options: MailchimpModuleOptions,
    name?: string,
  ): DynamicModule {
    // Keep the key out of the serializable dynamic module metadata.
    const { apiKey, isGlobal } = options ?? {};
    return this.forRootAsync(
      { isGlobal, useFactory: () => ({ apiKey }) },
      name,
    );
  }

  static forRootAsync(
    options: MailchimpModuleAsyncOptions,
    name?: string,
  ): DynamicModule {
    const strategies = [
      options?.useFactory,
      options?.useClass,
      options?.useExisting,
    ].filter((strategy) => strategy !== undefined);

    if (strategies.length !== 1 || typeof strategies[0] !== 'function') {
      throw new Error(
        'MailchimpModule: provide exactly one of useFactory, useClass or useExisting.',
      );
    }

    const token = getMailchimpToken(name);
    const registration = ConfigurableModuleClass.registerAsync(options);

    return {
      ...registration,
      module: this,
      global: options.isGlobal ?? true,
      providers: [
        ...(registration.providers ?? []),
        {
          provide: token,
          useFactory: createClient,
          inject: [MODULE_OPTIONS_TOKEN],
        },
      ],
      exports: [token],
    };
  }
}
