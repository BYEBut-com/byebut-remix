# Code Quality Setup Guide

Este documento explica cómo usar las herramientas de calidad de código configuradas en el proyecto.

## 🎯 Herramientas Configuradas

1. **EditorConfig** - Estilos unificados entre editores
2. **Lefthook** - Git hooks pre-commit
3. **Commitlint** - Validación de mensajes de commit
4. **Dependabot** - Actualizaciones automáticas de dependencias

---

## 1. EditorConfig

### ¿Qué hace?

EditorConfig asegura que todos los desarrolladores usen los mismos estilos de código (indentación, encoding, line endings) independientemente del editor que usen.

### Configuración

Archivo: `.editorconfig` en la raíz del proyecto.

### Uso

No requiere acción manual. Tu editor debe soportar EditorConfig:

- **VS Code**: Ya tiene soporte nativo
- **IntelliJ/WebStorm**: Ya tiene soporte nativo
- **Sublime Text**: Instalar plugin "EditorConfig"
- **Vim/Neovim**: Instalar plugin "editorconfig-vim"

### Reglas configuradas

- **Indentación**: 2 espacios para JS/TS/CSS/HTML/JSON/YAML, 4 espacios para Rust/Python
- **Encoding**: UTF-8
- **Line endings**: LF (Unix style)
- **Final newline**: Siempre
- **Trim trailing whitespace**: Siempre

---

## 2. Lefthook (Git Hooks)

Lefthook ejecuta automáticamente checks antes de cada commit:

1. **ESLint** - Lint de código
2. **Prettier** - Formateo automático
3. **TypeScript** - Type checking
4. **Tests** - Ejecución de tests unitarios

Archivo: `lefthook.yml` en la raíz del proyecto.

### Instalación

````bash
npx lefthook install

```text
Esto crea los hooks en `.git/hooks/`.

### Uso automático

Los hooks se ejecutan automáticamente cuando haces:

```bash
git commit -m "feat: add new feature"

```text
Si algún check falla, el commit se cancela.

### Uso manual

```bash
# Ejecutar todos los hooks manualmente

npx lefthook run

# Ejecutar solo pre-commit hooks

npx lefthook run pre-commit

# Ejecutar solo commit-msg hook

npx lefthook run commit-msg

```text
### Saltar hooks (NO RECOMENDADO)

Solo en casos excepcionales:

```bash
git commit --no-verify -m "message"

```text
### Troubleshooting

```bash
# Desinstalar hooks

npx lefthook uninstall

# Reinstalar hooks

npx lefthook install

# Ver hooks instalados

npx lefthook list

```text
---

## 3. Commitlint (Commit Message Validation)


Commitlint valida que los mensajes de commit sigan el formato Conventional Commits.

### Formato requerido

```type(scope): description

[optional body]

[optional footer]

```text
### Tipos permitidos

- `feat` - Nueva feature
- `fix` - Bug fix
- `docs` - Cambios en documentación
- `style` - Cambios de estilo (formatting, semicolons, etc.)
- `refactor` - Refactor de código
- `perf` - Mejoras de performance
- `test` - Agregar o actualizar tests
- `build` - Cambios en build system
- `ci` - Cambios en CI configuration
- `chore` - Otros cambios
- `revert` - Revertir un commit previo

### Ejemplos válidos

```bash
feat(auth): add JWT token validation
fix(users): resolve login issue with special characters
docs(readme): update installation instructions
style(components): format with prettier
refactor(api): simplify error handling
perf(cache): optimize Redis queries
test(users): add unit tests for login flow
build(deps): update Next.js to 16.0
ci(github): add workflow for deployment
chore(deps): update package.json
revert: undo feature X

```text
### Ejemplos inválidos

```bash
# ❌ Falta tipo

Add new feature

# ❌ Tipo no permitido

random: add new feature

# ❌ Falta espacio después de dos puntos

feat:add new feature

```text

Archivo: `commitlint.config.js` en la raíz del proyecto.

### Uso con Commitizen (Recomendado)

Commitizen es un CLI interactivo que te guía al crear commits:

```bash
# Commits interactivos guiados

npx cz

```text
Esto abrirá un prompt interactivo:

```? Select the type of change: feat
? What is the scope of this change: auth
? Write a short, imperative tense description: add JWT validation
? Provide a longer description: (opcional)
? Are there any breaking changes? No
? Does this change affect any open issues? No

