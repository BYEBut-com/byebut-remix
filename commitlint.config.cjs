module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat', // New feature
        'fix', // Bug fix
        'docs', // Documentation only changes
        'style', // Code style changes (formatting, etc.)
        'refactor', // Code refactoring
        'perf', // Performance improvements
        'test', // Adding or updating tests
        'build', // Build system changes
        'ci', // CI configuration changes
        'chore', // Other changes
        'revert', // Revert a previous commit
      ],
    ],
    'subject-case': [0], // Disable case checking for flexibility
    'body-max-line-length': [0], // Disable body line length limit
  },
};
