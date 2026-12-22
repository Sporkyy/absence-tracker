// The only Stylelint config; VS Code and `npm run lint:css` both read it
export default {
  extends: ['stylelint-config-recess-order'],
  overrides: [
    {
      files: ['**/*.svelte'],
      customSyntax: 'postcss-html',
    },
  ],
};
