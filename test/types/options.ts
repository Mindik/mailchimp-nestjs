import {
  MailchimpModule,
  type MailchimpModuleAsyncOptions,
  type MailchimpOptions,
  type MailchimpOptionsFactory,
} from '../../src/index.js';

class Config implements MailchimpOptionsFactory {
  createMailchimpOptions(): MailchimpOptions {
    return { apiKey: 'configuration-key' };
  }
}

MailchimpModule.forRootAsync({ useClass: Config, isGlobal: false }, 'eu');
MailchimpModule.forRootAsync({ useExisting: Config });

// @ts-expect-error Client names are strings.
MailchimpModule.forRoot({ apiKey: 'test-key' }, 42);
// @ts-expect-error The API key is required.
MailchimpModule.forRoot({});
// @ts-expect-error The API key must be a string.
MailchimpModule.forRoot({ apiKey: 123 });
// @ts-expect-error String configuration was removed in v2.
MailchimpModule.forRoot('legacy');
// @ts-expect-error The factory must return an options object.
MailchimpModule.forRootAsync({ useFactory: () => 'legacy' });
// @ts-expect-error Only useFactory supports inject.
MailchimpModule.forRootAsync({ useClass: Config, inject: [] });
// @ts-expect-error An async strategy is required.
const missing: MailchimpModuleAsyncOptions = { imports: [] };
void missing;
