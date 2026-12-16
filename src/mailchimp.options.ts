import type {
  ConfigurableModuleAsyncOptions,
  ConfigurableModuleOptionsFactory,
} from '@nestjs/common';

interface ModuleExtras {
  /** Make the client available in other modules. Defaults to true. */
  isGlobal?: boolean;
}

export interface MailchimpModuleOptions extends ModuleExtras {
  apiKey: string;
}

/** Options returned by a factory. Set isGlobal on the registration itself. */
export type MailchimpOptions = MailchimpModuleOptions & { isGlobal?: never };

export type MailchimpOptionsFactory = ConfigurableModuleOptionsFactory<
  MailchimpOptions,
  'createMailchimpOptions'
>;

type AsyncOptions = ConfigurableModuleAsyncOptions<
  MailchimpOptions,
  'createMailchimpOptions'
>;

export type MailchimpModuleAsyncOptions = ModuleExtras &
  Pick<AsyncOptions, 'imports'> &
  (
    | {
        useFactory: NonNullable<AsyncOptions['useFactory']>;
        inject?: AsyncOptions['inject'];
        useClass?: never;
        useExisting?: never;
      }
    | {
        useClass: NonNullable<AsyncOptions['useClass']>;
        useExisting?: never;
        useFactory?: never;
        inject?: never;
      }
    | {
        useExisting: NonNullable<AsyncOptions['useExisting']>;
        useClass?: never;
        useFactory?: never;
        inject?: never;
      }
  );
