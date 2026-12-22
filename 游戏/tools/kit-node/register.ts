// Import this first to load the building kits in plain node (tests, the heights drift check): adds
// the `.ts` extension that the Vite-style relative imports of src/port/build/** and src/art/** leave
// out. Only relative specifiers without an extension are touched.
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, next) {
    if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[a-z]+$/i.test(specifier) && context.parentURL?.startsWith('file:')) {
      try {
        return next(`${specifier}.ts`, context);
      } catch {
        /* not a .ts module: fall through */
      }
    }
    return next(specifier, context);
  },
});
