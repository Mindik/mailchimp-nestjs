# Changelog

## 2.1.0

- Pass a client name as the second argument to `forRoot` or `forRootAsync` and select a client with `@InjectMailchimp(name)` or `getMailchimpToken(name)`. The default token stays the same.
- Use `sendMailchimp` and `sendMailchimpTemplate` to get per-recipient results and handle request failures as `MailchimpSendError` without exposing SDK request data.
- Add a README example for sending a stored template with a PDF attachment.

## 2.0.0

Version 2 supports NestJS 12 and ships as ESM only. If your application still uses NestJS 8–10 or needs the CommonJS build, stay on 1.2.4 until you migrate.

### Breaking changes

- Use Node.js 22.12.0 or later on the 22.x line, or Node.js 24+. Import all public APIs from `@mindik/mailchimp-nestjs`. Deep imports are no longer available.
- Pass `{ apiKey }` to `forRoot` and return it from factories. A missing, blank or non-string key now stops application startup. The module makes no network requests during initialization.
- Use `MailchimpModuleOptions` for `forRoot`. `MailchimpOptions` now describes the object returned by `useFactory` or `createMailchimpOptions()`. Set `isGlobal` on the registration.
- Replace `MailchimpAsyncOptions` with `MailchimpModuleAsyncOptions`. Choose exactly one of `useFactory`, `useClass` or `useExisting` in `forRootAsync`. Only `useFactory` accepts `inject`.
- Replace `MailchimpService.instance()` with the SDK client injected via `@InjectMailchimp()` or `@Inject(MAILCHIMP_TOKEN)`. Replace `client.pingPong()` with `client.users.ping()`.
- The package no longer exports `MAILCHIMP_OPTIONS` or `connectionFactory`. Read the API key from your application configuration if you previously injected `MAILCHIMP_OPTIONS`.
- The Transactional SDK range changed from `^1.0.59` to `~1.4.1`. For applications still using SDK 1.0.59, replace `whitelists.add`, `whitelists.list` and `whitelists.delete` with their `allowlists` equivalents. SDK 1.4.1 has no direct replacement for `urls.list`, `urls.search` or `urls.timeSeries`.

### Added

- Set `isGlobal: false` on `forRoot` or `forRootAsync` to keep a client local to the importing module. Registration remains global by default.
- Examples for typing the injected client with a local interface or optional community SDK declarations.
- Tests for Nest dependency injection, configuration and the npm tarball in a standalone ESM application.

See the [migration guide](README.md#migrating-from-v1).
