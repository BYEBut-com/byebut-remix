/**
 * ByeBut Naming Convention Rules for ESLint
 * 
 * Validates TypeScript/JavaScript naming conventions per NAMING_CONVENTION_GUIDE.md
 * - Files: kebab-case
 * - Functions: camelCase
 * - Types/Interfaces: PascalCase
 * - Engine/Predictor suffixes: validated
 * 
 * Load with: eslint --config .eslintrc-naming-rules.js
 */

module.exports = {
  rules: {
    /**
     * Rule: naming/no-invalid-file-name
     * Validates that file names are in kebab-case
     */
    "naming/no-invalid-file-name": {
      meta: {
        type: "suggestion",
        docs: {
          description: "Enforce kebab-case for TypeScript/JavaScript file names",
          category: "Stylistic Issues",
        },
        fixable: null,
        schema: [],
      },
      create(context) {
        return {
          Program(node) {
            const filename = context.getFilename();
            const basename = filename.split(/[\\/]/).pop();
            
            // Skip special files
            if (/^(index|\.eslintrc|setup)/.test(basename)) {
              return;
            }

            // Check kebab-case
            const kebabRegex = /^[a-z0-9]+([-][a-z0-9]+)*\.(ts|tsx|js|jsx)$/;
            if (basename && !kebabRegex.test(basename)) {
              context.report({
                node,
                message: `File name "${basename}" should be in kebab-case (e.g., "user-service.ts")`,
              });
            }
          },
        };
      },
    },

    /**
     * Rule: naming/no-invalid-function-name
     * Validates function names are in camelCase
     */
    "naming/no-invalid-function-name": {
      meta: {
        type: "suggestion",
        docs: {
          description: "Enforce camelCase for function names",
          category: "Stylistic Issues",
        },
        fixable: null,
        schema: [],
      },
      create(context) {
        return {
          FunctionDeclaration(node) {
            validateFunctionName(node, context);
          },
          FunctionExpression(node) {
            if (node.id) validateFunctionName(node, context);
          },
          ArrowFunctionExpression(node) {
            if (node.parent.type === "VariableDeclarator" && node.parent.id.name) {
              validateName(node.parent.id.name, "function", node, context);
            }
          },
        };

        function validateFunctionName(node, context) {
          const name = node.id?.name;
          if (name && !/^[a-z][a-zA-Z0-9]*$/.test(name)) {
            context.report({
              node,
              message: `Function name "${name}" should be in camelCase (e.g., "getUserById")`,
            });
          }
        }
      },
    },

    /**
     * Rule: naming/enforce-engine-predictor-suffix
     * Validates that engines and predictors have correct suffixes
     */
    "naming/enforce-engine-predictor-suffix": {
      meta: {
        type: "suggestion",
        docs: {
          description: "Enforce Engine/Predictor suffixes for specialized classes",
          category: "Stylistic Issues",
        },
        fixable: null,
        schema: [],
      },
      create(context) {
        return {
          ClassDeclaration(node) {
            const name = node.id?.name;
            if (!name) return;

            // If it contains "Predictor" in its methods/properties, enforce Predictor suffix
            const methods = node.body?.body || [];
            const hasPredict = methods.some((m) =>
              m.key?.name?.toLowerCase().includes("predict")
            );

            if (hasPredict && !name.endsWith("Predictor")) {
              context.report({
                node,
                message: `Class "${name}" appears to be a predictor. Consider suffixing it with "Predictor" (e.g., "${name}Predictor")`,
              });
            }

            // Generic engines
            if (
              /Engine|Manager|Orchestrator|Processor/.test(name) &&
              !name.endsWith("Engine") &&
              !name.endsWith("Orchestrator") &&
              !name.endsWith("Processor") &&
              !name.endsWith("Manager")
            ) {
              context.report({
                node,
                message: `Class "${name}" appears to be an engine. Use proper suffix: Engine, Orchestrator, Processor, or Manager`,
              });
            }
          },
        };
      },
    },

    /**
     * Rule: naming/no-snake-case-variables
     * Validates that variables use camelCase (not snake_case)
     */
    "naming/no-snake-case-variables": {
      meta: {
        type: "suggestion",
        docs: {
          description: "Avoid snake_case for variable names in TypeScript",
          category: "Stylistic Issues",
        },
        fixable: null,
        schema: [],
      },
      create(context) {
        return {
          VariableDeclarator(node) {
            if (node.id.type === "Identifier") {
              const name = node.id.name;
              if (/_/.test(name) && !/^_/.test(name)) {
                context.report({
                  node,
                  message: `Variable "${name}" should use camelCase instead of snake_case`,
                });
              }
            }
          },
        };
      },
    },

    /**
     * Rule: naming/enforce-interface-prefix-or-suffix
     * Validates that interfaces follow convention (optional I prefix)
     */
    "naming/enforce-interface-prefix-or-suffix": {
      meta: {
        type: "suggestion",
        docs: {
          description: "Enforce PascalCase and optional I-prefix for interfaces",
          category: "Stylistic Issues",
        },
        fixable: null,
        schema: [],
      },
      create(context) {
        return {
          TSInterfaceDeclaration(node) {
            const name = node.id?.name;
            if (!name) return;

            // Check if PascalCase
            if (!/^[A-Z][a-zA-Z0-9]*$/.test(name)) {
              context.report({
                node,
                message: `Interface "${name}" should be in PascalCase`,
              });
            }
          },
        };
      },
    },
  },
};
