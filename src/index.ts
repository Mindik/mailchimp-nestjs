export { MailchimpModule } from './mailchimp.module.js';
export { InjectMailchimp } from './mailchimp.decorator.js';
export { getMailchimpToken, MAILCHIMP_TOKEN } from './mailchimp.constants.js';
export {
  MailchimpSendError,
  sendMailchimp,
  sendMailchimpTemplate,
  type MailchimpRecipient,
} from './mailchimp.send.js';

export type {
  MailchimpOptions,
  MailchimpModuleOptions,
  MailchimpModuleAsyncOptions,
  MailchimpOptionsFactory,
} from './mailchimp.options.js';
