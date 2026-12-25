import 'reflect-metadata';
import {
  type DynamicModule,
  Inject,
  Injectable,
  Module,
  type ModuleMetadata,
} from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test, type TestingModuleOptions } from '@nestjs/testing';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  getMailchimpToken,
  InjectMailchimp,
  MAILCHIMP_TOKEN,
  MailchimpModule,
  type MailchimpOptions,
  type MailchimpOptionsFactory,
} from '../src/index.js';

@Injectable()
class Consumer {
  constructor(@InjectMailchimp() readonly client: object) {}
}

@Module({ providers: [Consumer] })
class FeatureModule {}

async function compile(
  metadata: ModuleMetadata,
  options?: TestingModuleOptions,
) {
  const app = await Test.createTestingModule(metadata, options).compile();
  onTestFinished(() => app.close());
  return app;
}

describe('Mailchimp client', () => {
  it('shares one SDK client between a sibling module and a token consumer', async () => {
    @Injectable()
    class TokenConsumer {
      constructor(@Inject(MAILCHIMP_TOKEN) readonly client: object) {}
    }

    const registration = MailchimpModule.forRoot({ apiKey: 'sync-key' });
    expect(JSON.stringify(registration)).not.toContain('sync-key');

    const app = await compile({
      imports: [registration, FeatureModule],
      providers: [TokenConsumer],
    });

    const { client } = app.get(Consumer);
    expect(client).toBe(app.get(TokenConsumer).client);
    expect(client).toHaveProperty('apiKey', 'sync-key');
    expect(client).toHaveProperty('messages.send', expect.any(Function));
    expect(client).toHaveProperty('users.ping', expect.any(Function));
    expect(client).not.toHaveProperty('pingPong');
  });

  it('injects imported configuration into an async factory', async () => {
    const app = await compile({
      imports: [
        FeatureModule,
        MailchimpModule.forRootAsync({
          imports: [
            ConfigModule.forRoot({
              ignoreEnvFile: true,
              skipProcessEnv: true,
              load: [() => ({ mailchimpKey: 'config-key' })],
            }),
          ],
          inject: [ConfigService],
          useFactory: async (config: ConfigService) => ({
            apiKey: config.getOrThrow<string>('mailchimpKey'),
          }),
        }),
      ],
    });

    expect(app.get(Consumer).client).toHaveProperty('apiKey', 'config-key');
  });

  it('constructs useClass with dependencies from its imports', async () => {
    @Module({
      providers: [{ provide: 'KEY', useValue: 'class-key' }],
      exports: ['KEY'],
    })
    class KeysModule {}

    @Injectable()
    class Options implements MailchimpOptionsFactory {
      constructor(@Inject('KEY') private readonly apiKey: string) {}

      createMailchimpOptions(): MailchimpOptions {
        return { apiKey: this.apiKey };
      }
    }

    const app = await compile({
      imports: [
        MailchimpModule.forRootAsync({
          imports: [KeysModule],
          useClass: Options,
        }),
      ],
      providers: [Consumer],
    });

    expect(app.get(Consumer).client).toHaveProperty('apiKey', 'class-key');
  });

  it('reuses the imported useExisting provider', async () => {
    class Options implements MailchimpOptionsFactory {
      createMailchimpOptions = vi.fn(async () => ({ apiKey: 'existing-key' }));
    }

    const options = new Options();

    @Module({
      providers: [{ provide: Options, useValue: options }],
      exports: [Options],
    })
    class OptionsModule {}

    const app = await compile({
      imports: [
        MailchimpModule.forRootAsync({
          imports: [OptionsModule],
          useExisting: Options,
        }),
      ],
      providers: [Consumer],
    });

    expect(options.createMailchimpOptions).toHaveBeenCalledOnce();
    expect(app.get(Consumer).client).toHaveProperty('apiKey', 'existing-key');
  });
});

describe('module scope', () => {
  it('respects a local scope declared by a getter on async options', async () => {
    class LocalOptions {
      get isGlobal() {
        return false;
      }

      useFactory() {
        return { apiKey: 'local-key' };
      }
    }

    const registration = MailchimpModule.forRootAsync(new LocalOptions());
    expect(registration.global).toBe(false);
    await expect(
      compile({ imports: [registration, FeatureModule] }),
    ).rejects.toThrow(/MAILCHIMP_TOKEN/);
  });

  const registrations = {
    forRoot: (isGlobal: boolean, apiKey = 'scope-key') =>
      MailchimpModule.forRoot({ apiKey, isGlobal }),
    forRootAsync: (isGlobal: boolean, apiKey = 'scope-key') =>
      MailchimpModule.forRootAsync({
        useFactory: () => ({ apiKey }),
        isGlobal,
      }),
  };

  for (const [name, register] of Object.entries(registrations)) {
    it(`${name} isolates local clients when Nest hashes module metadata`, async () => {
      @Module({ imports: [register(false, 'key-a')], providers: [Consumer] })
      class FirstModule {}

      @Module({ imports: [register(false, 'key-b')], providers: [Consumer] })
      class SecondModule {}

      const app = await compile(
        { imports: [FirstModule, SecondModule] },
        { moduleIdGeneratorAlgorithm: 'deep-hash' },
      );
      const first = app.select(FirstModule).get(Consumer, { strict: true });
      const second = app.select(SecondModule).get(Consumer, { strict: true });

      expect(first.client).toHaveProperty('apiKey', 'key-a');
      expect(second.client).toHaveProperty('apiKey', 'key-b');
    });

    it(`${name} exposes the client in a sibling module when global`, async () => {
      const app = await compile({ imports: [register(true), FeatureModule] });
      expect(app.get(Consumer).client).toHaveProperty('apiKey', 'scope-key');
    });

    it(`${name} limits the client to importers when isGlobal is false`, async () => {
      const app = await compile({
        imports: [register(false)],
        providers: [Consumer],
      });
      expect(app.get(Consumer).client).toHaveProperty('apiKey', 'scope-key');

      await expect(
        compile({ imports: [register(false), FeatureModule] }),
      ).rejects.toThrow(/MAILCHIMP_TOKEN/);
    });
  }
});

