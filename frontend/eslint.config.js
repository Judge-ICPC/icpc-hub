import globals from 'globals';

const jsxNoUndefRule = {
  meta: {
    type: 'problem',
    docs: { description: 'Disallow undeclared variables used as JSX components' },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        let rootNode = node.name;
        while (rootNode && rootNode.type === 'JSXMemberExpression') {
          rootNode = rootNode.object;
        }
        if (!rootNode || rootNode.type !== 'JSXIdentifier') return;
        const name = rootNode.name;
        if (node.name.type === 'JSXIdentifier' && !/^[A-Z]/.test(name)) return;
        if (name === 'React') return;

        let scope = context.sourceCode.getScope(node);
        while (scope) {
          if (scope.set && scope.set.has(name)) return;
          scope = scope.upper;
        }

        context.report({
          node: rootNode,
          message: "'{{name}}' is not defined.",
          data: { name },
        });
      },
    };
  },
};

// حارس أخطاء الـbuild: rollup بيسيب أي اسم مش مستورد كـglobal بدل ما يفشل،
// فالغلطة بتوصل المستخدم كـ«X is not defined» جوه الصفحة (حصلت مرتين:
// lazyWithRetry و contestForProblem). القاعدة دي بتمسكها في الـCI.
export default [
  {
    files: ['src/**/*.{js,jsx,mjs}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.browser },
    },
    // react-hooks مش متثبت في المشروع، بس الملفات فيها تعليقات eslint-disable
    // ليه. بنسجّل القاعدة كـno-op عشان التعليقات تتحل بدون أخطاء.
    plugins: {
      'react-hooks': { rules: { 'exhaustive-deps': { create: () => ({}) } } },
      local: { rules: { 'jsx-no-undef': jsxNoUndefRule } },
    },
    rules: {
      'no-undef': 'error',
      'local/jsx-no-undef': 'error',
      // الملفات فيها تعليقات eslint-disable لقيود react-hooks اللي مش متثبتة هنا.
      'react-hooks/exhaustive-deps': 'off',
    },
  },
];
