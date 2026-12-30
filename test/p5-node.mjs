/**
 * The library's p5-facing module imports `p5`; Node must resolve that to p5's
 * node entry (the browser entry waits for a document), so the test runner
 * preloads this hook with --import.
 */
import { registerHooks } from 'node:module';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'p5') {
      return nextResolve('p5/node', context);
    }
    return nextResolve(specifier, context);
  }
});