describe('named clients', () => {
  it('injects the default client and two named accounts into one service', async () => {
    @Injectable()
    class Accounts {
      constructor(
        @InjectMailchimp() readonly main: object,
        @InjectMailchimp('eu') readonly eu: object,
        @InjectMailchimp('us') readonly us: object,
      ) {}
    }

    const app = await compile({
      imports: [
        MailchimpModule.forRoot({ apiKey: 'main-key' }),
        MailchimpModule.forRoot({ apiKey: 'eu-key', isGlobal: false }, 'eu'),
        MailchimpModule.forRootAsync(
          {
            useFactory: async () => ({ apiKey: 'us-key' }),
          },
          'us',
        ),
      ],
      providers: [Accounts],
    });

    const { main, eu, us } = app.get(Accounts);
    expect(getMailchimpToken()).toBe(MAILCHIMP_TOKEN);
    expect(main).toBe(app.get(MAILCHIMP_TOKEN));
    expect(eu).toBe(app.get(getMailchimpToken('eu')));
    expect(us).toBe(app.get(getMailchimpToken('us')));
    expect(main).toHaveProperty('apiKey', 'main-key');
    expect(eu).toHaveProperty('apiKey', 'eu-key');
    expect(us).toHaveProperty('apiKey', 'us-key');
  });

  it('does not expose a named account as the default client', async () => {
    await expect(
      compile({
        imports: [MailchimpModule.forRoot({ apiKey: 'eu-key' }, 'eu')],
        providers: [Consumer],
      }),
    ).rejects.toThrow(/MAILCHIMP_TOKEN/);
  });

  it.each(['', '  ', ' eu', 'eu ', null, 42])(
    'rejects invalid name %# without echoing its value',
    (name) => {
      expect(() => {
        // @ts-expect-error Exercise invalid inputs from JavaScript applications.
        MailchimpModule.forRoot({ apiKey: 'test-key' }, name);
      }).toThrow(
        new Error(
          'MailchimpModule: name must be a non-empty string without surrounding whitespace.',
        ),
      );
    },
  );

  it('keeps an application config name separate from the injection token', async () => {
    const config = { name: 'old-config', apiKey: 'test-key' };
    for (const registration of [
      MailchimpModule.forRoot(config),
      MailchimpModule.forRootAsync({ useFactory: () => config }),
    ]) {
      const app = await compile({
        imports: [registration],
        providers: [Consumer],
      });
      expect(app.get(Consumer).client).toBe(app.get(MAILCHIMP_TOKEN));
    }
  });
});

describe('configuration errors', () => {
  async function checkMissingKey(registration: DynamicModule) {
    await expect(compile({ imports: [registration] })).rejects.toThrow(
      new Error('MailchimpModule: API key is required.'),
    );
  }

  it.each([undefined, null, '', '  \t', 42, { secret: 'private' }])(
    'rejects invalid key %# without echoing its value',
    async (apiKey) => {
      // @ts-expect-error Exercise invalid inputs from JavaScript applications.
      await checkMissingKey(MailchimpModule.forRoot({ apiKey }));
    },
  );

  it('validates async results at application startup', async () => {
    await checkMissingKey(
      MailchimpModule.forRootAsync({
        useFactory: async () => ({ apiKey: '' }),
      }),
    );
  });

  it('rejects a misplaced isGlobal instead of making a private client global', async () => {
    const registration = MailchimpModule.forRootAsync({
      // @ts-expect-error Scope belongs to the registration.
      useFactory: () => ({ apiKey: 'private-key', isGlobal: false }),
    });

    await expect(compile({ imports: [registration] })).rejects.toThrow(
      /set isGlobal on forRootAsync/,
    );
  });

  it('requires exactly one async strategy at runtime', () => {
    const message = /exactly one of useFactory, useClass or useExisting/;
    const useFactory = () => ({ apiKey: 'test-key' });
    class Options {
      createMailchimpOptions = useFactory;
    }

    // @ts-expect-error No strategy
    expect(() => MailchimpModule.forRootAsync({})).toThrow(message);
    expect(() => {
      // @ts-expect-error Conflicting strategies
      MailchimpModule.forRootAsync({ useFactory, useClass: Options });
    }).toThrow(message);
  });
});
