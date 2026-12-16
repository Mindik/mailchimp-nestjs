# Changelog

## 2.0.0 (unreleased)

### Breaking changes

- Target NestJS 12 and ship one ESM build. Use Node.js 22.12+ on the 22.x line, or Node.js 24+.
- Pass `{ apiKey }` to `forRoot` and return it from factories. Missing, blank or non-string keys now fail during application initialization.
- Use `MailchimpModuleOptions` for `forRoot`. `MailchimpOptions` now describes the object returned by `useFactory` or `createMailchimpOptions()`. Set `isGlobal` on the registration.
- Replace `MailchimpAsyncOptions` with `MailchimpModuleAsyncOptions`. Choose exactly one of `useFactory`, `useClass` or `useExisting` in `forRootAsync`. Only `useFactory` accepts `inject`.
- Inject the SDK directly with `@InjectMailchimp()` or `MAILCHIMP_TOKEN`. Removed `MailchimpService`, `instance()` and `pingPong()`. Call `client.users.ping()` instead.
- Import from the package root. Deep imports, `MAILCHIMP_OPTIONS` and `connectionFactory` are no longer available.
- The Transactional SDK range changed from `^1.0.59` to `~1.4.1`. For applications still using SDK 1.0.59, replace `whitelists.add`, `whitelists.list` and `whitelists.delete` with their `allowlists` equivalents. SDK 1.4.1 has no direct replacement for `urls.list`, `urls.search` or `urls.timeSeries`.

### Added

- Optional `isGlobal: false` for module-scoped registration. Global registration remains the default.
- Examples for typing the injected client with a local interface or optional community SDK declarations.
- Tests for Nest dependency injection, configuration and the npm tarball in a standalone ESM application.

See the [migration guide](https://github.com/Mindik/mailchimp-nestjs#migrating-from-v1).
