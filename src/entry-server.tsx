import { Writable } from "node:stream";
import { renderToPipeableStream } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server";
import { AppProviders, AppRoutes } from "./App";

// Build-time only. `vite build --ssr src/entry-server.tsx` bundles this for
// Node; scripts/prerender.mjs calls render() once per public route and puts
// the markup into that route's HTML file, so crawlers that do not run
// JavaScript (GPTBot, ClaudeBot, PerplexityBot) read the page's content.
// The browser then hydrates it (src/main.tsx). Never shipped to the client.

const TIMEOUT_MS = 15_000;

export function render(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let html = "";
    const sink = new Writable({
      write(chunk, _encoding, done) {
        html += chunk.toString();
        done();
      },
    });
    sink.on("finish", () => resolve(html));

    const { pipe, abort } = renderToPipeableStream(
      <AppProviders>
        <StaticRouter location={url}>
          <AppRoutes />
        </StaticRouter>
      </AppProviders>,
      {
        // Wait for every lazy route and Suspense boundary: a crawler gets one
        // HTML document, so a fallback here would be all it ever reads.
        onAllReady() {
          pipe(sink);
        },
        onShellError: reject,
        onError(error) {
          // A render error would otherwise ship a page with a hole in it.
          reject(error instanceof Error ? error : new Error(String(error)));
        },
      },
    );

    setTimeout(() => {
      abort();
      reject(new Error(`render(${url}) did not finish within ${TIMEOUT_MS} ms`));
    }, TIMEOUT_MS).unref();
  });
}