```text

```bash
# Validar mensaje después de escribirlo

git commit -m "feat: add new feature"
# Si el mensaje es inválido, commitlint mostrará un error

# Validar mensaje manualmente

npx commitlint --edit

```text
### Validación en CI

Los commits en PRs también se validan en GitHub Actions (workflow `code-quality.yml`).

---

## 4. Dependabot


Dependabot crea automáticamente Pull Requests para actualizar dependencias:

- **npm packages** (root, landing-next, server)
- **Cargo crates** (rust-sidecar)
- **GitHub Actions** (workflows)


Archivo: `.github/dependabot.yml` en `.github/`.

### Habilitación en GitHub

1. Ve a tu repo en GitHub
2. Settings → Security & analysis
3. Habilita "Dependabot version updates"
4. Habilita "Dependabot security updates"

### Frecuencia de actualizaciones

- **npm (root)**: Lunes 09:00 UTC
- **npm (landing-next)**: Lunes 09:30 UTC
- **npm (server)**: Lunes 10:00 UTC
- **Cargo (rust-sidecar)**: Martes 09:00 UTC
- **GitHub Actions**: Miércoles 09:00 UTC

### Límites

- Máximo 10 PRs abiertas para npm
- Máximo 5 PRs abiertas para Cargo
- Máximo 5 PRs abiertas para GitHub Actions

### Labels automáticos

- `dependencies` - Para todas las actualizaciones
- `npm` / `rust` / `github-actions` - Por ecosistema
- `frontend` / `backend` - Por área

### Reviewers

El usuario `byebu` es asignado automáticamente como reviewer.

### Mensajes de commit

Dependabot sigue el formato Conventional Commits:

```chore(deps): update package X to version Y
chore(deps-dev): update dev package Z to version W
chore(ci): update action A to version B

```text
### Actualizaciones de seguridad

Dependabot también crea PRs automáticas para vulnerabilidades de seguridad detectadas.

---

## 🔄 Flujo de Trabajo Recomendado

### Para commits nuevos

```bash
# 1. Hacer cambios

git add .

# 2. Commit con commitizen (recomendado)

npx cz

# 3. Si usas git commit manual, asegúrate de seguir el formato

git commit -m "feat: add new feature"

# 4. Lefthook ejecutará checks automáticamente
# Si algo falla, corrige y reintentas

```text
### Para PRs

1. El workflow `code-quality.yml` validará:
   - ESLint
   - Prettier
   - Mensajes de commit (commitlint)
   - TypeScript strict mode
   - Tamaño de archivos
   - console.log statements
   - TODO comments
   - debugger statements

1. Dependabot creará PRs automáticas para dependencias.

---

## 🛠️ Troubleshooting

### Lefthook no se ejecuta

```bash

npx lefthook install

# Verificar que los hooks existen

npx lefthook list

```text
### Commitlint rechaza un mensaje válido

Verifica que el mensaje siga el formato exacto:

```type(scope): description

```text
El `scope` es opcional pero si lo usas, debes incluir los paréntesis.

### Dependabot no crea PRs

1. Verifica que Dependabot esté habilitado en GitHub Settings
2. Verifica que el archivo `.github/dependabot.yml` esté en la rama `main`
3. Espera a la próxima fecha programada (ver frecuencia arriba)

### Quiero deshabilitar temporalmente un hook

Edita `lefthook.yml` y comenta el comando que no quieres ejecutar:

```yaml
pre-commit:
  commands:
    # eslint:
    #   run: npm run lint

```text
Luego reinstala:

```bash
npx lefthook install

```text
---

## 📚 Recursos

- [EditorConfig.org]([https://EditorConfig.org](https://EditorConfig.org))
- [Lefthook Documentation]([https://github.com/evilmartians/lefthook](https://github.com/evilmartians/lefthook))
- [Conventional Commits]([https://www.conventionalcommits.org/](https://www.conventionalcommits.org/))
- [Commitlint Documentation]([https://commitlint.js.org/](https://commitlint.js.org/))
- [Commitizen Documentation]([https://github.com/commitizen/cz-cli](https://github.com/commitizen/cz-cli))
- [Dependabot Documentation]([https://docs.github.com/en/code-security/dependabot](https://docs.github.com/en/code-security/dependabot))
````
