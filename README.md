# Illinois Trucking Association

The first cloud implementation of the ITA rebuild includes a public Next.js homepage and a QuickBooks accounting proof exercised with local fixtures.

## Start developing

Use Node.js 24 and npm. From the repository root:

```sh
npm ci --cache /tmp/iltrucking-npm
npm run dev -- --hostname 0.0.0.0 --port 3000
```

The homepage is at `/`. Run `npm run check` for type checking, accounting fixture tests, and the production build. To check the production output locally, run `npm run start -- --hostname 0.0.0.0 --port 3000` after the build.

- [Build blueprint](docs/BUILD-BLUEPRINT.md)
- [Prior project handoff](docs/CODEX-HANDOFF.md)
- [Setup and accounting acceptance](docs/SETUP.md)
