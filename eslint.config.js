import globals from 'globals';
export default [{ files: ['js/**/*.js'], languageOptions: { sourceType: 'module', globals: globals.browser },
  rules: { 'no-undef': 'error', 'no-unused-vars': 'warn', 'no-const-assign': 'error' } }];
