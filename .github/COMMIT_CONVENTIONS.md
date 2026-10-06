# Commit Conventions - ByeBut 6-Week Timeline

## Commit Message Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

## Types

- **feat**: New feature
- **fix**: Bug fix
- **docs**: Documentation changes
- **style**: Code style changes (formatting, missing semicolons, etc.)
- **refactor**: Code refactoring (no functional changes)
- **test**: Adding or updating tests
- **chore**: Maintenance tasks, dependencies, build process
- **perf**: Performance improvements
- **ci**: CI/CD pipeline changes
- **revert**: Revert a previous commit

## Scopes

- **auth**: Authentication related
- **device**: Device management
- **telemetry**: Telemetry data
- **alert**: Alert system
- **pwa**: Progressive Web App
- **mobile**: Flutter app
- **api**: Backend API
- **db**: Database changes
- **ui**: User interface
- **infra**: Infrastructure/devops
- **deps**: Dependencies

## Examples

### Good Examples

```
feat(auth): implement Supabase login flow
fix(device): resolve offline status display issue
docs(api): update authentication endpoints documentation
test(telemetry): add unit tests for usage aggregation
chore(deps): update React to v18.3.0
```

### Bad Examples

```
fixed bug
update
changes
```

## Body Format

- Use imperative mood ("Add" not "Added", "Fix" not "Fixed")
- Explain what and why, not how
- Reference issue numbers when applicable
- Keep lines under 72 characters

## Footer

- Reference related issues: `Closes #123`, `Fixes #456`
- Breaking changes: `BREAKING CHANGE: description`

## Branch Naming Convention

- `feature/<description>`: New features
- `bugfix/<description>`: Bug fixes
- `hotfix/<description>`: Urgent production fixes
- `release/<version>`: Release preparation

## PR Title Format

```
[Type] Brief description of changes
```

Example: `[Feat] Implement device registration flow`
