const domains = '^src/domains/';
const domain = domains + '([^/]+)/';
const domainContracts = domains + '[^/]+/core/ports/';
const platformContracts = '^src/platform/customization/contracts/';

export const boundaries = [
  {
    name: 'adapters-by-composition',
    from: { path: '^src/app/(?!(?:core-place|sample-place|sample-state|conversation)[.]ts$)' },
    to: { path: domains + '[^/]+/infrastructure/' },
  },
  {
    name: 'connection-by-app',
    from: { path: '^(src/(?!app/|proxy[.]ts$|platform/connection/)|clients/)' },
    to: { path: '^src/platform/connection/' },
  },
  {
    name: 'places-by-resolver',
    from: { path: '^src/app/(?!resolve\\.)' },
    to: { path: '^src/app/(core|sample)-place[./]' },
  },
  {
    name: 'assistant-by-composition',
    from: { path: domains + '(?!assistant/)' },
    to: { path: domains + 'assistant/core/ports/' },
  },
  {
    name: 'intake-by-composition',
    from: { path: domains + '(?!intake/)' },
    to: { path: domains + 'intake/core/ports/' },
  },
  {
    name: 'work-writes-by-composition',
    from: { path: domains + '(?!work-items/)' },
    to: { path: domains + 'work-items/core/ports/writes[./]' },
  },
  {
    name: 'area-writes-by-composition',
    from: { path: domains + '(?!areas/)' },
    to: { path: domains + 'areas/core/ports/area-writes[./]' },
  },
  {
    name: 'server-sample-state',
    from: { path: '^src/app/(?!sample-place\\.|sample-state\\.)' },
    to: { path: '^src/app/sample-state[./]' },
  },
  {
    name: 'events-use-port',
    from: { path: '^src/platform/(?!events/)' },
    to: { path: '^src/platform/events/', pathNot: '^src/platform/events/port[./]' },
  },
  {
    name: 'app-is-entry',
    from: { path: '^(src/(?!app/)|clients/)' },
    to: { path: '^src/app/' },
  },
  {
    name: 'only-app-selects-clients',
    from: { path: '^src/(?!app/extensions[.]ts$)' },
    to: { path: '^clients/' },
  },
  {
    name: 'independent-customers',
    from: { path: '^clients/([^/]+/customers/[^/]+)/' },
    to: { path: '^clients/[^/]+/customers/', pathNot: '^clients/$1/' },
  },
  {
    name: 'independent-clients',
    from: { path: '^clients/([^/]+)/' },
    to: { path: '^clients/', pathNot: '^clients/$1/' },
  },
  {
    name: 'core-api-by-adapters',
    from: { path: '^(src/(?!shared/core-api/|platform/|domains/[^/]+/infrastructure/api/)|clients/)' },
    to: { path: '^src/shared/core-api/' },
  },
  {
    name: 'shared-is-independent',
    from: { path: '^src/shared/' },
    to: { path: '^src/(domains|platform)/' },
  },
  {
    name: 'primitives-have-no-ui',
    from: { path: '^src/shared/primitives/' },
    to: { path: '^src/shared/ui/' },
  },
  {
    name: 'domain-internals',
    from: { path: domain },
    to: { path: domains, pathNot: '^src/domains/$1/|' + domainContracts },
  },
  {
    name: 'public-domain-ports',
    from: { path: '^(src/platform|clients)/' },
    to: { path: domains, pathNot: domainContracts },
  },
  {
    name: 'platform-contracts',
    from: { path: '^(src/domains|clients)/' },
    to: { path: '^src/platform/', pathNot: platformContracts },
  },
  {
    name: 'inward-core',
    from: { path: domain + 'core/' },
    to: { path: '^src/(domains/$1/(features|infrastructure)|shared/ui|platform)/', pathNot: platformContracts },
  },
  {
    name: 'features-use-ports',
    from: { path: domain + 'features/' },
    to: { path: '^src/domains/$1/infrastructure/' },
  },
  {
    name: 'adapters-have-no-ui',
    from: { path: domain + 'infrastructure/' },
    to: { path: '^src/(domains/$1/features|shared/ui)/' },
  },
];
