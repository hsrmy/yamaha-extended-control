import commonjs from "@rollup/plugin-commonjs";
import nodeResolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import typescript from "@rollup/plugin-typescript";
import path from "node:path";
import url from "node:url";
import fs from "node:fs";

const isWatching = !!process.env.ROLLUP_WATCH;
const sdPlugin = "xyz.emradc.yamaha-extended-control.sdPlugin";

/**
 * @type {import('rollup').RollupOptions[]}
 */
const config = [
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
        buildStart: function () {
          this.addWatchFile(`${sdPlugin}/manifest.json`);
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
        generateBundle() {
          this.emitFile({
            fileName: "package.json",
            source: `{ "type": "module" }`,
            type: "asset",
          });
        },
      },
      {
        name: "copy-html",
        writeBundle() {
          if (!fs.existsSync(`${sdPlugin}/ui`))
            fs.mkdirSync(`${sdPlugin}/ui`, { recursive: true });
          for (const name of [
            "power",
            "volume",
            "mute",
            "input",
            "zone-feature",
            "sleep",
            "sound-program",
            "scene",
            "sound-adjust",
            "sound-mode",
          ]) {
            const src = `src/ui/${name}.html`;
            const dest = `${sdPlugin}/ui/${name}.html`;
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, dest);
              console.log(`Copied: ${src} -> ${dest}`);
            }
          }
        },
      },
    ],
  },
];

export default config;
