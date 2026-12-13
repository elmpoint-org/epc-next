import { parse } from 'graphql';
import { createModule } from 'graphql-modules';

import sdl from './types.graphql';
import resolvers from './resolvers';

const CMSPageModule = createModule({
  id: 'CMSPage',
  dirname: __dirname,
  typeDefs: parse(sdl),
  resolvers,
});
export default CMSPageModule;

// -----------------------------

// ts assert: `CMSPageSummary` must extend `CMSPage`
import type { CmsPageModule as M } from './__types/module-types';
type SummaryFields = Exclude<keyof M.CMSPageSummary, '__typename'>;
type IsSubsetOfCMSPage =
  Omit<M.CMSPageSummary, '__typename'> extends Pick<M.CMSPage, SummaryFields>
    ? true
    : never;
const _assertCMSPageSummarySubset: IsSubsetOfCMSPage = true;
_assertCMSPageSummarySubset;
