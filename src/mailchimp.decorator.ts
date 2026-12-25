import { Inject } from '@nestjs/common';
import { getMailchimpToken } from './mailchimp.constants.js';

export const InjectMailchimp = (name?: string) =>
  Inject(getMailchimpToken(name));
