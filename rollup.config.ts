import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import path from "node:path";
import url from "node:url";
import fs from "node:fs";
import type { RollupOptions } from "rollup";

const isWatching = !!process.env.ROLLUP_WATCH;
const sdPlugin = "xyz.emradc.yamaha-extended-control.sdPlugin";

/** Property Inspector sources. Files starting with "_" are partials, not pages. */
const uiDir = "src/ui";

const pageNames = (): string[] =>
  fs.readdirSync(uiDir).filter((name) => name.endsWith(".html") && !name.startsWith("_"));

/** Replaces each `<!-- @include _name.html -->` line with that partial from `uiDir`. */
const expandIncludes = (html: string): string =>
  html.replace(/^[ \t]*<!-- @include (_[\w-]+\.html) -->\n/gm, (_line, name: string) =>
    fs.readFileSync(path.join(uiDir, name), "utf8"),
  );

const config: RollupOptions[] = [
  {
    input: "src/plugin.ts",
    output: {
      file: `${sdPlugin}/bin/plugin.js`,
      sourcemap: isWatching,
      sourcemapPathTransform: (relativeSourcePath, sourcemapPath) => {
        return url.pathToFileURL(
          path.resolve(path.dirname(sourcemapPath), relativeSourcePath),
        ).href;
      },
    },
    plugins: [
      {
        name: "watch-externals",
        // Not an arrow function: Rollup passes the plugin context as `this`.
        buildStart() {
          this.addWatchFile(`${sdPlugin}/manifest.json`);
          for (const name of fs.readdirSync(uiDir)) {
            this.addWatchFile(path.join(uiDir, name));
          }
        },
      },
      typescript({
        mapRoot: isWatching ? "./" : undefined,
      }),
      nodeResolve({
        browser: false,
        exportConditions: ["node"],
        preferBuiltins: true,
      }),
      commonjs(),
      !isWatching && terser(),
      {
        name: "emit-module-package-file",
        // Not an arrow function: Rollup passes the plugin context as `this`.
        generateBundle() {
          this.emitFile({
            fileName: "package.json",
            source: `{ "type": "module" }`,
            type: "asset",
          });
        },
      },
      {
        name: "build-html",
        writeBundle: () => {
          fs.mkdirSync(`${sdPlugin}/ui`, { recursive: true });
          for (const name of pageNames()) {
            const src = path.join(uiDir, name);
            const dest = `${sdPlugin}/ui/${name}`;
            fs.writeFileSync(dest, expandIncludes(fs.readFileSync(src, "utf8")));
            console.log(`Built: ${src} -> ${dest}`);
          }
        },
      },
    ],
  },
];

export default config;
