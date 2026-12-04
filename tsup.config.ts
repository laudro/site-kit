import { defineConfig, type Options } from "tsup";

const shared: Options = {
  format: ["esm"],
  // @laudrohq/contracts (from npm) is bundled. `paths` points the types build at its types:
  // through the package name the dts bundler treats it as external and leaves `export * from` in dist/*.d.ts.
  dts: {
    resolve: ["@laudrohq/contracts"],
    compilerOptions: {
      baseUrl: ".",
      paths: { "@laudrohq/contracts": ["./node_modules/@laudrohq/contracts/dist/index.d.ts"] },
    },
  },
  noExternal: ["@laudrohq/contracts"],
  external: ["react", "react-dom", "next", "@laudrohq/sdk", "server-only"],
  sourcemap: false,
  target: "es2023",
};

export default defineConfig([
  {
    ...shared,
    entry: { index: "src/index.ts", server: "src/server.ts" },
  },
  {
    ...shared,
    // Client hooks: a separate build so the "use client" directive of src/client.ts
    // stays at the top of dist/client.js and never reaches the server bundles.
    entry: { client: "src/client.ts" },
  },
]);
