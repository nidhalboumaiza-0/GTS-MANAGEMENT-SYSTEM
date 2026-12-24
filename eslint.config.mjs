import path from "node:path";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const FEATURES_SEGMENT = `${path.sep}src${path.sep}features${path.sep}`;

const gtsPlugin = {
  rules: {
    "max-file-lines-warn": {
      meta: {
        type: "suggestion",
        schema: [{ type: "object", properties: { max: { type: "number" } } }],
        messages: {
          tooLong:
            "File has {{count}} lines (soft limit {{max}}; hard limit 300). Split by responsibility.",
        },
      },
      create(context) {
        const max = context.options[0]?.max ?? 250;
        return {
          "Program:exit"(node) {
            const count = context.sourceCode.lines.length;
            if (count > max) {
              context.report({
                node,
                messageId: "tooLong",
                data: { count: String(count), max: String(max) },
              });
            }
          },
        };
      },
    },
    "cross-feature-imports": {
      meta: {
        type: "problem",
        schema: [],
        messages: {
          forbidden:
            "Features may only import other features via their index.ts barrel (e.g. '@/features/{{target}}').",
        },
      },
      create(context) {
        const filename = context.filename;
        const idx = filename.indexOf(FEATURES_SEGMENT);
        if (idx === -1) return {};

        const rest = filename.slice(idx + FEATURES_SEGMENT.length);
        const currentFeature = rest.split(path.sep)[0];

        return {
          ImportDeclaration(node) {
            const source = node.source?.value;
            if (typeof source !== "string") return;

            if (source.startsWith("@/features/")) {
              const sub = source.slice("@/features/".length);
              const parts = sub.split("/");
              const targetFeature = parts[0];
              if (
                targetFeature &&
                targetFeature !== currentFeature &&
                parts.length > 1 &&
                parts[1] !== "index" &&
                parts[1] !== "index.ts"
              ) {
                context.report({
                  node: node.source,
                  messageId: "forbidden",
                  data: { target: targetFeature },
                });
              }
              return;
            }

            if (source.startsWith(".")) {
              const resolved = path.resolve(path.dirname(filename), source);
              const rIdx = resolved.indexOf(FEATURES_SEGMENT);
              if (rIdx !== -1) {
                const rParts = resolved
                  .slice(rIdx + FEATURES_SEGMENT.length)
                  .split(path.sep);
                const targetFeature = rParts[0];
                if (targetFeature && targetFeature !== currentFeature) {
                  const isBarrel =
                    rParts.length === 1 ||
                    rParts[1] === "index" ||
                    rParts[1] === "index.ts";
                  if (!isBarrel) {
                    context.report({
                      node: node.source,
                      messageId: "forbidden",
                      data: { target: targetFeature },
                    });
                  }
                }
              }
            }
          },
        };
      },
    },
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "public/pdf.worker.min.mjs",
    "next-env.d.ts",
    "test-results/**",
    "playwright-report/**",
  ]),
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    plugins: { gts: gtsPlugin },
    rules: {
      "max-lines": ["error", { max: 300, skipBlankLines: false, skipComments: false }],
      "gts/max-file-lines-warn": ["warn", { max: 250 }],
      "gts/cross-feature-imports": "error",
      "no-unused-expressions": "error",
      "no-unreachable": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/supabase/database.types.ts"],
    rules: {
      "max-lines-per-function": [
        "error",
        { max: 50, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      complexity: ["error", { max: 12 }],
    },
  },
  {
    files: ["src/lib/supabase/database.types.ts"],
    rules: {
      "max-lines": "off",
      "gts/max-file-lines-warn": "off",
    },
  },
]);

export default eslintConfig;
