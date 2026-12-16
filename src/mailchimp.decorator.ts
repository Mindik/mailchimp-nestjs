import { Inject } from '@nestjs/common';
import { MAILCHIMP_TOKEN } from './mailchimp.constants.js';

export const InjectMailchimp = () => Inject(MAILCHIMP_TOKEN);
