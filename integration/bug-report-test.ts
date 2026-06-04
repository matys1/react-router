import { test, expect } from "@playwright/test";
import getPort from "get-port";

import {
  createProject,
  dev,
  reactRouterConfig,
} from "./helpers/vite.js";

test("React Router's child Vite compiler preserves server.watch.ignored", async () => {
  let port = await getPort();
  let projectDir = await createProject({
    "react-router.config.ts": reactRouterConfig({ ssr: true }),
    "vite.config.ts": String.raw`
      import { reactRouter } from "@react-router/dev/vite";
      import { defineConfig } from "vite";

      function ignoredByUserConfig(filePath) {
        return String(filePath).replaceAll("\\", "/").includes("/ignored-by-vite-watch/");
      }

      function childCompilerWatchAssertionPlugin() {
        function matchesIgnored(ignored, filePath) {
          if (typeof ignored === "function") {
            return ignored(filePath);
          }

          if (Array.isArray(ignored)) {
            return ignored.some((matcher) => matchesIgnored(matcher, filePath));
          }

          return false;
        }

        return {
          name: "child-compiler-watch-assertion",
          configResolved(config) {
            if (!String(config.cacheDir).includes(".vite-child-compiler")) {
              return;
            }

            let ignored = config.server.watch?.ignored;
            let ignoredPath = config.root + "/ignored-by-vite-watch/file.txt";
            let isIgnored = matchesIgnored(ignored, ignoredPath);

            if (!isIgnored) {
              throw new Error(
                "Expected React Router's child Vite compiler to preserve Vite server.watch.ignored"
              );
            }
          },
        };
      }

      export default defineConfig({
        server: {
          port: ${port},
          strictPort: true,
          watch: {
            ignored: ignoredByUserConfig,
          },
        },
        plugins: [
          reactRouter(),
          childCompilerWatchAssertionPlugin(),
        ],
      });
    `,
    "app/routes/_index.tsx": String.raw`
      export default function Index() {
        return <h1>Child compiler watch test</h1>;
      }
    `,
  });

  let stop = await dev({ cwd: projectDir, port });

  try {
    let response = await fetch(`http://localhost:${port}/`);
    expect(await response.text()).toContain("Child compiler watch test");
  } finally {
    stop();
  }
});
